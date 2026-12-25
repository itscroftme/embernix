create table if not exists public.discord_role_grants (
 guild_id text not null,
 discord_id text not null,
 role_id text not null,
 primary key (guild_id, discord_id, role_id)
);
alter table public.discord_role_grants enable row level security;
revoke all on public.discord_role_grants from anon, authenticated;
grant select, insert, update, delete on public.discord_role_grants to service_role;
