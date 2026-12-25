begin;
create table public.discord_accounts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 discord_id text not null unique check(discord_id ~ '^[0-9]{17,20}$'),
 username text not null,
 avatar text,
 linked_at timestamptz not null default now()
);
create table public.discord_oauth_states (
 state_hash text primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 expires_at timestamptz not null
);
alter table public.discord_accounts enable row level security;
alter table public.discord_oauth_states enable row level security;
revoke all on public.discord_accounts, public.discord_oauth_states from anon, authenticated;
grant select, insert, update, delete on public.discord_accounts, public.discord_oauth_states to service_role;
commit;
