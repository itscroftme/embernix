begin;
-- Existing purchase triggers continue to handle base products. Only add-on lines are emitted here.
create or replace function public.discord_addon_order_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare r record; customer text;
begin
 if new.provider_environment is distinct from 'live' or new.status <> 'paid' or old.status='paid' then return new; end if;
 select username into customer from public.profiles where id=new.user_id;
 for r in select i.addon_id,i.title,a.product_id,p.title as parent,p.slug,c.slug as category from public.order_items i join public.software_addons a on a.id=i.addon_id join public.products p on p.id=a.product_id join public.categories c on c.id=p.category_id where i.order_id=new.id and i.revoked_at is null loop
 perform public.enqueue_discord_event('purchase',new.id::text||':addon:'||r.addon_id::text,jsonb_build_object('title',r.title,'description',coalesce(customer,'A customer')||' has purchased your add-on '||r.title||'.','product',r.parent,'url','https://www.embernix.org/products/'||r.category||'/'||r.slug));
 end loop;
 return new;
exception when others then raise warning 'Discord add-on event failed: %',SQLSTATE; return new;
end $$;
revoke all on function public.discord_addon_order_event() from public,anon,authenticated;
drop trigger if exists discord_addon_order_event on public.orders;
create trigger discord_addon_order_event after update of status on public.orders for each row execute function public.discord_addon_order_event();
create or replace function public.discord_item_refund_event() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.revoked_at is not null or new.revoked_at is null then return new; end if;
 if not exists(select 1 from public.orders where id=new.order_id and provider_environment='live' and status='paid') then return new; end if;
 perform public.enqueue_discord_event('refund',new.order_id::text||':item:'||coalesce(new.addon_id,new.product_id)::text,jsonb_build_object('title','Item refund processed','description',new.title||' · access revoked. See the administration dashboard for the actual refund amount.'));
 return new;
exception when others then raise warning 'Discord item refund event failed: %',SQLSTATE; return new;
end $$;
revoke all on function public.discord_item_refund_event() from public,anon,authenticated;
drop trigger if exists discord_item_refund_event on public.order_items;
create trigger discord_item_refund_event after update of revoked_at on public.order_items for each row execute function public.discord_item_refund_event();
-- Store a release reference so the bot can read the committed rich changelog.
create or replace function public.discord_release_reference() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.discord_notification_queue set payload=payload||jsonb_build_object('release_id',new.id) where event='product_update' and dedupe_key=new.id::text and status='pending';
 return new;
exception when others then raise warning 'Discord release reference failed: %',SQLSTATE; return new;
end $$;
revoke all on function public.discord_release_reference() from public,anon,authenticated;
drop trigger if exists zz_discord_release_reference on public.product_releases;
create trigger zz_discord_release_reference after insert on public.product_releases for each row execute function public.discord_release_reference();
commit;
