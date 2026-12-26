begin;
-- One database handles one paid-payment environment. Existing sandbox data stays intact.
create table public.payment_environment_config (
  singleton boolean primary key default true check (singleton),
  environment text not null check (environment in ('sandbox','live'))
);
do $$
declare m text; n integer;
begin
  select min(provider_environment),count(distinct provider_environment)
  into m,n from public.orders where provider in ('paddle','whop');
  if n>1 or exists(select 1 from public.orders where provider in ('paddle','whop') and provider_environment is null) then
    raise exception 'Mixed/unknown payment environments: separate and audit data before installing PAY-A';
  end if;
  insert into public.payment_environment_config(environment) values(coalesce(m,'sandbox'));
end $$;
alter table public.payment_environment_config enable row level security;
revoke all on public.payment_environment_config from public,anon,authenticated,service_role;
grant select on public.payment_environment_config to service_role;

create function public.guard_payment_environment_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then raise exception 'Payment environment configuration cannot be deleted'; end if;
  if new.environment is distinct from old.environment and exists(
    select 1 from public.orders where provider in ('paddle','whop')
  ) then raise exception 'Use a separate clean Supabase project for the other payment environment'; end if;
  return new;
end $$;
create trigger guard_payment_environment_change before update or delete on public.payment_environment_config
for each row execute function public.guard_payment_environment_change();

create function public.guard_order_payment_environment() returns trigger
language plpgsql security definer set search_path='' as $$
declare m text;
begin
  if new.provider in ('paddle','whop') then
    select environment into m from public.payment_environment_config where singleton for share;
    if m is null or new.provider_environment is distinct from m then
      raise exception 'Payment environment does not match this database';
    end if;
  end if;
  return new;
end $$;
create trigger guard_order_payment_environment before insert or update on public.orders
for each row execute function public.guard_order_payment_environment();
revoke all on function public.guard_payment_environment_change(),public.guard_order_payment_environment() from public,anon,authenticated;

-- Keep financial status distinct from the provider's processing state.
alter table public.orders drop constraint orders_status_check;
alter table public.orders add constraint orders_status_check check(status in ('pending','paid','refunded','disputed','failed','cancelled','expired'));
alter table public.orders
  add column checkout_url text,
  add column payment_provider_status text,
  add column payment_checked_at timestamptz,
  add column payment_next_check_at timestamptz,
  add column payment_check_token uuid,
  add column payment_check_until timestamptz,
  add column payment_check_error text,
  add column payment_check_count integer not null default 0;
create index orders_payment_recovery_idx on public.orders(provider_environment,payment_next_check_at,created_at)
where status='pending' and provider in ('paddle','whop');

-- Serialize reservations by customer, matching the lock already used by begin_paid_order.
-- Never modify the existing snapshot when resuming a checkout.
create function public.reserve_payment_checkout(p_user uuid,p_provider text,p_environment text,p_products uuid[],p_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_ids uuid[]; v_existing public.orders%rowtype; v_items uuid[]; v_code text:=nullif(upper(btrim(p_code)),''); v_snapshot jsonb;
begin
  if p_provider not in ('paddle','whop') or p_environment not in ('sandbox','live') or
     not exists(select 1 from public.payment_environment_config where singleton and environment=p_environment)
  then raise exception 'Payment environment does not match this database'; end if;
  if not public.account_allowed(p_user) or not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null)
  then raise exception 'Verified account required'; end if;
  if p_products is null or cardinality(p_products) not between 1 and 50 or array_position(p_products,null) is not null
  then raise exception 'Invalid product selection'; end if;
  select array_agg(distinct x order by x) into v_ids from unnest(p_products) x;
  perform 1 from public.profiles where id=p_user for update;
  if exists(select 1 from public.purchases where user_id=p_user and product_id=any(v_ids) and active)
    or exists(select 1 from public.order_items i join public.orders o on o.id=i.order_id
      where i.addon_id=any(v_ids) and o.user_id=p_user and o.status='paid' and i.revoked_at is null)
  then raise exception 'A selected product or add-on is already owned'; end if;
  select o.* into v_existing from public.orders o where o.user_id=p_user and o.provider_environment=p_environment
    and o.provider in ('paddle','whop') and (o.status='pending' or (o.status='failed' and o.checkout_reference is not null))
    and exists(select 1 from public.order_items i where i.order_id=o.id and coalesce(i.product_id,i.addon_id)=any(v_ids))
    order by o.created_at desc,o.id limit 1;
  if found then
    select array_agg(coalesce(product_id,addon_id) order by coalesce(product_id,addon_id)) into v_items
    from public.order_items where order_id=v_existing.id;
    return jsonb_build_object('kind',case when v_items=v_ids and v_existing.coupon_code is not distinct from v_code and v_existing.provider=p_provider then 'reuse' else 'conflict' end,'id',v_existing.id);
  end if;
  v_snapshot:=public.begin_paid_order(p_user,p_provider,p_environment,v_ids,v_code);
  return jsonb_build_object('kind','new','id',v_snapshot->>'id','snapshot',v_snapshot);
end $$;

-- A previously reserved order must not reopen if another order granted its items.
create function public.payment_order_can_resume(p_order uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.orders o where o.id=p_order and o.status='pending' and o.checkout_reference is not null
    and o.payment_review is null and o.payment_check_error is null
    and o.payment_provider_status in ('draft','ready','awaiting_payment','checkout_open')
    and public.account_allowed(o.user_id)
    and not exists(select 1 from public.order_items i where i.order_id=o.id and (
      exists(select 1 from public.purchases p where p.user_id=o.user_id and p.product_id=i.product_id and p.active)
      or exists(select 1 from public.order_items j join public.orders other on other.id=j.order_id
        where j.addon_id=i.addon_id and j.revoked_at is null and other.user_id=o.user_id and other.status='paid')
    )))
$$;
revoke all on function public.payment_order_can_resume(uuid) from public,anon,authenticated;
grant execute on function public.payment_order_can_resume(uuid) to service_role;

-- Keep diagnostics consistent when a webhook closes an order.
create function public.sync_payment_terminal_status() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.status is distinct from old.status and new.provider in ('paddle','whop') and new.status in ('paid','refunded','disputed') then
    new.payment_provider_status:=case when new.status='paid' and new.provider='paddle' then 'completed' else new.status end;
    new.payment_next_check_at:=null;
    new.payment_check_error:=null;
  end if;
  return new;
end $$;
create trigger sync_payment_terminal_status before update of status on public.orders
for each row execute function public.sync_payment_terminal_status();
revoke all on function public.sync_payment_terminal_status() from public,anon,authenticated;

-- Lease + cooldown across browser, administrator and scheduled worker. No customer writes.
create function public.claim_payment_check(p_order uuid,p_environment text,p_scheduled boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.orders%rowtype;
begin
  if not exists(select 1 from public.payment_environment_config where singleton and environment=p_environment) then raise exception 'Payment environment does not match this database';end if;
  update public.orders set payment_check_token=gen_random_uuid(),payment_check_until=now()+interval '90 seconds',
    payment_checked_at=now(),payment_check_count=payment_check_count+1
  where id=p_order and provider_environment=p_environment and provider in ('paddle','whop')
    and (status='pending' or (status='failed' and checkout_reference is not null))
    and (checkout_reference is not null or created_at<now()-interval '2 minutes')
    and (payment_check_until is null or payment_check_until<now())
    and (payment_checked_at is null or payment_checked_at<now()-interval '10 seconds')
    and (not p_scheduled or payment_next_check_at is null or payment_next_check_at<=now())
  returning * into o;
  if not found then return null; end if;
  return to_jsonb(o);
end $$;
revoke all on function public.reserve_payment_checkout(uuid,text,text,uuid[],text),public.claim_payment_check(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.reserve_payment_checkout(uuid,text,text,uuid[],text),public.claim_payment_check(uuid,text,boolean) to service_role;
commit;
