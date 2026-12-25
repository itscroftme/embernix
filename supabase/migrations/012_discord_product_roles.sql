create table if not exists public.discord_product_roles (
 product_id uuid primary key references public.products(id) on delete cascade,
 guild_id text not null check (guild_id ~ '^[0-9]{17,20}$'),
 role_id text not null check (role_id ~ '^[0-9]{17,20}$')
);
alter table public.discord_product_roles enable row level security;
revoke all on public.discord_product_roles from anon, authenticated;
grant select, insert, update, delete on public.discord_product_roles to authenticated;
grant select, insert, update, delete on public.discord_product_roles to service_role;
create policy discord_product_roles_admin on public.discord_product_roles for all to authenticated using (public.is_admin()) with check (public.is_admin() and exists (select 1 from public.discord_integration d where d.id and d.guild_id=discord_product_roles.guild_id and discord_product_roles.role_id is distinct from d.client_role_id and discord_product_roles.role_id is distinct from d.platform_role_id));
