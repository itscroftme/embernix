-- Require an active base entitlement or a base product in the same order.
create or replace function public.assert_addon_dependencies(p_user uuid,p_ids uuid[]) returns void language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.product_addons a where a.addon_id=any(p_ids) and not (a.product_id=any(p_ids)) and not exists(select 1 from public.purchases p where p.user_id=p_user and p.product_id=a.product_id and p.active)) then raise exception 'Add-on requires its base product'; end if;
end $$;
revoke all on function public.assert_addon_dependencies(uuid,uuid[]) from public,anon,authenticated;
create or replace function public.claim_free_products(p_products uuid[]) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_order uuid; v_ids uuid[]; v_new uuid[]; v_locked integer;
begin
 if not public.account_allowed(auth.uid()) then raise exception 'Account restricted'; end if;
 if v_user is null or not exists(select 1 from auth.users where id=v_user and email_confirmed_at is not null) then
   raise exception 'Verified email required';
 end if;
 if p_products is null or cardinality(p_products) not between 1 and 50 or array_position(p_products,null) is not null then raise exception 'Invalid product selection'; end if;
 select array_agg(distinct x order by x) into v_ids from unnest(p_products) x;
 perform public.assert_addon_dependencies(v_user,v_ids);
 -- Serialize claims by the same customer, then lock products in a consistent order.
 perform 1 from public.profiles where id=v_user for update;
 perform 1 from public.products where id=any(v_ids) order by id for update;
 get diagnostics v_locked=row_count;
 if v_locked<>cardinality(v_ids) or exists(select 1 from public.products where id=any(v_ids) and (not published or price_cents<>0)) then
   raise exception 'Only published free products can be claimed';
 end if;
 select array_agg(x) into v_new from unnest(v_ids) x where not exists(select 1 from public.purchases p where p.user_id=v_user and p.product_id=x and p.active);
 if v_new is null then return null; end if;
 insert into public.orders(user_id,provider,status,total_cents) values(v_user,'free','paid',0) returning id into v_order;
 insert into public.order_items(order_id,product_id,title,price_cents)
 select v_order,id,title,0 from public.products where id=any(v_new);
 insert into public.purchases(user_id,product_id,order_id,active)
 select v_user,id,v_order,true from public.products where id=any(v_new)
 on conflict(user_id,product_id) do update set order_id=excluded.order_id,active=true,created_at=now();
 insert into public.notifications(user_id,type,title,message,link)
 values(v_user,'purchase','Products claimed','Your free products are ready in My purchases.','/account/purchases');
 return v_order;
end $$;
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
create or replace function public.quote_cart(p_products uuid[],p_code text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_ids uuid[]; v_total bigint; v_count integer; v_percent integer:=0; v_discount bigint;
begin
 if auth.uid() is null then raise exception 'Sign in required';end if;
 if p_products is null or cardinality(p_products) not between 1 and 50 or array_position(p_products,null) is not null then raise exception 'Invalid product selection';end if;
 select array_agg(distinct x order by x) into v_ids from unnest(p_products) x;
 perform public.assert_addon_dependencies(auth.uid(),v_ids);
 select count(*),coalesce(sum(price_cents),0) into v_count,v_total from public.products where id=any(v_ids) and published;
 if v_count<>cardinality(v_ids) then raise exception 'A cart product is no longer available'; end if;
 if nullif(btrim(p_code),'') is not null then
  select percent_off into v_percent from public.coupons where code=upper(btrim(p_code)) and active;
  if not found then raise exception 'Invalid or inactive coupon'; end if;
 end if;
 v_discount:=round(v_total::numeric*v_percent/100)::bigint;
 return jsonb_build_object('subtotal_cents',v_total,'discount_cents',v_discount,'total_cents',v_total-v_discount,'percent_off',v_percent,'code',nullif(upper(btrim(p_code)),''));
end $$;
