-- DT05: source ownership, independent conversations, non-destructive cutover.
-- Requires 036_discord_ticket_conversation.sql. Stop all old bot instances first.
begin;
alter table public.support_tickets add column discord_history_visible boolean not null default false;
update public.support_tickets set discord_history_visible=true where source='discord';
alter table public.discord_ticket_channels add column mirror_detached_at timestamptz;

-- Old Discord conversations remain readable as historical snapshots. New
-- Discord tickets and their opening form are service-only records.
drop policy support_tickets_read on public.support_tickets;
create policy support_tickets_read on public.support_tickets for select to authenticated
 using((source='website' or discord_history_visible) and (user_id=auth.uid() or public.is_admin()));
-- Message and attachment RLS already derives visibility from support_tickets.

-- A skipped delivery is not a delivered message. Preserve old outbox rows.
alter table public.discord_ticket_outbox drop constraint discord_ticket_outbox_state_check;
alter table public.discord_ticket_outbox add constraint discord_ticket_outbox_state_check
 check(state in ('pending','sending','sent','failed','skipped'));
update public.discord_ticket_outbox set state='skipped' where state in ('pending','sending','failed');

-- Disconnect the old relay triggers. Only the Discord opening form creates
-- a provision/control event; website ticket messages never enter this queue.
drop trigger discord_ticket_control_refresh on public.discord_ticket_inbound;
drop function public.queue_discord_ticket_control_refresh();
create or replace function public.queue_discord_ticket_message() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.support_tickets t where t.id=new.ticket_id and t.source='discord')
 and not exists(select 1 from public.support_ticket_messages m where m.ticket_id=new.ticket_id and m.message_number<new.message_number) then
  insert into public.discord_ticket_outbox(ticket_id,message_id,event_type) values(new.ticket_id,new.id,'message') on conflict do nothing;
 end if;
 return new;
end $$;
create or replace function public.queue_discord_ticket_status() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.source='discord' and (new.status='closed') is distinct from (old.status='closed') then
  insert into public.discord_ticket_outbox(ticket_id,event_type,ticket_status,status_transition)
  values(new.id,'status',new.status,true);
 end if;
 return new;
end $$;
-- Upgrade existing active Discord controls once; never replay old messages.
insert into public.discord_ticket_outbox(ticket_id,event_type,ticket_status)
select t.id,'status',t.status from public.support_tickets t
left join public.discord_ticket_channels c on c.ticket_id=t.id
where t.source='discord' and (c.archived_at is null and c.channel_id is not null or t.status<>'closed');

-- No global Discord support notifications or ticket excerpts; commerce,
-- content and account event triggers remain unchanged.
drop trigger if exists discord_event on public.support_tickets;
drop trigger if exists discord_event on public.support_ticket_messages;
update public.discord_notification_channels set channel_id=null,detail_role_id=null where event in ('support_ticket','support_reply');
update public.discord_notification_queue set status='skipped',locked_at=null,last_error=null
 where event in ('support_ticket','support_reply') and status in ('pending','processing','failed');

-- The website retains its own normal notifications and screenshots,
-- independent of Discord settings. Disable auto-delete at cutover because
-- new Discord conversation messages are no longer stored on the website.
update public.discord_ticket_settings set website_sync=false,notify_customer=false,notify_staff=false,auto_archive=false;
create or replace function public.ticket_setting_enabled(p_setting text) returns boolean
language sql stable security definer set search_path='' as $$
 select p_setting in ('attachments','notify_customer','notify_staff');
$$;

create or replace function public.ticket_claim_internal(p_ticket uuid,p_actor uuid,p_claim boolean,p_override boolean) returns void
language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype; uname text;
begin
 select * into t from public.support_tickets where id=p_ticket for update;
 if not found or t.status='closed' then raise exception 'Ticket unavailable'; end if;
 if not public.account_allowed(p_actor) then raise exception 'Unauthorized'; end if;
 select username into uname from public.profiles where id=p_actor;
 if p_claim then
  if t.assigned_to=p_actor then return; end if;
  if t.assigned_to is not null then raise exception 'Ticket already claimed'; end if;
  update public.support_tickets set assigned_to=p_actor,assigned_name=left(uname,80),updated_at=now() where id=p_ticket;
 else
  if t.assigned_to is null then return; end if;
  if t.assigned_to<>p_actor and not p_override then raise exception 'Only the assignee can unclaim'; end if;
  update public.support_tickets set assigned_to=null,assigned_name=null,updated_at=now() where id=p_ticket;
 end if;
 -- Existing outbox status kind intentionally reused, even when status stays unchanged.
 if t.source='discord' then
  insert into public.discord_ticket_outbox(ticket_id,event_type,ticket_status) values(p_ticket,'status',t.status);
 end if;
end $$;
create or replace function public.claim_support_ticket(p_ticket uuid,p_claim boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() or not public.account_allowed(auth.uid()) or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then raise exception 'Unauthorized'; end if;
 if not exists(select 1 from public.support_tickets where id=p_ticket and source='website') then raise exception 'Ticket unavailable'; end if;
 perform public.ticket_claim_internal(p_ticket,auth.uid(),p_claim,true);
end $$;
create or replace function public.discord_claim_support_ticket(p_guild text,p_channel text,p_discord text,p_roles text[],p_request text,p_claim boolean) returns void
language plpgsql security definer set search_path='' as $$
declare t uuid; actor record;
begin
 if not public.discord_ticket_staff(p_guild,p_discord,p_roles) then raise exception 'Unauthorized'; end if;
 select * into actor from public.discord_ticket_identity(p_guild,p_discord);
 select c.ticket_id into t from public.discord_ticket_channels c join public.support_tickets s on s.id=c.ticket_id
 where c.guild_id=p_guild and c.channel_id=p_channel and c.archived_at is null and c.mirror_detached_at is null and s.source='discord';
 if t is null then raise exception 'Ticket unavailable'; end if;
 insert into public.discord_ticket_status_inbound(discord_interaction_id,ticket_id) values(p_request,t) on conflict do nothing;
 if not found then return; end if;
 perform public.ticket_claim_internal(t,actor.user_id,p_claim,actor.is_staff);
end $$;
create or replace function public.create_discord_support_ticket(p_guild text,p_discord text,p_name text,p_request text,p_subject text,p_category text,p_body text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor record; existing public.support_tickets%rowtype; v_id uuid; v_number integer; cfg public.discord_ticket_settings%rowtype; max_open integer;
begin
 if p_request is null or p_request !~ '^[0-9]{17,20}$' then raise exception 'Invalid request'; end if;
 select * into actor from public.discord_ticket_identity(p_guild,p_discord);
 if not found or not actor.eligible then raise exception 'Account restricted'; end if;
 if p_category is null or p_category not in ('general','technical','billing','downloads') or
 p_subject is null or char_length(btrim(p_subject)) not between 3 and 120 or p_subject ~ '[[:cntrl:]]' or
 p_body is null or char_length(btrim(p_body)) not between 1 and 5000 or p_body !~ '[^[:space:]]' or
 p_name is null or char_length(btrim(p_name)) not between 1 and 80 or p_name ~ '[[:cntrl:]]' then raise exception 'Invalid ticket details'; end if;
 select * into cfg from public.discord_ticket_settings where guild_id=p_guild;
 if found then
  if not cfg.enabled then raise exception 'Discord tickets disabled'; end if;
  if not cfg.allow_guests and actor.user_id is null then raise exception 'Linked account required'; end if;
  if not exists(select 1 from jsonb_array_elements(cfg.categories) c where c->>'value'=p_category and (c->>'enabled')::boolean) then raise exception 'Category unavailable'; end if;
 end if;
 max_open:=coalesce(cfg.max_open,3);
 perform pg_advisory_xact_lock(hashtextextended('discord-support:'||p_discord,0));
 if actor.user_id is not null then perform 1 from public.profiles where id=actor.user_id for update; end if;
 select * into existing from public.support_tickets where discord_request_id=p_request;
 if found then
  if existing.discord_creator_id<>p_discord or existing.user_id is distinct from actor.user_id then raise exception 'Invalid request'; end if;
  return existing.id;
 end if;
 if (select count(*) from public.support_tickets where (discord_creator_id=p_discord or user_id=actor.user_id) and source='discord' and created_at>now()-interval '1 hour')>=10 then raise exception 'Ticket creation limit reached'; end if;
 if (select count(*) from public.support_tickets where (discord_creator_id=p_discord or user_id=actor.user_id) and source='discord' and status<>'closed')>=max_open then raise exception 'Ticket creation limit reached'; end if;
 insert into public.support_tickets(user_id,subject,category,source,discord_creator_id,discord_creator_name,discord_request_id)
 values(actor.user_id,btrim(p_subject),p_category,'discord',p_discord,btrim(p_name),p_request)
 returning id,ticket_number into v_id,v_number;
 insert into public.support_ticket_messages(ticket_id,author_id,author_role,body) values(v_id,actor.user_id,'customer',case when left(btrim(p_body),9)='EMBRICH1:' then chr(8203)||left(btrim(p_body),4999) else btrim(p_body) end);
 return v_id;
end $$;
create or replace function public.discord_ticket_respond_v2(p_guild text,p_channel text,p_discord text,p_message text,p_body text,p_status text default null,p_staff boolean default false,p_roles text[] default '{}')
returns void language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype; actor record; participant text; v_msg uuid; v_staff boolean:=coalesce(p_staff,false);
begin
 if p_message is null or p_message !~ '^[0-9]{17,20}$' then raise exception 'Invalid request'; end if;
 select * into actor from public.discord_ticket_identity(p_guild,p_discord);
 if not found or not actor.eligible then raise exception 'Unauthorized'; end if;
 select s.* into t from public.support_tickets s join public.discord_ticket_channels c on c.ticket_id=s.id
 where c.guild_id=p_guild and c.channel_id=p_channel and c.archived_at is null and c.mirror_detached_at is null and s.source='discord' for update of s;
 if not found then raise exception 'Ticket unavailable'; end if;
 select participant_id into participant from public.discord_ticket_channels where ticket_id=t.id;
 if v_staff then
  if not public.discord_ticket_staff(p_guild,p_discord,p_roles) then raise exception 'Unauthorized'; end if;
 else
  if participant is distinct from p_discord or public.discord_ticket_participant(t.id,p_guild) is distinct from p_discord then raise exception 'Unauthorized'; end if;
  if t.user_id is not null and actor.user_id is distinct from t.user_id then raise exception 'Unauthorized'; end if;
 end if;
 if p_status is null then raise exception 'Discord replies stay in Discord'; end if;
 if p_status is not null then
  if p_status not in ('open','closed') then raise exception 'Invalid status'; end if;
  if not v_staff and exists(select 1 from public.discord_ticket_settings s where s.guild_id=p_guild and (case when p_status='closed' then not s.customer_close else not s.customer_reopen end)) then raise exception 'Customer action disabled'; end if;
  insert into public.discord_ticket_status_inbound(discord_interaction_id,ticket_id) values(p_message,t.id) on conflict do nothing;
  if not found then return; end if;
  if t.status=p_status or (p_status='open' and t.status<>'closed') then return; end if;
  update public.support_tickets set status=p_status,updated_at=now() where id=t.id;
  return;
 end if;
end $$;
revoke execute on function public.discord_ticket_respond_attachment(text,text,text,text,text,boolean,text[],text,text,text,integer) from service_role;
create or replace function public.reply_support_ticket(p_ticket uuid,p_body text,p_staff boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_ticket public.support_tickets%rowtype; v_staff boolean:=coalesce(p_staff,false);
begin
 if not public.account_allowed(auth.uid()) then raise exception 'Account restricted'; end if;
  if v_user is null or not exists(select 1 from auth.users where id=v_user and email_confirmed_at is not null) then
    raise exception 'Verified email required';
  end if;
  if v_staff and not public.is_admin() then raise exception 'Ticket unavailable'; end if;
  select * into v_ticket from public.support_tickets where id=p_ticket and source='website' and (v_staff or user_id=v_user) for update;
  if not found then raise exception 'Ticket unavailable'; end if;
  if v_ticket.status='closed' then raise exception 'Ticket is closed'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 5000 or p_body !~ '[^[:space:]]' then raise exception 'Invalid message'; end if;
  if (select count(*) from public.support_ticket_messages where ticket_id=p_ticket and author_id=v_user and created_at>now()-interval '1 minute')>=20 then
    raise exception 'Reply limit reached';
  end if;
  insert into public.support_ticket_messages(ticket_id,author_id,author_role,body)
    values(p_ticket,v_user,case when v_staff then 'admin' else 'customer' end,btrim(p_body));
  update public.support_tickets set status=case when v_staff then 'replied' else 'open' end,updated_at=now() where id=p_ticket;
  if v_staff and v_ticket.user_id is not null and public.ticket_setting_enabled('notify_customer') then
    insert into public.notifications(user_id,type,title,message,link)
      values(v_ticket.user_id,'ticket','Support ticket replied','A reply is available on ticket #'||v_ticket.ticket_number||'.','/account/tickets/'||p_ticket);
  elsif not v_staff and public.ticket_setting_enabled('notify_staff') then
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
  select * into v_ticket from public.support_tickets where id=p_ticket and source='website' and (v_staff or user_id=v_user) for update;
  if not found then raise exception 'Ticket unavailable'; end if;
  if p_status is null or p_status not in ('open','closed') then raise exception 'Invalid ticket status'; end if;
  if p_status=v_ticket.status then return; end if;
  if p_status='open' and v_ticket.status<>'closed' then raise exception 'Invalid ticket status'; end if;
  update public.support_tickets set status=p_status,updated_at=now() where id=p_ticket;
  if v_staff and v_ticket.user_id is not null and public.ticket_setting_enabled('notify_customer') then
    insert into public.notifications(user_id,type,title,message,link)
      values(v_ticket.user_id,'ticket',case when p_status='closed' then 'Support ticket closed' else 'Support ticket reopened' end,
        'Ticket #'||v_ticket.ticket_number||' has been '||case when p_status='closed' then 'closed.' else 'reopened.' end,'/account/tickets/'||p_ticket);
  elsif not v_staff and public.ticket_setting_enabled('notify_staff') then
    insert into public.notifications(user_id,type,title,message,link)
      select id,'ticket',case when p_status='closed' then 'Customer closed ticket' else 'Customer reopened ticket' end,
        'Ticket #'||v_ticket.ticket_number||' has been '||case when p_status='closed' then 'closed.' else 'reopened.' end,'/admin/tickets/'||p_ticket
      from public.profiles where role='admin' and id<>v_user;
  end if;
end $$;
create or replace function public.create_support_ticket(p_subject text,p_category text,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_id uuid; v_number integer;
begin
 if not public.account_allowed(auth.uid()) then raise exception 'Account restricted'; end if;
  if v_user is null or not exists(select 1 from auth.users where id=v_user and email_confirmed_at is not null) then
    raise exception 'Verified email required';
  end if;
  if p_subject is null or char_length(btrim(p_subject)) not between 3 and 120 or p_subject ~ '[[:cntrl:]]' or
     p_body is null or char_length(btrim(p_body)) not between 1 and 5000 or p_body !~ '[^[:space:]]' or
     p_category is null or p_category not in ('general','technical','billing','downloads') then
    raise exception 'Invalid ticket details';
  end if;
  -- Serializes creation by the same customer to enforce the anti-spam limit.
  perform 1 from public.profiles where id=v_user for update;
  if (select count(*) from public.support_tickets where user_id=v_user and source='website' and created_at>now()-interval '1 hour')>=10 then
    raise exception 'Ticket creation limit reached';
  end if;
  insert into public.support_tickets(user_id,subject,category)
    values(v_user,btrim(p_subject),p_category) returning id,ticket_number into v_id,v_number;
  insert into public.support_ticket_messages(ticket_id,author_id,author_role,body)
    values(v_id,v_user,'customer',btrim(p_body));
  insert into public.notifications(user_id,type,title,message,link)
    select id,'ticket','New support ticket','Ticket #'||v_number||': '||btrim(p_subject),'/admin/tickets/'||v_id
    from public.profiles where role='admin' and public.ticket_setting_enabled('notify_staff') and id<>v_user;
  return v_id;
end $$;
commit;
