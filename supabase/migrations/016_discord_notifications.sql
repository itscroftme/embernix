create table public.discord_notification_channels (
 guild_id text not null check (guild_id ~ '^[0-9]{17,20}$'),
 event text not null check (event in ('purchase','registration','review','product_publication','product_update','blog_publication','refund','payment_error','support_ticket','support_reply')),
 channel_id text check (channel_id ~ '^[0-9]{17,20}$'),
 primary key (guild_id,event)
);
alter table public.discord_notification_channels enable row level security;
revoke all on public.discord_notification_channels from anon, authenticated;
grant select,insert,update on public.discord_notification_channels to authenticated;
create policy discord_notification_admin_read on public.discord_notification_channels for select to authenticated using (public.is_admin());
create policy discord_notification_admin_insert on public.discord_notification_channels for insert to authenticated with check (public.is_admin());
create policy discord_notification_admin_update on public.discord_notification_channels for update to authenticated using (public.is_admin()) with check (public.is_admin());
create table public.discord_notification_queue (
 id uuid primary key default gen_random_uuid(),
 guild_id text not null,
 event text not null,
 dedupe_key text not null,
 payload jsonb not null,
 status text not null default 'pending' check (status in ('pending','processing','sent','failed','skipped')),
 attempts integer not null default 0,
 available_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 locked_at timestamptz,
 sent_at timestamptz,
 last_error text,
 unique(guild_id,event,dedupe_key)
);
create index discord_notification_pending on public.discord_notification_queue(status,available_at);
alter table public.discord_notification_queue enable row level security;
revoke all on public.discord_notification_queue from anon, authenticated;
grant all on public.discord_notification_queue to service_role;
grant all on public.discord_notification_channels to service_role;
