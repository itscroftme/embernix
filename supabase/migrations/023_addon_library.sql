begin;
-- Paid order items are the entitlement ledger. Refunded/disputed orders
-- no longer qualify; a separate active base purchase is always required.
create or replace function public.my_software_addons(p_product uuid)
returns table(id uuid,title text,version text)
language sql stable security definer set search_path='' as $$
 select a.id,a.title,a.version from public.software_addons a
 where a.product_id=p_product and public.account_allowed(auth.uid())
 and exists(select 1 from public.purchases p where p.user_id=auth.uid() and p.product_id=a.product_id and p.active)
 and exists(select 1 from public.order_items i join public.orders o on o.id=i.order_id where i.addon_id=a.id and o.user_id=auth.uid() and o.status='paid')
 order by a.title,a.id;
$$;
create or replace function public.addon_download_path(p_addon uuid)
returns text language sql stable security definer set search_path='' as $$
 select a.file_path from public.software_addons a where a.id=p_addon
 and exists(select 1 from public.my_software_addons(a.product_id) x where x.id=a.id);
$$;
revoke all on function public.my_software_addons(uuid),public.addon_download_path(uuid) from public,anon;
grant execute on function public.my_software_addons(uuid),public.addon_download_path(uuid) to authenticated;
commit;
