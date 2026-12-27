-- DT01: preserve existing website tickets; add Discord-origin identity and guest general inquiries.
begin;
alter table public.support_tickets alter column user_id drop not null;
alter table public.support_tickets
 add column source text not null default 'website' check(source in ('website','discord')),
 add column discord_creator_id text check(discord_creator_id ~ '^[0-9]{17,20}$'),
 add column discord_creator_name text check(char_length(discord_creator_name) between 1 and 80),
 add column discord_request_id text unique check(discord_request_id ~ '^[0-9]{17,20}$'),
 add column discord_customer_enabled boolean not null default false;
-- Only newly created tickets may grant customer access to a newly created Discord channel.
alter table public.support_tickets alter column discord_customer_enabled set default true;
alter table public.support_tickets add constraint support_ticket_source_identity check (
 (source='website' and user_id is not null and discord_creator_id is null and discord_creator_name is null and discord_request_id is null)
 or (source='discord' and discord_creator_id is not null and discord_creator_name is not null and discord_request_id is not null and (user_id is not null or category='general'))
);
create index support_tickets_discord_creator on public.support_tickets(discord_creator_id,created_at desc) where source='discord';
alter table public.discord_ticket_channels add column participant_id text check(participant_id ~ '^[0-9]{17,20}$');
-- Retry only provisioning failures known to precede Discord message delivery.
-- Unknown post-send outcomes remain failed for manual review (no blind replay).
alter table public.discord_ticket_outbox
 add column attempts integer not null default 0 check(attempts>=0),
 add column next_attempt_at timestamptz not null default now(),
 add column started_at timestamptz;
create index discord_ticket_due on public.discord_ticket_outbox(next_attempt_at,id) where state='pending';
-- Record status interactions separately from message inbound IDs.
create table public.discord_ticket_status_inbound (
 discord_interaction_id text primary key check(discord_interaction_id ~ '^[0-9]{17,20}$'),
 ticket_id uuid not null references public.support_tickets(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table public.discord_ticket_status_inbound enable row level security;
revoke all on public.discord_ticket_status_inbound from public,anon,authenticated;
grant select,insert on public.discord_ticket_status_inbound to service_role;
-- Persistent published panel reference (service role only).
create table public.discord_ticket_panel (
 guild_id text primary key check(guild_id ~ '^[0-9]{17,20}$'),
 channel_id text not null check(channel_id ~ '^[0-9]{17,20}$'),
 message_id text not null check(message_id ~ '^[0-9]{17,20}$')
);
alter table public.discord_ticket_panel enable row level security;
revoke all on public.discord_ticket_panel from public,anon,authenticated;
grant select,insert,update,delete on public.discord_ticket_panel to service_role;

-- Identity resolution never trusts a caller-supplied website UUID or role.
create function public.discord_ticket_identity(p_guild text,p_discord text)
returns table(user_id uuid, eligible boolean, is_staff boolean)
language sql stable security definer set search_path='' as $$
 select a.user_id,
 case when a.user_id is null then true else au.email_confirmed_at is not null and public.account_allowed(a.user_id) end,
 coalesce(p.role='admin' and au.email_confirmed_at is not null and public.account_allowed(a.user_id),false)
 from public.discord_integration i
 left join public.discord_accounts a on a.discord_id=p_discord
 left join auth.users au on au.id=a.user_id
 left join public.profiles p on p.id=a.user_id
 where i.id=true and i.guild_id=p_guild and p_discord ~ '^[0-9]{17,20}$';
$$;

create function public.create_discord_support_ticket(p_guild text,p_discord text,p_name text,p_request text,p_subject text,p_category text,p_body text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor record; existing public.support_tickets%rowtype; v_id uuid; v_number integer;
begin
 if p_request is null or p_request !~ '^[0-9]{17,20}$' then raise exception 'Invalid request'; end if;
 select * into actor from public.discord_ticket_identity(p_guild,p_discord);
 if not found or not actor.eligible then raise exception 'Account restricted'; end if;
 if p_category is null or p_category not in ('general','technical','billing','downloads') or
 p_subject is null or char_length(btrim(p_subject)) not between 3 and 120 or p_subject ~ '[[:cntrl:]]' or
 p_body is null or char_length(btrim(p_body)) not between 1 and 5000 or p_body !~ '[^[:space:]]' or
 p_name is null or char_length(btrim(p_name)) not between 1 and 80 or p_name ~ '[[:cntrl:]]' then raise exception 'Invalid ticket details'; end if;
 if actor.user_id is null and p_category<>'general' then raise exception 'Linked account required'; end if;
 perform pg_advisory_xact_lock(hashtextextended('discord-support:'||p_discord,0));
 if actor.user_id is not null then perform 1 from public.profiles where id=actor.user_id for update; end if;
 select * into existing from public.support_tickets where discord_request_id=p_request;
 if found then
  if existing.discord_creator_id<>p_discord or existing.user_id is distinct from actor.user_id then raise exception 'Invalid request'; end if;
  return existing.id;
 end if;
 if (select count(*) from public.support_tickets where (discord_creator_id=p_discord or user_id=actor.user_id) and created_at>now()-interval '1 hour')>=10 then raise exception 'Ticket creation limit reached'; end if;
 if actor.user_id is null and (select count(*) from public.support_tickets where discord_creator_id=p_discord and user_id is null and status<>'closed')>=3 then raise exception 'Guest ticket limit reached'; end if;
 insert into public.support_tickets(user_id,subject,category,source,discord_creator_id,discord_creator_name,discord_request_id)
 values(actor.user_id,btrim(p_subject),p_category,'discord',p_discord,btrim(p_name),p_request)
 returning id,ticket_number into v_id,v_number;
 insert into public.support_ticket_messages(ticket_id,author_id,author_role,body) values(v_id,actor.user_id,'customer',case when left(btrim(p_body),9)='EMBRICH1:' then chr(8203)||left(btrim(p_body),4999) else btrim(p_body) end);
 insert into public.notifications(user_id,type,title,message,link)
 select id,'ticket','New support ticket','Ticket #'||v_number||': '||btrim(p_subject),'/admin/tickets/'||v_id
 from public.profiles where role='admin' and id is distinct from actor.user_id;
 return v_id;
end $$;

-- Determine who may participate. A linked ticket can never be inherited by
-- a different Discord account after its channel mapping has been created.
create function public.discord_ticket_participant(p_ticket uuid,p_guild text)
returns text language sql stable security definer set search_path='' as $$
 select case
 when not t.discord_customer_enabled then null
 when t.user_id is null and t.source='discord' and exists(select 1 from public.discord_ticket_identity(p_guild,t.discord_creator_id) d where d.eligible) then t.discord_creator_id
 when a.discord_id is not null and au.email_confirmed_at is not null and public.account_allowed(t.user_id)
   and (t.source='website' or t.discord_creator_id=a.discord_id) then a.discord_id
 else null end
 from public.support_tickets t
 join public.discord_integration i on i.id=true and i.guild_id=p_guild
 left join public.discord_accounts a on a.user_id=t.user_id
 left join auth.users au on au.id=t.user_id
 where t.id=p_ticket;
$$;

-- The existing staff-only RPC remains available for legacy clients. New bot
-- uses this RPC for both staff and customer, with mapping + identity checks.
create function public.discord_ticket_respond(p_guild text,p_channel text,p_discord text,p_message text,p_body text,p_status text default null,p_staff boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype; actor record; participant text; v_msg uuid; v_staff boolean:=coalesce(p_staff,false);
begin
 if p_message is null or p_message !~ '^[0-9]{17,20}$' then raise exception 'Invalid request'; end if;
 select * into actor from public.discord_ticket_identity(p_guild,p_discord);
 if not found or not actor.eligible then raise exception 'Unauthorized'; end if;
 select s.* into t from public.support_tickets s join public.discord_ticket_channels c on c.ticket_id=s.id
 where c.guild_id=p_guild and c.channel_id=p_channel for update of s;
 if not found then raise exception 'Ticket unavailable'; end if;
 select participant_id into participant from public.discord_ticket_channels where ticket_id=t.id;
 if v_staff then
  if not actor.is_staff then raise exception 'Unauthorized'; end if;
 else
  if participant is distinct from p_discord or public.discord_ticket_participant(t.id,p_guild) is distinct from p_discord then raise exception 'Unauthorized'; end if;
  if t.user_id is not null and actor.user_id is distinct from t.user_id then raise exception 'Unauthorized'; end if;
 end if;
 if p_status is not null then
  if p_status not in ('open','closed') then raise exception 'Invalid status'; end if;
  insert into public.discord_ticket_status_inbound(discord_interaction_id,ticket_id) values(p_message,t.id) on conflict do nothing;
  if not found then return; end if;
  if t.status=p_status or (p_status='open' and t.status<>'closed') then return; end if;
  update public.support_tickets set status=p_status,updated_at=now() where id=t.id;
  if v_staff and t.user_id is not null then
   insert into public.notifications(user_id,type,title,message,link) values(t.user_id,'ticket','Support ticket status changed','Ticket #'||t.ticket_number||': '||p_status,'/account/tickets/'||t.id);
  elsif not v_staff then
   insert into public.notifications(user_id,type,title,message,link) select id,'ticket','Customer changed ticket status','Ticket #'||t.ticket_number||': '||p_status,'/admin/tickets/'||t.id from public.profiles where role='admin' and id is distinct from actor.user_id;
  end if;
  return;
 end if;
 if exists(select 1 from public.discord_ticket_inbound where discord_message_id=p_message) then return; end if;
 if t.status='closed' or p_body is null or char_length(btrim(p_body)) not between 1 and 5000 or p_body !~ '[^[:space:]]' then raise exception 'Invalid reply'; end if;
 if (select count(*) from public.support_ticket_messages where ticket_id=t.id and author_role=case when v_staff then 'admin' else 'customer' end and created_at>now()-interval '1 minute')>=20 then raise exception 'Reply limit reached'; end if;
 -- A later link does not silently attach a historical guest ticket to an account.
 insert into public.support_ticket_messages(ticket_id,author_id,author_role,body)
 values(t.id,case when v_staff then actor.user_id else t.user_id end,case when v_staff then 'admin' else 'customer' end,case when left(btrim(p_body),9)='EMBRICH1:' then chr(8203)||left(btrim(p_body),4999) else btrim(p_body) end) returning id into v_msg;
 insert into public.discord_ticket_inbound(discord_message_id,message_id) values(p_message,v_msg);
 update public.discord_ticket_outbox set state='sent' where message_id=v_msg;
 update public.support_tickets set status=case when v_staff then 'replied' else 'open' end,updated_at=now() where id=t.id;
 if v_staff and t.user_id is not null then
  insert into public.notifications(user_id,type,title,message,link) values(t.user_id,'ticket','Support ticket replied','A reply is available on ticket #'||t.ticket_number||'.','/account/tickets/'||t.id);
 elsif not v_staff then
  insert into public.notifications(user_id,type,title,message,link) select id,'ticket','New ticket reply','A customer replied to ticket #'||t.ticket_number||'.','/admin/tickets/'||t.id from public.profiles where role='admin' and id is distinct from actor.user_id;
 end if;
end $$;
revoke all on function public.discord_ticket_identity(text,text),public.create_discord_support_ticket(text,text,text,text,text,text,text),public.discord_ticket_participant(uuid,text),public.discord_ticket_respond(text,text,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.discord_ticket_identity(text,text),public.create_discord_support_ticket(text,text,text,text,text,text,text),public.discord_ticket_participant(uuid,text),public.discord_ticket_respond(text,text,text,text,text,text,boolean) to service_role;
-- Keep original website authorization and behavior; only skip customer
-- notifications when no website identity exists.
create or replace function public.reply_support_ticket(p_ticket uuid,p_body text,p_staff boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_ticket public.support_tickets%rowtype; v_staff boolean:=coalesce(p_staff,false);
begin
 if not public.account_allowed(auth.uid()) then raise exception 'Account restricted'; end if;
  if v_user is null or not exists(select 1 from auth.users where id=v_user and email_confirmed_at is not null) then
    raise exception 'Verified email required';
  end if;
  if v_staff and not public.is_admin() then raise exception 'Ticket unavailable'; end if;
  select * into v_ticket from public.support_tickets where id=p_ticket and (v_staff or user_id=v_user) for update;
  if not found then raise exception 'Ticket unavailable'; end if;
  if v_ticket.status='closed' then raise exception 'Ticket is closed'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 5000 or p_body !~ '[^[:space:]]' then raise exception 'Invalid message'; end if;
  if (select count(*) from public.support_ticket_messages where ticket_id=p_ticket and author_id=v_user and created_at>now()-interval '1 minute')>=20 then
    raise exception 'Reply limit reached';
  end if;
  insert into public.support_ticket_messages(ticket_id,author_id,author_role,body)
    values(p_ticket,v_user,case when v_staff then 'admin' else 'customer' end,btrim(p_body));
  update public.support_tickets set status=case when v_staff then 'replied' else 'open' end,updated_at=now() where id=p_ticket;
  if v_staff and v_ticket.user_id is not null then
    insert into public.notifications(user_id,type,title,message,link)
      values(v_ticket.user_id,'ticket','Support ticket replied','A reply is available on ticket #'||v_ticket.ticket_number||'.','/account/tickets/'||p_ticket);
  elsif not v_staff then
    insert into public.notifications(user_id,type,title,message,link)
      select id,'ticket','New ticket reply','A customer replied to ticket #'||v_ticket.ticket_number||'.','/admin/tickets/'||p_ticket
      from public.profiles where role='admin' and id<>v_user;
  end if;
end $$;
create or replace function public.set_support_ticket_status(p_ticket uuid,p_status text,p_staff boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_ticket public.support_tickets%rowtype; v_staff boolean:=coalesce(p_staff,false);
begin
 if not public.account_allowed(auth.uid()) then raise exception 'Account restricted'; end if;
  if v_user is null or not exists(select 1 from auth.users where id=v_user and email_confirmed_at is not null) then
    raise exception 'Verified email required';
  end if;
  if v_staff and not public.is_admin() then raise exception 'Ticket unavailable'; end if;
  select * into v_ticket from public.support_tickets where id=p_ticket and (v_staff or user_id=v_user) for update;
  if not found then raise exception 'Ticket unavailable'; end if;
  if p_status is null or p_status not in ('open','closed') then raise exception 'Invalid ticket status'; end if;
  if p_status=v_ticket.status then return; end if;
  if p_status='open' and v_ticket.status<>'closed' then raise exception 'Invalid ticket status'; end if;
  update public.support_tickets set status=p_status,updated_at=now() where id=p_ticket;
  if v_staff and v_ticket.user_id is not null then
    insert into public.notifications(user_id,type,title,message,link)
      values(v_ticket.user_id,'ticket',case when p_status='closed' then 'Support ticket closed' else 'Support ticket reopened' end,
        'Ticket #'||v_ticket.ticket_number||' has been '||case when p_status='closed' then 'closed.' else 'reopened.' end,'/account/tickets/'||p_ticket);
  elsif not v_staff then
    insert into public.notifications(user_id,type,title,message,link)
      select id,'ticket',case when p_status='closed' then 'Customer closed ticket' else 'Customer reopened ticket' end,
        'Ticket #'||v_ticket.ticket_number||' has been '||case when p_status='closed' then 'closed.' else 'reopened.' end,'/admin/tickets/'||p_ticket
      from public.profiles where role='admin' and id<>v_user;
  end if;
end $$;
commit;
