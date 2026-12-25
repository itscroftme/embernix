-- Expose only storefront metadata, never private file paths.
create or replace function public.public_software_addons()
returns table(id uuid,product_id uuid,title text,price_cents integer,description text,description_json jsonb,version text)
language sql stable security definer set search_path='' as $$
 select a.id,a.product_id,a.title,a.price_cents,a.description,a.description_json,a.version
 from public.software_addons a join public.products p on p.id=a.product_id
 where a.published and a.deleted_at is null and p.published;
$$;
revoke all on function public.public_software_addons() from public;
grant execute on function public.public_software_addons() to anon,authenticated;
