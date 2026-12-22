-- Phase 02: additive migration. Run after 001_foundation.sql.
begin;
alter table public.products add column if not exists description_json jsonb;
alter table public.products add column if not exists seo_index boolean not null default true;
alter table public.products add column if not exists social_image_url text;
alter table public.reviews add column if not exists team_reply text check(team_reply is null or length(team_reply)<=2000);
alter table public.reviews add column if not exists replied_at timestamptz;
alter table public.reviews add column if not exists edited_at timestamptz;
alter table public.coupons add constraint coupons_normalized_code check(code = upper(code) and code ~ '^[A-Z0-9_-]{3,40}$') not valid;
-- A claim is an actual zero-price order. A coupon is never sufficient to grant a paid product.
create function public.claim_free_products(p_products uuid[]) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_order uuid; v_ids uuid[]; v_new uuid[]; v_locked integer;
begin
 if v_user is null or not exists(select 1 from auth.users where id=v_user and email_confirmed_at is not null) then
   raise exception 'Verified email required';
 end if;
 if p_products is null or cardinality(p_products) not between 1 and 50 or array_position(p_products,null) is not null then raise exception 'Invalid product selection'; end if;
 select array_agg(distinct x order by x) into v_ids from unnest(p_products) x;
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
revoke all on function public.claim_free_products(uuid[]) from public,anon;
grant execute on function public.claim_free_products(uuid[]) to authenticated;

-- Quotes use database prices, never prices submitted by the browser.
-- This is a preview only; Phase 03 must recalculate and validate at actual checkout.
create function public.quote_cart(p_products uuid[],p_code text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_ids uuid[]; v_total bigint; v_count integer; v_percent integer:=0; v_discount bigint;
begin
 if auth.uid() is null then raise exception 'Sign in required';end if;
 if p_products is null or cardinality(p_products) not between 1 and 50 or array_position(p_products,null) is not null then raise exception 'Invalid product selection';end if;
 select array_agg(distinct x order by x) into v_ids from unnest(p_products) x;
 select count(*),coalesce(sum(price_cents),0) into v_count,v_total from public.products where id=any(v_ids) and published;
 if v_count<>cardinality(v_ids) then raise exception 'A cart product is no longer available'; end if;
 if nullif(btrim(p_code),'') is not null then
  select percent_off into v_percent from public.coupons where code=upper(btrim(p_code)) and active;
  if not found then raise exception 'Invalid or inactive coupon'; end if;
 end if;
 v_discount:=round(v_total::numeric*v_percent/100)::bigint;
 return jsonb_build_object('subtotal_cents',v_total,'discount_cents',v_discount,'total_cents',v_total-v_discount,'percent_off',v_percent,'code',nullif(upper(btrim(p_code)),''));
end $$;
revoke all on function public.quote_cart(uuid[],text) from public,anon;
grant execute on function public.quote_cart(uuid[],text) to authenticated;

-- Owners may edit their review, while moderation and team replies remain intact.
create or replace function public.submit_review(p_product uuid,p_rating integer,p_body text) returns void language plpgsql security definer set search_path='' as $$
declare v_name text;
begin
 if auth.uid() is null or not exists(select 1 from public.purchases where user_id=auth.uid() and product_id=p_product and active) then raise exception 'Verified purchase required';end if;
 if p_rating is null or p_rating not between 1 and 5 or p_body is null or length(btrim(p_body)) not between 1 and 2000 then raise exception 'Invalid review';end if;
 select username into v_name from public.profiles where id=auth.uid();
 insert into public.reviews(user_id,product_id,username,rating,body) values(auth.uid(),p_product,v_name,p_rating,btrim(p_body))
 on conflict(user_id,product_id) do update set rating=excluded.rating,body=excluded.body,username=excluded.username,edited_at=now();
end$$;

-- Admin notes can be corrected without changing the binary or re-notifying owners.
create function public.update_release_notes(p_release uuid,p_notes text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Admin required'; end if;
 update public.product_releases set notes=coalesce(p_notes,'') where id=p_release;
 if not found then raise exception 'Release not found';end if;
end$$;
revoke all on function public.update_release_notes(uuid,text) from public,anon;
grant execute on function public.update_release_notes(uuid,text) to authenticated;

-- Explicitly limit notification writes, even on projects with broad default table grants.
revoke update on public.notifications from anon,authenticated;
grant update(read_at) on public.notifications to authenticated;
-- News and release notifications are still inserted only through controlled functions.
revoke insert on public.notifications from anon,authenticated;
revoke insert,update,delete on public.orders,public.order_items,public.purchases,public.payment_events from anon,authenticated;
commit;
