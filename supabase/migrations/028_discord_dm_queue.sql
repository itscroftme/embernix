begin;
create table public.discord_dm_queue (
 id uuid primary key default gen_random_uuid(), recipient_id text not null check(recipient_id ~ '^[0-9]{17,20}$'),
 event text not null check(event in ('purchase','registration','review','refund','payment_error')),
 dedupe_key text not null, payload jsonb not null,
 status text not null default 'pending' check(status in ('pending','processing','sent','failed','skipped')),
 attempts integer not null default 0, available_at timestamptz not null default now(), created_at timestamptz not null default now(),
 locked_at timestamptz, sent_at timestamptz, last_error text, unique(event,dedupe_key)
);
create index discord_dm_pending on public.discord_dm_queue(status,available_at);
alter table public.discord_dm_queue enable row level security;
revoke all on public.discord_dm_queue from public,anon,authenticated;
grant all on public.discord_dm_queue to service_role;
-- Preserve the deployed channel function (including any prior patches).
alter function public.enqueue_discord_event(text,text,jsonb) rename to enqueue_discord_channel_event;
create function public.enqueue_discord_event(p_event text,p_key text,p_payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 begin
 insert into public.discord_dm_queue(recipient_id,event,dedupe_key,payload)
 select recipient_id,p_event,p_key,p_payload from public.discord_dm_settings
 where id=true and enabled and recipient_id is not null and p_event=any(events)
 and p_event in ('purchase','registration','review','refund','payment_error')
 on conflict(event,dedupe_key) do nothing;
 exception when others then raise warning 'Discord DM enqueue failed: %',SQLSTATE; end;
 begin
 perform public.enqueue_discord_channel_event(p_event,p_key,p_payload);
 exception when others then raise warning 'Discord channel enqueue failed: %',SQLSTATE; end;
end $$;
revoke all on function public.enqueue_discord_event(text,text,jsonb) from public,anon,authenticated;
commit;
