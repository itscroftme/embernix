-- Run once in a new Supabase project. All writes are guarded by RLS.
begin;
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check (username ~ '^[a-zA-Z0-9_]{3,32}$'),
 avatar_url text, role text not null default 'customer' check(role in ('customer','admin')),
 created_at timestamptz not null default now()
);
create unique index profiles_username_lower on public.profiles(lower(username));
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path='' as $$
declare v text;
begin
 v:=new.raw_user_meta_data->>'username';
 if v is null or v !~ '^[a-zA-Z0-9_]{3,32}$' then v:='user_'||replace(left(new.id::text,12),'-',''); end if;
 begin insert into public.profiles(id,username) values(new.id,v);
 exception when unique_violation then raise exception 'Username unavailable'; end;
 return new;
end $$;
create trigger new_user_profile after insert on auth.users for each row execute function public.handle_new_user();
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.profiles where id=auth.uid() and role='admin')$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;
create table public.categories(
 id uuid primary key default gen_random_uuid(),slug text unique not null check(slug~'^[a-z0-9]+(-[a-z0-9]+)*$'),name text not null,description text not null default '',position integer not null default 0
);
create table public.products(
 id uuid primary key default gen_random_uuid(),category_id uuid not null references public.categories(id),slug text not null check(slug~'^[a-z0-9]+(-[a-z0-9]+)*$'),title text not null,summary text not null default '',description text not null default '',cover_url text,price_cents integer not null default 0 check(price_cents>=0),featured boolean not null default false,published boolean not null default false,license text not null default 'Standard',demo_url text,docs_url text,requirements text not null default '',rating numeric(3,2) not null default 0 check(rating between 0 and 5),review_count integer not null default 0,purchase_count integer not null default 0,paddle_price_id text,whop_product_id text,seo_title text,seo_description text,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(category_id,slug)
);
create table public.product_addons(product_id uuid references public.products(id) on delete cascade,addon_id uuid references public.products(id) on delete cascade,primary key(product_id,addon_id),check(product_id<>addon_id));
create table public.product_releases(id uuid primary key default gen_random_uuid(),product_id uuid not null references public.products(id) on delete cascade,version text not null,notes text not null default '',created_at timestamptz not null default now(),unique(product_id,version));
-- Private paths are separated from public release metadata.
create table public.release_files(release_id uuid primary key references public.product_releases(id) on delete cascade,file_path text not null unique);
create table public.orders(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),provider text not null check(provider in ('paddle','whop','free')),provider_reference text,status text not null default 'pending' check(status in ('pending','paid','refunded','disputed','failed')),currency text not null default 'USD',total_cents integer not null check(total_cents>=0),created_at timestamptz not null default now(),unique(provider,provider_reference));
create table public.order_items(id uuid primary key default gen_random_uuid(),order_id uuid not null references public.orders(id),product_id uuid not null references public.products(id),title text not null,price_cents integer not null check(price_cents>=0),unique(order_id,product_id));
create table public.purchases(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),product_id uuid not null references public.products(id),order_id uuid references public.orders(id),active boolean not null default true,created_at timestamptz not null default now(),unique(user_id,product_id));
create table public.reviews(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),product_id uuid not null references public.products(id),username text not null,rating integer not null check(rating between 1 and 5),body text not null check(length(body) between 1 and 2000),visible boolean not null default true,created_at timestamptz not null default now(),unique(user_id,product_id));
create table public.notifications(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,type text not null check(type in ('purchase','release','announcement','refund','account')),title text not null,message text not null,link text check(link is null or (left(link,1)='/' and left(link,2)<>'//' and position(chr(92) in link)=0)),read_at timestamptz,created_at timestamptz not null default now());
create table public.pages(slug text primary key,title text not null,body text not null default '',published boolean not null default false);
create table public.coupons(id uuid primary key default gen_random_uuid(),code text not null unique,percent_off integer not null check(percent_off between 1 and 100),active boolean not null default true);
create table public.payment_events(provider text not null,event_id text not null,processed_at timestamptz not null default now(),primary key(provider,event_id));
create index notices_user_created on public.notifications(user_id,created_at desc);
create index purchases_user on public.purchases(user_id,active);
create index products_category on public.products(category_id,published);
create index reviews_product on public.reviews(product_id,visible);
create index order_user on public.orders(user_id,created_at desc);
do $$declare t text;begin foreach t in array array['profiles','categories','products','product_addons','product_releases','release_files','orders','order_items','purchases','reviews','notifications','pages','coupons','payment_events'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('grant select on public.%I to authenticated',t);
 end loop;end$$;
grant select on public.categories,public.products,public.product_addons,public.product_releases,public.reviews,public.pages,public.purchases to anon;
create policy profile_read on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
-- Role cannot be changed through the browser, including by ordinary account updates.
revoke update on public.profiles from authenticated,anon;
grant update(username,avatar_url) on public.profiles to authenticated;
create policy profile_update on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy category_read on public.categories for select using(true);
create policy product_read on public.products for select using(published or public.is_admin() or exists(select 1 from public.purchases where user_id=auth.uid() and product_id=products.id and active));
create policy addon_read on public.product_addons for select using(public.is_admin() or (exists(select 1 from public.products p where p.id=product_id and p.published) and exists(select 1 from public.products p where p.id=addon_id and p.published)));
create policy release_read on public.product_releases for select using(public.is_admin() or exists(select 1 from public.products p where p.id=product_id and p.published) or exists(select 1 from public.purchases p where p.product_id=product_releases.product_id and p.user_id=auth.uid() and p.active));
create policy release_file_admin on public.release_files for select to authenticated using(public.is_admin());
create policy orders_read on public.orders for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy order_items_read on public.order_items for select to authenticated using(public.is_admin() or exists(select 1 from public.orders where id=order_id and user_id=auth.uid()));
create policy purchases_read on public.purchases for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy reviews_read on public.reviews for select using((visible and exists(select 1 from public.products p where p.id=product_id and p.published)) or user_id=auth.uid() or public.is_admin());
create policy notifications_read on public.notifications for select to authenticated using(user_id=auth.uid() or public.is_admin());
grant update(read_at),delete on public.notifications to authenticated;
create policy notifications_update on public.notifications for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated using(user_id=auth.uid());
create policy pages_read on public.pages for select using(published or public.is_admin());
create policy coupons_admin_read on public.coupons for select to authenticated using(public.is_admin());
do $$declare t text;begin foreach t in array array['categories','products','product_addons','pages','coupons','reviews'] loop
 execute format('grant insert,update,delete on public.%I to authenticated',t);
 execute format('create policy admin_write on public.%I for all to authenticated using(public.is_admin()) with check(public.is_admin())',t);
 end loop;end$$;
-- Customer reviews are written through an ownership-checked function. No public direct writes.
create function public.submit_review(p_product uuid,p_rating integer,p_body text) returns void language plpgsql security definer set search_path='' as $$
declare v_name text;
begin
 if auth.uid() is null or not exists(select 1 from public.purchases where user_id=auth.uid() and product_id=p_product and active) then raise exception 'Verified purchase required';end if;
 select username into v_name from public.profiles where id=auth.uid();
 insert into public.reviews(user_id,product_id,username,rating,body) values(auth.uid(),p_product,v_name,p_rating,p_body)
 on conflict(user_id,product_id) do update set rating=excluded.rating,body=excluded.body,username=excluded.username;
end$$;
revoke all on function public.submit_review(uuid,integer,text) from public;
grant execute on function public.submit_review(uuid,integer,text) to authenticated;
create function public.recalculate_metrics() returns trigger language plpgsql security definer set search_path='' as $$
declare p uuid;
begin
 p:=coalesce(new.product_id,old.product_id);
 update public.products set rating=coalesce((select round(avg(rating),2) from public.reviews where product_id=p and visible),0),review_count=(select count(*) from public.reviews where product_id=p and visible),purchase_count=(select count(*) from public.purchases where product_id=p and active) where id=p;
 return null;
end$$;
create trigger reviews_metrics after insert or update or delete on public.reviews for each row execute function public.recalculate_metrics();
create trigger purchases_metrics after insert or update or delete on public.purchases for each row execute function public.recalculate_metrics();
create function public.send_notification(p_title text,p_message text,p_link text,p_audience text,p_target text default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Admin required';end if;
 if p_audience not in ('all','owners','user') or length(p_title) not between 1 and 150 or length(p_message) not between 1 and 2000 then raise exception 'Invalid notification';end if;
 insert into public.notifications(user_id,type,title,message,link)
 select id,'announcement',p_title,p_message,p_link from public.profiles p where p_audience='all' or (p_audience='user' and p.id::text=p_target) or (p_audience='owners' and exists(select 1 from public.purchases x where x.user_id=p.id and x.product_id::text=p_target and x.active));
end$$;
revoke all on function public.send_notification(text,text,text,text,text) from public;
grant execute on function public.send_notification(text,text,text,text,text) to authenticated;
create function public.publish_release(p_product uuid,p_version text,p_notes text,p_file text) returns void language plpgsql security definer set search_path='' as $$
declare r uuid; p_title text;
begin
 if not public.is_admin() then raise exception 'Admin required';end if;
 if not exists(select 1 from storage.objects where bucket_id='product-downloads' and name=p_file) then raise exception 'Upload file first';end if;
 insert into public.product_releases(product_id,version,notes) values(p_product,p_version,p_notes) returning id into r;
 insert into public.release_files(release_id,file_path) values(r,p_file);
 update public.products set updated_at=now() where id=p_product returning title into p_title;
 insert into public.notifications(user_id,type,title,message,link) select user_id,'release',p_title||' v'||p_version||' is available','A new release is ready to download.','/account/purchases' from public.purchases where product_id=p_product and active;
end$$;
revoke all on function public.publish_release(uuid,text,text,text) from public;
grant execute on function public.publish_release(uuid,text,text,text) to authenticated;
create function public.download_path(p_release uuid) returns text language sql stable security definer set search_path='' as $$
 select f.file_path from public.release_files f join public.product_releases r on r.id=f.release_id where r.id=p_release and exists(select 1 from public.purchases p where p.product_id=r.product_id and p.user_id=auth.uid() and p.active)
$$;
revoke all on function public.download_path(uuid) from public;
grant execute on function public.download_path(uuid) to authenticated;
create function public.can_download(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.release_files f join public.product_releases r on r.id=f.release_id join public.purchases p on p.product_id=r.product_id where f.file_path=p_path and p.user_id=auth.uid() and p.active)
$$;
revoke all on function public.can_download(text) from public;
grant execute on function public.can_download(text) to authenticated;
insert into storage.buckets(id,name,public) values('branding','branding',true),('product-covers','product-covers',true),('product-images','product-images',true),('avatars','avatars',true),('product-downloads','product-downloads',false) on conflict(id) do nothing;
create policy public_assets_read on storage.objects for select using(bucket_id in ('branding','product-covers','product-images','avatars'));
create policy admin_assets_write on storage.objects for all to authenticated using(bucket_id in ('branding','product-covers','product-images','product-downloads') and public.is_admin()) with check(bucket_id in ('branding','product-covers','product-images','product-downloads') and public.is_admin());
create policy purchased_files_read on storage.objects for select to authenticated using(bucket_id='product-downloads' and public.can_download(name));
-- Welcome notification only after confirmed email.
create function public.welcome_confirmed_user() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.email_confirmed_at is null and new.email_confirmed_at is not null then insert into public.notifications(user_id,type,title,message,link) values(new.id,'account','Welcome to Embernix','Your account is ready to use.','/account');end if;
 return new;
end$$;
create trigger account_confirmed after update of email_confirmed_at on auth.users for each row execute function public.welcome_confirmed_user();
alter publication supabase_realtime add table public.notifications;
insert into public.categories(slug,name,description,position) values
('pterodactyl','Pterodactyl themes','Customize your game server panel with polished themes.',1),
('paymenter','Paymenter themes','Give your hosting business a distinctive storefront.',2),
('tebex','Tebex themes','Custom storefront themes for your gaming community.',3),
('websites','Standalone websites','Complete website templates for businesses and communities.',4),
('addons','Add-ons','Extend your existing products with additional features.',5);
insert into public.pages(slug,title) values('about','About us'),('support','Support'),('terms','Terms of service'),('privacy','Privacy policy'),('refunds','Refund policy');
commit;
