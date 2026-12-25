-- Independent add-ons; deliberately not connected to checkout until next migration.
create table if not exists public.software_addons (
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.products(id) on delete restrict,
 title text not null check (char_length(title) between 1 and 160),
 version text not null check (char_length(version) between 1 and 64),
 price_cents integer not null check (price_cents between 0 and 10000000),
 description text not null default '', description_json jsonb,
 file_path text not null check (file_path <> ''),
 published boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
 check (deleted_at is null or not published)
);
create index if not exists software_addons_parent_idx on public.software_addons(product_id) where deleted_at is null;
alter table public.software_addons enable row level security;
revoke all on public.software_addons from anon, authenticated;
grant select,insert,update on public.software_addons to authenticated;
drop policy if exists software_addons_admin on public.software_addons;
create policy software_addons_admin on public.software_addons for all to authenticated using (public.is_admin()) with check (public.is_admin());
