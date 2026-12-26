begin;
create table public.discord_dm_settings (
 id boolean primary key default true check(id),
 recipient_id text check(recipient_id ~ '^[0-9]{17,20}$'),
 enabled boolean not null default false,
 events text[] not null default array['purchase','registration','review','refund','payment_error']::text[],
 check (not enabled or recipient_id is not null),
 check (events <@ array['purchase','registration','review','refund','payment_error']::text[])
);
alter table public.discord_dm_settings enable row level security;
revoke all on public.discord_dm_settings from anon,authenticated;
grant select,insert,update on public.discord_dm_settings to authenticated;
grant all on public.discord_dm_settings to service_role;
create policy dm_settings_read on public.discord_dm_settings for select to authenticated using(public.is_admin());
create policy dm_settings_insert on public.discord_dm_settings for insert to authenticated with check(public.is_admin());
create policy dm_settings_update on public.discord_dm_settings for update to authenticated using(public.is_admin()) with check(public.is_admin());
insert into public.discord_dm_settings(id) values(true);
commit;
