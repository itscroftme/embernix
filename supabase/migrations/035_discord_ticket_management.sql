-- DT02/DT03: shared ticket management and settings. Apply after 034.
begin;
alter table public.support_tickets drop constraint support_ticket_source_identity;
alter table public.support_tickets add constraint support_ticket_source_identity check (
 (source='website' and user_id is not null and discord_creator_id is null and discord_creator_name is null and discord_request_id is null)
 or (source='discord' and discord_creator_id is not null and discord_creator_name is not null and discord_request_id is not null)
);
alter table public.support_tickets add column assigned_to uuid references public.profiles(id) on delete set null,
 add column assigned_name text check(char_length(assigned_name)<=80),
 add column closed_at timestamptz;
update public.support_tickets set closed_at=updated_at where status='closed';
create function public.ticket_set_closed_at() returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='closed' and (tg_op='INSERT' or old.status is distinct from new.status) then new.closed_at=now();
 elsif new.status<>'closed' then new.closed_at=null; end if;
 return new;
end $$;
create trigger support_ticket_closed_at before insert or update of status on public.support_tickets for each row execute function public.ticket_set_closed_at();

-- Only the administrator can change these settings. Customer accounts never
-- read the configuration, Discord IDs, publication requests or delivery state.
create table public.discord_ticket_settings (
 guild_id text primary key check(guild_id ~ '^[0-9]{17,20}$'),
 enabled boolean not null default true,
 panel_channel_id text check(panel_channel_id ~ '^[0-9]{17,20}$'),
 open_category_id text check(open_category_id ~ '^[0-9]{17,20}$'),
 closed_category_id text check(closed_category_id ~ '^[0-9]{17,20}$'),
 staff_role_ids text[] not null default '{}' check(cardinality(staff_role_ids)<=5 and not guild_id=any(staff_role_ids)),
 max_open integer not null default 3 check(max_open between 1 and 20),
 channel_prefix text not null default 'ticket' check(channel_prefix ~ '^[a-z][a-z0-9-]{0,19}$'),
 allow_guests boolean not null default true,
 website_sync boolean not null default true,
 customer_close boolean not null default true,
 customer_reopen boolean not null default true,
 attachments boolean not null default true,
 notify_customer boolean not null default true,
 notify_staff boolean not null default true,
 auto_archive boolean not null default false,
 retention_hours integer not null default 24 check(retention_hours between 1 and 720),
 panel_title text not null default 'Embernix Support' check(char_length(btrim(panel_title)) between 1 and 80),
 panel_description text not null default 'Need assistance with our products or your account? Open a support ticket and our team will assist you.' check(char_length(btrim(panel_description)) between 1 and 400),
 accent text not null default '#A78BFA' check(accent ~ '^#[0-9A-Fa-f]{6}$'),
 categories jsonb not null default '[{"value":"general","label":"General inquiry","description":"General questions and pre-sale inquiries.","enabled":true,"emoji":""},{"value":"technical","label":"Product / technical support","description":"Installation, configuration and product issues.","enabled":true,"emoji":""},{"value":"billing","label":"Billing & payments","description":"Purchases, payment issues and refunds.","enabled":true,"emoji":""},{"value":"downloads","label":"Downloads & access","description":"Product access, licenses and downloads.","enabled":true,"emoji":""}]'::jsonb,
 panel_request_id uuid,
 panel_action text check(panel_action in ('publish','remove')),
 panel_processed_id uuid,
 updated_at timestamptz not null default now(),
 check(open_category_id is null or closed_category_id is null or open_category_id<>closed_category_id)
);
alter table public.discord_ticket_settings enable row level security;
revoke all on public.discord_ticket_settings from public,anon,authenticated;
grant select,insert,update,delete on public.discord_ticket_settings to service_role;
grant select on public.discord_ticket_settings to authenticated;
create policy ticket_settings_admin_read on public.discord_ticket_settings for select to authenticated using(public.is_admin() and public.account_allowed(auth.uid()));
-- Service-only settings writes from the admin-checked server action. Role IDs
-- and category data are validated here as well as against the Discord inventory.
create function public.validate_discord_ticket_settings() returns trigger language plpgsql set search_path='' as $$
declare c jsonb; v text; seen text[]:='{}'; enabled_count int:=0;
begin
 if not exists(select 1 from public.discord_integration where id=true and guild_id=new.guild_id) then raise exception 'Invalid Discord server'; end if;
 if new.enabled and (new.panel_channel_id is null or new.open_category_id is null) then raise exception 'Choose panel and ticket category'; end if;
 if exists(select 1 from unnest(new.staff_role_ids) r where r is null or r !~ '^[0-9]{17,20}$') or cardinality(new.staff_role_ids)<>(select count(distinct r) from unnest(new.staff_role_ids) r) then raise exception 'Invalid support roles'; end if;
 if jsonb_typeof(new.categories)<>'array' or jsonb_array_length(new.categories)<>4 then raise exception 'Invalid categories'; end if;
 for c in select value from jsonb_array_elements(new.categories) loop
  v:=c->>'value';
  if v is null or v not in ('general','technical','billing','downloads') or v=any(seen) or
     jsonb_typeof(c->'enabled') is distinct from 'boolean' or
     jsonb_typeof(c->'label') is distinct from 'string' or char_length(btrim(c->>'label')) not between 1 and 70 or
     jsonb_typeof(c->'description') is distinct from 'string' or char_length(btrim(c->>'description')) not between 1 and 100 or
     coalesce(c->>'emoji','') not in ('','💬','🛠️','💳','📦','❓','📥') then raise exception 'Invalid category'; end if;
  seen:=array_append(seen,v);
  if (c->>'enabled')::boolean then enabled_count:=enabled_count+1; end if;
 end loop;
 if enabled_count=0 then raise exception 'Enable at least one category'; end if;
 return new;
end $$;
create trigger discord_ticket_settings_validate before insert or update on public.discord_ticket_settings for each row execute function public.validate_discord_ticket_settings();

alter table public.discord_ticket_channels add column staff_role_ids text[] not null default '{}',
 add column archived_at timestamptz;
alter table public.discord_ticket_outbox add column delivered_message_id text check(delivered_message_id ~ '^[0-9]{17,20}$');
-- Settings influence only Discord creation and the requested website notifications;
-- existing historical tickets are never retroactively assigned to another identity.
create function public.ticket_setting_enabled(p_setting text) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select case p_setting when 'attachments' then s.attachments when 'notify_customer' then s.notify_customer when 'notify_staff' then s.notify_staff else false end
 from public.discord_ticket_settings s join public.discord_integration i on i.id=true and i.guild_id=s.guild_id),p_setting in ('attachments','notify_customer','notify_staff'));
$$;
revoke all on function public.ticket_setting_enabled(text) from public,anon,authenticated;
grant execute on function public.ticket_setting_enabled(text) to authenticated,service_role;
-- Staff role membership is fetched from Discord by the trusted bot, never
-- supplied by a browser. A linked verified active account is required for
-- actions; a support role does NOT grant website admin privileges.
create function public.discord_ticket_staff(p_guild text,p_discord text,p_roles text[]) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select d.eligible and d.user_id is not null and
   (d.is_staff or exists(select 1 from public.discord_ticket_settings s where s.guild_id=p_guild and s.staff_role_ids && coalesce(p_roles,'{}')))
 from public.discord_ticket_identity(p_guild,p_discord) d),false);
$$;
revoke all on function public.discord_ticket_staff(text,text,text[]) from public,anon,authenticated;
grant execute on function public.discord_ticket_staff(text,text,text[]) to service_role;

-- Claim operations serialize on the ticket row, do not modify the conversation
-- status, and update the same Discord card as other ticket status events.
create function public.ticket_claim_internal(p_ticket uuid,p_actor uuid,p_claim boolean,p_override boolean) returns void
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
 insert into public.discord_ticket_outbox(ticket_id,event_type,ticket_status) values(p_ticket,'status',t.status);
end $$;
create function public.claim_support_ticket(p_ticket uuid,p_claim boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() or not public.account_allowed(auth.uid()) or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then raise exception 'Unauthorized'; end if;
 perform public.ticket_claim_internal(p_ticket,auth.uid(),p_claim,true);
end $$;
create function public.discord_claim_support_ticket(p_guild text,p_channel text,p_discord text,p_roles text[],p_request text,p_claim boolean) returns void
language plpgsql security definer set search_path='' as $$
declare t uuid; actor record;
begin
 if not public.discord_ticket_staff(p_guild,p_discord,p_roles) then raise exception 'Unauthorized'; end if;
 select * into actor from public.discord_ticket_identity(p_guild,p_discord);
 select ticket_id into t from public.discord_ticket_channels where guild_id=p_guild and channel_id=p_channel and archived_at is null;
 if t is null then raise exception 'Ticket unavailable'; end if;
 insert into public.discord_ticket_status_inbound(discord_interaction_id,ticket_id) values(p_request,t) on conflict do nothing;
 if not found then return; end if;
 perform public.ticket_claim_internal(t,actor.user_id,p_claim,actor.is_staff);
end $$;
revoke all on function public.ticket_claim_internal(uuid,uuid,boolean,boolean),public.claim_support_ticket(uuid,boolean),public.discord_claim_support_ticket(text,text,text,text[],text,boolean) from public,anon,authenticated;
grant execute on function public.claim_support_ticket(uuid,boolean) to authenticated;
grant execute on function public.discord_claim_support_ticket(text,text,text,text[],text,boolean) to service_role;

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
 if (select count(*) from public.support_tickets where (discord_creator_id=p_discord or user_id=actor.user_id) and created_at>now()-interval '1 hour')>=10 then raise exception 'Ticket creation limit reached'; end if;
 if (select count(*) from public.support_tickets where (discord_creator_id=p_discord or user_id=actor.user_id) and source='discord' and status<>'closed')>=max_open then raise exception 'Ticket creation limit reached'; end if;
 insert into public.support_tickets(user_id,subject,category,source,discord_creator_id,discord_creator_name,discord_request_id)
 values(actor.user_id,btrim(p_subject),p_category,'discord',p_discord,btrim(p_name),p_request)
 returning id,ticket_number into v_id,v_number;
 insert into public.support_ticket_messages(ticket_id,author_id,author_role,body) values(v_id,actor.user_id,'customer',case when left(btrim(p_body),9)='EMBRICH1:' then chr(8203)||left(btrim(p_body),4999) else btrim(p_body) end);
 insert into public.notifications(user_id,type,title,message,link)
 select id,'ticket','New support ticket','Ticket #'||v_number||': '||btrim(p_subject),'/admin/tickets/'||v_id
 from public.profiles where role='admin' and id is distinct from actor.user_id and public.ticket_setting_enabled('notify_staff');
 return v_id;
end $$;

create function public.discord_ticket_respond_v2(p_guild text,p_channel text,p_discord text,p_message text,p_body text,p_status text default null,p_staff boolean default false,p_roles text[] default '{}')
returns void language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype; actor record; participant text; v_msg uuid; v_staff boolean:=coalesce(p_staff,false);
begin
 if p_message is null or p_message !~ '^[0-9]{17,20}$' then raise exception 'Invalid request'; end if;
 select * into actor from public.discord_ticket_identity(p_guild,p_discord);
 if not found or not actor.eligible then raise exception 'Unauthorized'; end if;
 select s.* into t from public.support_tickets s join public.discord_ticket_channels c on c.ticket_id=s.id
 where c.guild_id=p_guild and c.channel_id=p_channel and c.archived_at is null for update of s;
 if not found then raise exception 'Ticket unavailable'; end if;
 select participant_id into participant from public.discord_ticket_channels where ticket_id=t.id;
 if v_staff then
  if not public.discord_ticket_staff(p_guild,p_discord,p_roles) then raise exception 'Unauthorized'; end if;
 else
  if participant is distinct from p_discord or public.discord_ticket_participant(t.id,p_guild) is distinct from p_discord then raise exception 'Unauthorized'; end if;
  if t.user_id is not null and actor.user_id is distinct from t.user_id then raise exception 'Unauthorized'; end if;
 end if;
 if p_status is not null then
  if p_status not in ('open','closed') then raise exception 'Invalid status'; end if;
  if not v_staff and exists(select 1 from public.discord_ticket_settings s where s.guild_id=p_guild and (case when p_status='closed' then not s.customer_close else not s.customer_reopen end)) then raise exception 'Customer action disabled'; end if;
  insert into public.discord_ticket_status_inbound(discord_interaction_id,ticket_id) values(p_message,t.id) on conflict do nothing;
  if not found then return; end if;
  if t.status=p_status or (p_status='open' and t.status<>'closed') then return; end if;
  update public.support_tickets set status=p_status,updated_at=now() where id=t.id;
  if v_staff and t.user_id is not null and public.ticket_setting_enabled('notify_customer') then
   insert into public.notifications(user_id,type,title,message,link) values(t.user_id,'ticket','Support ticket status changed','Ticket #'||t.ticket_number||': '||p_status,'/account/tickets/'||t.id);
  elsif not v_staff and public.ticket_setting_enabled('notify_staff') then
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
 if v_staff and t.user_id is not null and public.ticket_setting_enabled('notify_customer') then
  insert into public.notifications(user_id,type,title,message,link) values(t.user_id,'ticket','Support ticket replied','A reply is available on ticket #'||t.ticket_number||'.','/account/tickets/'||t.id);
 elsif not v_staff and public.ticket_setting_enabled('notify_staff') then
  insert into public.notifications(user_id,type,title,message,link) select id,'ticket','New ticket reply','A customer replied to ticket #'||t.ticket_number||'.','/admin/tickets/'||t.id from public.profiles where role='admin' and id is distinct from actor.user_id;
 end if;
end $$;
create or replace function public.discord_ticket_respond(p_guild text,p_channel text,p_discord text,p_message text,p_body text,p_status text default null,p_staff boolean default false) returns void
language sql security definer set search_path='' as $$
 select public.discord_ticket_respond_v2(p_guild,p_channel,p_discord,p_message,p_body,p_status,p_staff,'{}');
$$;
revoke all on function public.discord_ticket_respond_v2(text,text,text,text,text,text,boolean,text[]) from public,anon,authenticated;
grant execute on function public.discord_ticket_respond_v2(text,text,text,text,text,text,boolean,text[]) to service_role;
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
  select * into v_ticket from public.support_tickets where id=p_ticket and (v_staff or user_id=v_user) for update;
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

-- Screenshot-only private attachments. A validated server-side upload and its
-- reply commit atomically in the database. No authenticated storage write grants.
insert into storage.buckets(id,name,public) values('support-attachments','support-attachments',false) on conflict(id) do nothing;
update storage.buckets set public=false where id='support-attachments';
do $$ begin
 if exists(select 1 from information_schema.columns where table_schema='storage' and table_name='buckets' and column_name='file_size_limit')
 and exists(select 1 from information_schema.columns where table_schema='storage' and table_name='buckets' and column_name='allowed_mime_types') then
  execute 'update storage.buckets set file_size_limit=2097152,allowed_mime_types=array[''image/png'',''image/jpeg'',''image/webp''] where id=''support-attachments''';
 end if;
end $$;
create table public.support_ticket_attachments (
 id uuid primary key default gen_random_uuid(),
 message_id uuid not null unique references public.support_ticket_messages(id) on delete cascade,
 ticket_id uuid not null references public.support_tickets(id) on delete cascade,
 object_path text not null unique check(char_length(object_path)<=200),
 filename text not null check(filename ~ '^[A-Za-z0-9_.-]{1,100}$'),
 mime_type text not null check(mime_type in ('image/png','image/jpeg','image/webp')),
 byte_size integer not null check(byte_size between 1 and 2097152),
 created_at timestamptz not null default now()
);
alter table public.support_ticket_attachments enable row level security;
revoke all on public.support_ticket_attachments from public,anon,authenticated;
grant select on public.support_ticket_attachments to authenticated;
grant select,insert,update,delete on public.support_ticket_attachments to service_role;
create policy ticket_attachments_read on public.support_ticket_attachments for select to authenticated using(
 public.account_allowed(auth.uid()) and exists(select 1 from public.support_tickets t where t.id=ticket_id and (t.user_id=auth.uid() or public.is_admin()))
);
create function public.ticket_attach_internal(p_ticket uuid,p_message uuid,p_path text,p_filename text,p_mime text,p_size integer) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.ticket_setting_enabled('attachments') then raise exception 'Attachments disabled'; end if;
 if p_path is null or not exists(select 1 from storage.objects where bucket_id='support-attachments' and name=p_path) then raise exception 'Attachment unavailable'; end if;
 if not exists(select 1 from public.support_ticket_messages where ticket_id=p_ticket and id=p_message) then raise exception 'Invalid attachment'; end if;
 insert into public.support_ticket_attachments(message_id,ticket_id,object_path,filename,mime_type,byte_size)
 values(p_message,p_ticket,p_path,p_filename,p_mime,p_size);
end $$;
create function public.reply_support_ticket_attachment(p_ticket uuid,p_body text,p_staff boolean,p_path text,p_filename text,p_mime text,p_size integer) returns void
language plpgsql security definer set search_path='' as $$
declare m uuid;
begin
 if auth.uid() is null or p_path is null or p_path !~ ('^'||p_ticket::text||'/web/'||auth.uid()::text||'/[0-9a-f-]{36}\.(png|jpg|webp)$') then raise exception 'Invalid attachment'; end if;
 perform public.reply_support_ticket(p_ticket,p_body,p_staff);
 select id into m from public.support_ticket_messages where ticket_id=p_ticket and author_id=auth.uid() order by message_number desc limit 1;
 perform public.ticket_attach_internal(p_ticket,m,p_path,p_filename,p_mime,p_size);
end $$;
create function public.discord_ticket_respond_attachment(p_guild text,p_channel text,p_discord text,p_message text,p_body text,p_staff boolean,p_roles text[],p_path text,p_filename text,p_mime text,p_size integer) returns void
language plpgsql security definer set search_path='' as $$
declare t uuid; m uuid;
begin
 select ticket_id into t from public.discord_ticket_channels where guild_id=p_guild and channel_id=p_channel and archived_at is null;
 if t is null or p_path is null or p_message !~ '^[0-9]{17,20}$' or p_path !~ ('^'||t::text||'/discord/'||p_message||'\.(png|jpg|webp)$') then raise exception 'Invalid attachment'; end if;
 perform public.discord_ticket_respond_v2(p_guild,p_channel,p_discord,p_message,p_body,null,p_staff,p_roles);
 select i.message_id into m from public.discord_ticket_inbound i join public.support_ticket_messages x on x.id=i.message_id and x.ticket_id=t where i.discord_message_id=p_message;
 if m is null then raise exception 'Invalid attachment'; end if;
 if exists(select 1 from public.support_ticket_attachments where message_id=m and object_path=p_path) then return; end if;
 perform public.ticket_attach_internal(t,m,p_path,p_filename,p_mime,p_size);
end $$;
revoke all on function public.ticket_attach_internal(uuid,uuid,text,text,text,integer),public.reply_support_ticket_attachment(uuid,text,boolean,text,text,text,integer),public.discord_ticket_respond_attachment(text,text,text,text,text,boolean,text[],text,text,text,integer) from public,anon,authenticated;
grant execute on function public.reply_support_ticket_attachment(uuid,text,boolean,text,text,text,integer) to authenticated;
grant execute on function public.discord_ticket_respond_attachment(text,text,text,text,text,boolean,text[],text,text,text,integer) to service_role;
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
  if (select count(*) from public.support_tickets where user_id=v_user and created_at>now()-interval '1 hour')>=10 then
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
