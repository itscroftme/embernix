begin;
alter table public.products add column whop_plan_id text;
alter table public.coupons add column whop_promo_id text;
alter table public.orders add column provider_environment text check(provider_environment in ('sandbox','live'));
alter table public.orders add column checkout_reference text;
alter table public.orders add column subtotal_cents integer;
alter table public.orders add column discount_cents integer not null default 0;
alter table public.orders add column tax_cents integer not null default 0;
alter table public.orders add column coupon_code text;
alter table public.orders add column payment_review text;
alter table public.order_items add column provider_price_id text;
create unique index orders_checkout_ref_idx on public.orders(provider,provider_environment,checkout_reference) where checkout_reference is not null;

create function public.begin_paid_order(p_user uuid,p_provider text,p_environment text,p_products uuid[],p_code text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_ids uuid[]; v_count integer; v_sum integer; v_percent integer:=0; v_discount integer; v_items jsonb; v_code text:=nullif(upper(btrim(p_code)),'');
begin
 if p_provider not in ('paddle','whop') or p_environment not in ('sandbox','live') then raise exception 'Invalid payment configuration'; end if;
 if not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then raise exception 'Verified email required';end if;
 if p_products is null or cardinality(p_products) not between 1 and 50 or array_position(p_products,null) is not null then raise exception 'Invalid product selection';end if;
 select array_agg(distinct x order by x) into v_ids from unnest(p_products) x;
 if p_provider='whop' and cardinality(v_ids)>1 then raise exception 'Checkout currently supports one product at a time';end if;
 perform 1 from public.profiles where id=p_user for update;
 if (select count(*) from public.orders where user_id=p_user and provider<>'free' and created_at>now()-interval '1 minute')>=5 then raise exception 'Too many checkout attempts. Please wait a minute';end if;
 perform 1 from public.products where id=any(v_ids) order by id for share;
 select count(*),sum(price_cents),jsonb_agg(jsonb_build_object('product_id',id,'title',title,'price_cents',price_cents,'provider_price_id',case when p_provider='paddle' then paddle_price_id else whop_plan_id end) order by id)
 into v_count,v_sum,v_items from public.products where id=any(v_ids) and published and price_cents>0;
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
 insert into public.order_items(order_id,product_id,title,price_cents,provider_price_id)
 select v_id,(x->>'product_id')::uuid,x->>'title',(x->>'price_cents')::integer,x->>'provider_price_id' from jsonb_array_elements(v_items) x;
 return jsonb_build_object('id',v_id,'items',v_items,'subtotal_cents',v_sum,'discount_cents',v_discount,'percent_off',v_percent,'coupon_code',v_code);
end $$;

create function public.complete_paid_order(p_order uuid,p_provider text,p_environment text,p_event text,p_payment text,p_checkout text,p_currency text,p_subtotal integer,p_discount integer,p_tax integer,p_total integer,p_items jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare o public.orders%rowtype; v_expected jsonb; v_actual jsonb;
begin
 select * into o from public.orders where id=p_order and provider=p_provider and provider_environment=p_environment for update;
 if not found then raise exception 'Order not found';end if;
 if o.checkout_reference is null or o.checkout_reference is distinct from p_checkout or p_payment is null or p_payment='' then raise exception 'Checkout reference mismatch';end if;
 if o.provider_reference is not null and o.provider_reference<>p_payment then raise exception 'Payment reference mismatch';end if;
 if exists(select 1 from public.payment_events where provider=p_provider and event_id=p_event) then return 'duplicate';end if;
 if o.status in ('refunded','disputed') then return 'blocked';end if;
 if o.status='paid' then return 'already paid';end if;
 select jsonb_agg(jsonb_build_object('price_id',provider_price_id,'quantity',1) order by provider_price_id) into v_expected from public.order_items where order_id=p_order;
 select jsonb_agg(x order by x->>'price_id') into v_actual from jsonb_array_elements(p_items) x;
 if v_expected is distinct from v_actual or p_currency is distinct from 'USD' or p_subtotal is distinct from o.subtotal_cents or p_discount is distinct from o.discount_cents or p_tax is null or p_tax<0 or p_total is distinct from (p_subtotal-p_discount+p_tax) then raise exception 'Payment amount or item mismatch';end if;
 perform 1 from public.profiles where id=o.user_id for update;
 insert into public.payment_events(provider,event_id) values(p_provider,p_event) on conflict do nothing;
 if not found then return 'duplicate';end if;
 update public.orders set provider_reference=p_payment,status='paid',tax_cents=p_tax,total_cents=p_total,payment_review=null where id=p_order;
 insert into public.purchases(user_id,product_id,order_id,active) select o.user_id,product_id,p_order,true from public.order_items where order_id=p_order
 on conflict(user_id,product_id) do update set order_id=excluded.order_id,active=true;
 insert into public.notifications(user_id,type,title,message,link) values(o.user_id,'purchase','Purchase complete','Your products are ready to download.','/account/purchases');
 return 'paid';
end $$;

create function public.review_paid_order(p_provider text,p_environment text,p_payment text,p_event text,p_state text) returns text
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
 select other.id into alt from public.orders other join public.order_items i on i.order_id=other.id where other.user_id=o.user_id and other.status='paid' and other.id<>o.id and i.product_id=r.product_id order by other.created_at desc limit 1;
 update public.purchases set active=(alt is not null),order_id=coalesce(alt,o.id) where user_id=o.user_id and product_id=r.product_id and order_id=o.id;
 end loop;
 return p_state;
end $$;

revoke all on function public.begin_paid_order(uuid,text,text,uuid[],text),public.complete_paid_order(uuid,text,text,text,text,text,text,integer,integer,integer,integer,jsonb),public.review_paid_order(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.begin_paid_order(uuid,text,text,uuid[],text),public.complete_paid_order(uuid,text,text,text,text,text,text,integer,integer,integer,integer,jsonb),public.review_paid_order(text,text,text,text,text) to service_role;
grant select,update on public.orders to service_role;
grant select on public.coupons to service_role;
commit;
