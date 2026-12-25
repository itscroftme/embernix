create table public.discord_integration (
 id boolean primary key default true check (id),
 guild_id text not null check (guild_id ~ '^[0-9]{17,20}$'),
 updated_at timestamptz not null default now()
);
alter table public.discord_integration enable row level security;
revoke all on public.discord_integration from anon, authenticated;
grant select, insert, update on public.discord_integration to authenticated;
create policy discord_admin_read on public.discord_integration for select to authenticated using (public.is_admin());
create policy discord_admin_insert on public.discord_integration for insert to authenticated with check (public.is_admin());
create policy discord_admin_update on public.discord_integration for update to authenticated using (public.is_admin()) with check (public.is_admin());
