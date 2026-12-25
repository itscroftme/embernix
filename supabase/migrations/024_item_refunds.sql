begin;
alter table public.order_items add column if not exists revoked_at timestamptz;
create table if not exists public.paddle_item_refunds (
 adjustment_id text primary key, order_id uuid not null references public.orders(id), created_at timestamptz not null default now()
);
alter table public.paddle_item_refunds enable row level security;
revoke all on public.paddle_item_refunds from public,anon,authenticated;
create or replace function public.apply_paddle_item_refund(p_environment text,p_payment text,p_adjustment text,p_prices text[],p_manual boolean) returns text
language plpgsql security definer set search_path='' as $$
declare o public.orders%rowtype; r record; alt uuid;
begin
 select * into o from public.orders where provider='paddle' and provider_environment=p_environment and provider_reference=p_payment for update;
 if not found then return 'unmatched'; end if;
 if o.status in ('refunded','disputed') then return 'blocked'; end if;
 if o.status<>'paid' then return 'unmatched'; end if;
 if exists(select 1 from public.paddle_item_refunds where adjustment_id=p_adjustment) then return 'duplicate'; end if;
 if p_prices is null or exists(select 1 from unnest(p_prices) x where x is null or (select count(*) from public.order_items i where i.order_id=o.id and i.provider_price_id=x)<>1) then raise exception 'Refund item mapping mismatch'; end if;
 perform 1 from public.profiles where id=o.user_id for update;
 insert into public.paddle_item_refunds(adjustment_id,order_id) values(p_adjustment,o.id) on conflict do nothing;
 if not found then return 'duplicate'; end if;
 for r in update public.order_items set revoked_at=now() where order_id=o.id and provider_price_id=any(p_prices) and revoked_at is null returning product_id loop
  if r.product_id is not null then
   select other.id into alt from public.orders other join public.order_items i on i.order_id=other.id where other.user_id=o.user_id and other.status='paid' and other.id<>o.id and i.product_id=r.product_id and i.revoked_at is null order by other.created_at desc limit 1;
   update public.purchases set active=(alt is not null),order_id=coalesce(alt,o.id) where user_id=o.user_id and product_id=r.product_id and order_id=o.id;
  end if;
 end loop;
 if p_manual then update public.orders set payment_review='Partial line refund requires review' where id=o.id; end if;
 return 'applied';
end $$;
revoke all on function public.apply_paddle_item_refund(text,text,text,text[],boolean) from public,anon,authenticated;
grant execute on function public.apply_paddle_item_refund(text,text,text,text[],boolean) to service_role;
create or replace function public.begin_paid_order(p_user uuid,p_provider text,p_environment text,p_products uuid[],p_code text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_ids uuid[]; v_count integer; v_sum integer; v_percent integer:=0; v_discount integer; v_items jsonb; v_code text:=nullif(upper(btrim(p_code)),'');
begin
 if not public.account_allowed(p_user) then raise exception 'Account restricted'; end if;
 if p_provider not in ('paddle','whop') or p_environment not in ('sandbox','live') then raise exception 'Invalid payment configuration'; end if;
 if not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then raise exception 'Verified email required';end if;
 if p_products is null or cardinality(p_products) not between 1 and 50 or array_position(p_products,null) is not null then raise exception 'Invalid product selection';end if;
 select array_agg(distinct x order by x) into v_ids from unnest(p_products) x;
 perform public.assert_addon_dependencies(p_user,v_ids);
 if exists(select 1 from public.software_addons where id=any(v_ids)) then
 if p_provider<>'paddle' then raise exception 'Add-ons require Paddle checkout'; end if;
 if v_code is not null then raise exception 'Coupons are not supported for add-ons yet'; end if;
 end if;
 if p_provider='whop' and cardinality(v_ids)>1 then raise exception 'Checkout currently supports one product at a time';end if;
 perform 1 from public.profiles where id=p_user for update;
 if (select count(*) from public.orders where user_id=p_user and provider<>'free' and created_at>now()-interval '1 minute')>=5 then raise exception 'Too many checkout attempts. Please wait a minute';end if;
 perform 1 from public.products where id=any(v_ids) order by id for share;
 perform 1 from public.software_addons where id=any(v_ids) order by id for share;
 if exists(select 1 from public.software_addons a where a.id=any(v_ids) and not (a.product_id=any(v_ids)) and not exists(select 1 from public.purchases p where p.user_id=p_user and p.product_id=a.product_id and p.active)) then raise exception 'Add-on requires its base product'; end if;
 if exists(select 1 from public.order_items i join public.orders o on o.id=i.order_id where i.addon_id=any(v_ids) and o.user_id=p_user and o.status='paid' and i.revoked_at is null) then raise exception 'An add-on is already owned'; end if;
 select count(*),sum(price_cents),jsonb_agg(jsonb_build_object('product_id',product_id,'addon_id',addon_id,'title',title,'price_cents',price_cents,'provider_price_id',case when p_provider='paddle' then paddle_price_id else whop_plan_id end) order by id)
 into v_count,v_sum,v_items from (select id,id as product_id,null::uuid as addon_id,title,price_cents,paddle_price_id,whop_plan_id from public.products where id=any(v_ids) and published and price_cents>0
 union all select a.id,null::uuid,a.id,a.title,a.price_cents,case when p_environment='sandbox' then a.paddle_sandbox_price_id else a.paddle_live_price_id end,null::text from public.software_addons a join public.products p on p.id=a.product_id where a.id=any(v_ids) and a.published and a.deleted_at is null and a.price_cents>0 and p.published) cart;
 if v_count<>cardinality(v_ids) then raise exception 'Claim free products separately or remove unavailable products';end if;
 if exists(select 1 from public.purchases where user_id=p_user and product_id=any(v_ids) and active) then raise exception 'A product is already owned';end if;
 if exists(select 1 from jsonb_array_elements(v_items) x where nullif(x->>'provider_price_id','') is null) then raise exception 'A product is not configured for checkout';end if;
 if (select count(distinct x->>'provider_price_id') from jsonb_array_elements(v_items) x)<>v_count then raise exception 'Duplicate payment price mapping';end if;
 if v_code is not null then
 select percent_off into v_percent from public.coupons where code=v_code and active;
 if not found then raise exception 'Invalid or inactive coupon';end if;
 end if;
 v_discount:=round(v_sum::numeric*v_percent/100);
 if v_sum-v_discount<=0 then raise exception 'This coupon cannot be used for paid checkout';end if;
 insert into public.orders(user_id,provider,provider_environment,total_cents,subtotal_cents,discount_cents,coupon_code) values(p_user,p_provider,p_environment,v_sum-v_discount,v_sum,v_discount,v_code) returning id into v_id;
 insert into public.order_items(order_id,product_id,addon_id,title,price_cents,provider_price_id)
 select v_id,(x->>'product_id')::uuid,(x->>'addon_id')::uuid,x->>'title',(x->>'price_cents')::integer,x->>'provider_price_id' from jsonb_array_elements(v_items) x;
 return jsonb_build_object('id',v_id,'items',v_items,'subtotal_cents',v_sum,'discount_cents',v_discount,'percent_off',v_percent,'coupon_code',v_code);
end $$;
create or replace function public.owned_software_addons() returns setof uuid language sql stable security definer set search_path='' as $$
 select distinct i.addon_id from public.order_items i join public.orders o on o.id=i.order_id where i.addon_id is not null and o.user_id=auth.uid() and o.status='paid' and i.revoked_at is null and public.account_allowed(auth.uid());
$$;
revoke all on function public.owned_software_addons() from public,anon;
grant execute on function public.owned_software_addons() to authenticated;
-- Paid order items are the entitlement ledger. Refunded/disputed orders
-- no longer qualify; a separate active base purchase is always required.
create or replace function public.my_software_addons(p_product uuid)
returns table(id uuid,title text,version text)
language sql stable security definer set search_path='' as $$
 select a.id,a.title,a.version from public.software_addons a
 where a.product_id=p_product and public.account_allowed(auth.uid())
 and exists(select 1 from public.purchases p where p.user_id=auth.uid() and p.product_id=a.product_id and p.active)
 and exists(select 1 from public.order_items i join public.orders o on o.id=i.order_id where i.addon_id=a.id and o.user_id=auth.uid() and o.status='paid' and i.revoked_at is null)
 order by a.title,a.id;
$$;
create or replace function public.addon_download_path(p_addon uuid)
returns text language sql stable security definer set search_path='' as $$
 select a.file_path from public.software_addons a where a.id=p_addon
 and exists(select 1 from public.my_software_addons(a.product_id) x where x.id=a.id);
$$;
revoke all on function public.my_software_addons(uuid),public.addon_download_path(uuid) from public,anon;
grant execute on function public.my_software_addons(uuid),public.addon_download_path(uuid) to authenticated;
create or replace function public.review_paid_order(p_provider text,p_environment text,p_payment text,p_event text,p_state text) returns text
language plpgsql security definer set search_path='' as $$
declare o public.orders%rowtype; r record; alt uuid;
begin
 if p_state not in ('refunded','disputed','manual review') then raise exception 'Invalid review status';end if;
 select * into o from public.orders where provider=p_provider and provider_environment=p_environment and (provider_reference=p_payment or (provider='paddle' and checkout_reference=p_payment)) for update;
 if not found then return 'unmatched';end if;
 insert into public.payment_events(provider,event_id) values(p_provider,p_event) on conflict do nothing;
 if not found then return 'duplicate';end if;
 if p_state='manual review' then update public.orders set payment_review='Provider adjustment requires review' where id=o.id;return 'review';end if;
 perform 1 from public.profiles where id=o.user_id for update;
 update public.orders set status=p_state,payment_review=null where id=o.id;
 for r in select product_id from public.order_items where order_id=o.id loop
 select other.id into alt from public.orders other join public.order_items i on i.order_id=other.id where other.user_id=o.user_id and other.status='paid' and other.id<>o.id and i.product_id=r.product_id and i.revoked_at is null order by other.created_at desc limit 1;
 update public.purchases set active=(alt is not null),order_id=coalesce(alt,o.id) where user_id=o.user_id and product_id=r.product_id and order_id=o.id;
 end loop;
 return p_state;
end $$;


commit;
