begin;
alter table public.profiles add column if not exists moderation_status text not null default 'active' check (moderation_status in ('active','suspended','banned')), add column if not exists suspended_until timestamptz, add column if not exists moderation_reason text;
create or replace function public.account_allowed(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.profiles where id=p_user and (moderation_status='active' or (moderation_status='suspended' and suspended_until<=now()))) $$;
revoke all on function public.account_allowed(uuid) from public;
grant execute on function public.account_allowed(uuid) to authenticated,service_role;
create or replace function public.admin_moderate(p_user uuid,p_status text,p_days integer,p_reason text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Administrator required'; end if;
 if p_status not in ('active','suspended','banned') or p_status is null then raise exception 'Invalid status'; end if;
 if p_status='suspended' and p_days is not null and p_days not in (1,7,30) then raise exception 'Invalid duration'; end if;
 if p_status<>'active' and (p_reason is null or length(trim(p_reason)) not between 1 and 500) then raise exception 'Reason required'; end if;
 update public.profiles set moderation_status=p_status,suspended_until=case when p_status='suspended' then now()+make_interval(days=>p_days) end,moderation_reason=case when p_status<>'active' then trim(p_reason) end where id=p_user and role='customer';
 if not found then raise exception 'Only customer accounts may be moderated'; end if;
end $$;
create or replace function public.admin_license(p_user uuid,p_product uuid,p_action text,p_notify boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare v_row public.purchases%rowtype; v_title text;
begin
 if not public.is_admin() then raise exception 'Administrator required'; end if;
 perform 1 from public.profiles where id=p_user for update; if not found then raise exception 'Customer not found'; end if;
 select title into v_title from public.products where id=p_product; if not found then raise exception 'Product not found'; end if;
 select * into v_row from public.purchases where user_id=p_user and product_id=p_product for update;
 if p_action='grant' then
  if found then raise exception 'License already exists; restore it instead'; end if;
  insert into public.purchases(user_id,product_id,active) values(p_user,p_product,true);
 elsif p_action='revoke' then
  update public.purchases set active=false where user_id=p_user and product_id=p_product and active; if not found then raise exception 'Active license not found'; end if;
 elsif p_action='restore' then
  if v_row.order_id is not null and not exists(select 1 from public.orders where id=v_row.order_id and status='paid') then raise exception 'Original order is not paid'; end if;
  update public.purchases set active=true where user_id=p_user and product_id=p_product and not active; if not found then raise exception 'Revoked license not found'; end if;
 else raise exception 'Invalid action'; end if;
 if p_notify and p_action in ('grant','restore') then insert into public.notifications(user_id,type,title,message,link) values(p_user,'purchase','Product access granted',v_title,'/account/purchases'); end if;
end $$;
revoke all on function public.admin_moderate(uuid,text,integer,text),public.admin_license(uuid,uuid,text,boolean) from public,anon;
grant execute on function public.admin_moderate(uuid,text,integer,text),public.admin_license(uuid,uuid,text,boolean) to authenticated;
create or replace function public.download_path(p_release uuid) returns text language sql stable security definer set search_path='' as $$
 select f.file_path from public.release_files f join public.product_releases r on r.id=f.release_id where public.account_allowed(auth.uid()) and r.id=p_release and exists(select 1 from public.purchases p where p.product_id=r.product_id and p.user_id=auth.uid() and p.active)
$$;
create or replace function public.can_download(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.release_files f join public.product_releases r on r.id=f.release_id join public.purchases p on p.product_id=r.product_id where public.account_allowed(auth.uid()) and f.file_path=p_path and p.user_id=auth.uid() and p.active)
$$;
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
create or replace function public.submit_review(p_product uuid,p_rating integer,p_body text) returns void language plpgsql security definer set search_path='' as $$
declare v_name text;
begin
 if not public.account_allowed(auth.uid()) then raise exception 'Account restricted'; end if;
 if auth.uid() is null or not exists(select 1 from public.purchases where user_id=auth.uid() and product_id=p_product and active) then raise exception 'Verified purchase required';end if;
 if p_rating is null or p_rating not between 1 and 5 or p_body is null or length(btrim(p_body)) not between 1 and 2000 then raise exception 'Invalid review';end if;
 select username into v_name from public.profiles where id=auth.uid();
 insert into public.reviews(user_id,product_id,username,rating,body) values(auth.uid(),p_product,v_name,p_rating,btrim(p_body))
 on conflict(user_id,product_id) do update set rating=excluded.rating,body=excluded.body,username=excluded.username,edited_at=now();
end$$;
create or replace function public.begin_paid_order(p_user uuid,p_provider text,p_environment text,p_products uuid[],p_code text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_ids uuid[]; v_count integer; v_sum integer; v_percent integer:=0; v_discount integer; v_items jsonb; v_code text:=nullif(upper(btrim(p_code)),'');
begin
 if not public.account_allowed(p_user) then raise exception 'Account restricted'; end if;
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
create or replace function public.create_support_ticket(p_subject text,p_category text,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_id uuid; v_number integer;
begin
 if not public.account_allowed(auth.uid()) then raise exception 'Account restricted'; end if;
  if v_user is null or not exists(select 1 from auth.users where id=v_user and email_confirmed_at is not null) then
    raise exception 'Verified email required';
  end if;
  if p_subject is null or char_length(btrim(p_subject)) not between 3 and 120 or p_subject ~ '[[:cntrl:]]' or
     p_body is null or char_length(btrim(p_body)) not between 1 and 5000 or p_body !~ '[^[:space:]]' or
     p_category is null or p_category not in ('general','technical','billing','downloads') then
    raise exception 'Invalid ticket details';
  end if;
  -- Serializes creation by the same customer to enforce the anti-spam limit.
  perform 1 from public.profiles where id=v_user for update;
  if (select count(*) from public.support_tickets where user_id=v_user and created_at>now()-interval '1 hour')>=10 then
    raise exception 'Ticket creation limit reached';
  end if;
  insert into public.support_tickets(user_id,subject,category)
    values(v_user,btrim(p_subject),p_category) returning id,ticket_number into v_id,v_number;
  insert into public.support_ticket_messages(ticket_id,author_id,author_role,body)
    values(v_id,v_user,'customer',btrim(p_body));
  insert into public.notifications(user_id,type,title,message,link)
    select id,'ticket','New support ticket','Ticket #'||v_number||': '||btrim(p_subject),'/admin/tickets/'||v_id
    from public.profiles where role='admin' and id<>v_user;
  return v_id;
end $$;
create or replace function public.reply_support_ticket(p_ticket uuid,p_body text,p_staff boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_ticket public.support_tickets%rowtype; v_staff boolean:=coalesce(p_staff,false);
begin
 if not public.account_allowed(auth.uid()) then raise exception 'Account restricted'; end if;
  if v_user is null or not exists(select 1 from auth.users where id=v_user and email_confirmed_at is not null) then
    raise exception 'Verified email required';
  end if;
  if v_staff and not public.is_admin() then raise exception 'Ticket unavailable'; end if;
  select * into v_ticket from public.support_tickets where id=p_ticket and (v_staff or user_id=v_user) for update;
  if not found then raise exception 'Ticket unavailable'; end if;
  if v_ticket.status='closed' then raise exception 'Ticket is closed'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 5000 or p_body !~ '[^[:space:]]' then raise exception 'Invalid message'; end if;
  if (select count(*) from public.support_ticket_messages where ticket_id=p_ticket and author_id=v_user and created_at>now()-interval '1 minute')>=20 then
    raise exception 'Reply limit reached';
  end if;
  insert into public.support_ticket_messages(ticket_id,author_id,author_role,body)
    values(p_ticket,v_user,case when v_staff then 'admin' else 'customer' end,btrim(p_body));
  update public.support_tickets set status=case when v_staff then 'replied' else 'open' end,updated_at=now() where id=p_ticket;
  if v_staff then
    insert into public.notifications(user_id,type,title,message,link)
      values(v_ticket.user_id,'ticket','Support ticket replied','A reply is available on ticket #'||v_ticket.ticket_number||'.','/account/tickets/'||p_ticket);
  else
    insert into public.notifications(user_id,type,title,message,link)
      select id,'ticket','New ticket reply','A customer replied to ticket #'||v_ticket.ticket_number||'.','/admin/tickets/'||p_ticket
      from public.profiles where role='admin' and id<>v_user;
  end if;
end $$;
create or replace function public.set_support_ticket_status(p_ticket uuid,p_status text,p_staff boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_ticket public.support_tickets%rowtype; v_staff boolean:=coalesce(p_staff,false);
begin
 if not public.account_allowed(auth.uid()) then raise exception 'Account restricted'; end if;
  if v_user is null or not exists(select 1 from auth.users where id=v_user and email_confirmed_at is not null) then
    raise exception 'Verified email required';
  end if;
  if v_staff and not public.is_admin() then raise exception 'Ticket unavailable'; end if;
  select * into v_ticket from public.support_tickets where id=p_ticket and (v_staff or user_id=v_user) for update;
  if not found then raise exception 'Ticket unavailable'; end if;
  if p_status is null or p_status not in ('open','closed') then raise exception 'Invalid ticket status'; end if;
  if p_status=v_ticket.status then return; end if;
  if p_status='open' and v_ticket.status<>'closed' then raise exception 'Invalid ticket status'; end if;
  update public.support_tickets set status=p_status,updated_at=now() where id=p_ticket;
  if v_staff then
    insert into public.notifications(user_id,type,title,message,link)
      values(v_ticket.user_id,'ticket',case when p_status='closed' then 'Support ticket closed' else 'Support ticket reopened' end,
        'Ticket #'||v_ticket.ticket_number||' has been '||case when p_status='closed' then 'closed.' else 'reopened.' end,'/account/tickets/'||p_ticket);
  else
    insert into public.notifications(user_id,type,title,message,link)
      select id,'ticket',case when p_status='closed' then 'Customer closed ticket' else 'Customer reopened ticket' end,
        'Ticket #'||v_ticket.ticket_number||' has been '||case when p_status='closed' then 'closed.' else 'reopened.' end,'/admin/tickets/'||p_ticket
      from public.profiles where role='admin' and id<>v_user;
  end if;
end $$;
create policy moderation_guard on public.purchases as restrictive for all to authenticated using (public.account_allowed(auth.uid())) with check (public.account_allowed(auth.uid()));
create policy moderation_guard on public.orders as restrictive for all to authenticated using (public.account_allowed(auth.uid())) with check (public.account_allowed(auth.uid()));
create policy moderation_guard on public.order_items as restrictive for all to authenticated using (public.account_allowed(auth.uid())) with check (public.account_allowed(auth.uid()));
create policy moderation_guard on public.notifications as restrictive for all to authenticated using (public.account_allowed(auth.uid())) with check (public.account_allowed(auth.uid()));
create policy moderation_guard on public.support_tickets as restrictive for all to authenticated using (public.account_allowed(auth.uid())) with check (public.account_allowed(auth.uid()));
create policy moderation_guard on public.support_ticket_messages as restrictive for all to authenticated using (public.account_allowed(auth.uid())) with check (public.account_allowed(auth.uid()));
create policy moderation_guard on public.kb_feedback as restrictive for all to authenticated using (public.account_allowed(auth.uid())) with check (public.account_allowed(auth.uid()));
commit;
