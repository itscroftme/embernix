begin;
-- Private mapping and durable outbox. No customer-facing grants.
create table public.discord_ticket_channels (
 ticket_id uuid primary key references public.support_tickets(id) on delete cascade,
 guild_id text not null check(guild_id ~ '^[0-9]{17,20}$'),
 channel_id text not null unique check(channel_id ~ '^[0-9]{17,20}$'),
 created_at timestamptz not null default now()
);
create table public.discord_ticket_outbox (
 id bigint generated always as identity primary key,
 ticket_id uuid not null references public.support_tickets(id) on delete cascade,
 message_id uuid references public.support_ticket_messages(id) on delete cascade,
 event_type text not null check(event_type in ('message','status')),
 ticket_status text check(ticket_status in ('open','replied','closed')),
 state text not null default 'pending' check(state in ('pending','sending','sent','failed')),
 created_at timestamptz not null default now(),
 check ((event_type='message' and message_id is not null and ticket_status is null) or (event_type='status' and message_id is null and ticket_status is not null))
);
create unique index discord_ticket_message_once on public.discord_ticket_outbox(message_id) where message_id is not null;
create index discord_ticket_pending on public.discord_ticket_outbox(id) where state='pending';
alter table public.discord_ticket_channels enable row level security;
alter table public.discord_ticket_outbox enable row level security;
revoke all on public.discord_ticket_channels,public.discord_ticket_outbox from public,anon,authenticated;
grant select,insert,update,delete on public.discord_ticket_channels,public.discord_ticket_outbox to service_role;
revoke all on sequence public.discord_ticket_outbox_id_seq from public,anon,authenticated;
grant usage,select on sequence public.discord_ticket_outbox_id_seq to service_role;
-- Record Discord-origin replies for deduplication and echo prevention.
create table public.discord_ticket_inbound (
 discord_message_id text primary key check(discord_message_id ~ '^[0-9]{17,20}$'),
 message_id uuid not null unique references public.support_ticket_messages(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table public.discord_ticket_inbound enable row level security;
revoke all on public.discord_ticket_inbound from public,anon,authenticated;
grant select,insert on public.discord_ticket_inbound to service_role;
create function public.queue_discord_ticket_message() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.discord_ticket_outbox(ticket_id,message_id,event_type) values(new.ticket_id,new.id,'message') on conflict do nothing;
 return new;
end $$;
create function public.queue_discord_ticket_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status is distinct from old.status then
 insert into public.discord_ticket_outbox(ticket_id,event_type,ticket_status) values(new.id,'status',new.status);
 end if;
 return new;
end $$;
revoke all on function public.queue_discord_ticket_message(),public.queue_discord_ticket_status() from public,anon,authenticated;
create trigger discord_ticket_message_queue after insert on public.support_ticket_messages for each row execute function public.queue_discord_ticket_message();
create trigger discord_ticket_status_queue after update of status on public.support_tickets for each row execute function public.queue_discord_ticket_status();
commit;
