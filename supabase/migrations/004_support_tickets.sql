-- Phase 05: additive private support tickets. Run after 001, 002 and 003.
begin;
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check(type in ('purchase','release','announcement','refund','account','ticket'));

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number integer generated always as identity unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null check(char_length(btrim(subject)) between 3 and 120 and subject !~ '[[:cntrl:]]'),
  category text not null check(category in ('general','technical','billing','downloads')),
  status text not null default 'open' check(status in ('open','replied','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  message_number bigint generated always as identity unique,
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  author_role text not null check(author_role in ('customer','admin')),
  body text not null check(char_length(btrim(body)) between 1 and 5000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index support_tickets_owner_updated on public.support_tickets(user_id,updated_at desc);
create index support_tickets_status_updated on public.support_tickets(status,updated_at desc);
create index support_tickets_owner_created on public.support_tickets(user_id,created_at desc);
create index support_messages_thread on public.support_ticket_messages(ticket_id,message_number desc);
create index support_messages_rate on public.support_ticket_messages(ticket_id,author_id,created_at desc);
alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;
-- Supabase projects can grant default table privileges. Explicitly remove direct writes.
revoke all on public.support_tickets,public.support_ticket_messages from public,anon,authenticated;
revoke all on sequence public.support_tickets_ticket_number_seq,public.support_ticket_messages_message_number_seq from public,anon,authenticated;
grant select on public.support_tickets,public.support_ticket_messages to authenticated;
create policy support_tickets_read on public.support_tickets for select to authenticated
  using(user_id=auth.uid() or public.is_admin());
create policy support_messages_read on public.support_ticket_messages for select to authenticated
  using(exists(select 1 from public.support_tickets t where t.id=ticket_id and (t.user_id=auth.uid() or public.is_admin())));

-- An initial ticket and its first message are created in the same transaction.
create function public.create_support_ticket(p_subject text,p_category text,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_id uuid; v_number integer;
begin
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
    from public.profiles where role='admin' and id<>v_user;
  return v_id;
end $$;

-- A caller cannot choose another customer's identity or impersonate staff.
-- Staff mode is explicit and independently authorized in SQL.
create function public.reply_support_ticket(p_ticket uuid,p_body text,p_staff boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_ticket public.support_tickets%rowtype; v_staff boolean:=coalesce(p_staff,false);
begin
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
  if v_staff then
    insert into public.notifications(user_id,type,title,message,link)
      values(v_ticket.user_id,'ticket','Support ticket replied','A reply is available on ticket #'||v_ticket.ticket_number||'.','/account/tickets/'||p_ticket);
  else
    insert into public.notifications(user_id,type,title,message,link)
      select id,'ticket','New ticket reply','A customer replied to ticket #'||v_ticket.ticket_number||'.','/admin/tickets/'||p_ticket
      from public.profiles where role='admin' and id<>v_user;
  end if;
end $$;

-- Closing/reopening is permitted to the owner or authorized staff.
-- Only the explicit reply action can set the Replied state.
create function public.set_support_ticket_status(p_ticket uuid,p_status text,p_staff boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_ticket public.support_tickets%rowtype; v_staff boolean:=coalesce(p_staff,false);
begin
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
  if v_staff then
    insert into public.notifications(user_id,type,title,message,link)
      values(v_ticket.user_id,'ticket',case when p_status='closed' then 'Support ticket closed' else 'Support ticket reopened' end,
        'Ticket #'||v_ticket.ticket_number||' has been '||case when p_status='closed' then 'closed.' else 'reopened.' end,'/account/tickets/'||p_ticket);
  else
    insert into public.notifications(user_id,type,title,message,link)
      select id,'ticket',case when p_status='closed' then 'Customer closed ticket' else 'Customer reopened ticket' end,
        'Ticket #'||v_ticket.ticket_number||' has been '||case when p_status='closed' then 'closed.' else 'reopened.' end,'/admin/tickets/'||p_ticket
      from public.profiles where role='admin' and id<>v_user;
  end if;
end $$;
revoke all on function public.create_support_ticket(text,text,text),public.reply_support_ticket(uuid,text,boolean),public.set_support_ticket_status(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.create_support_ticket(text,text,text),public.reply_support_ticket(uuid,text,boolean),public.set_support_ticket_status(uuid,text,boolean) to authenticated;
commit;
