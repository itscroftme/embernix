begin;
create function public.discord_ticket_action(p_channel text,p_discord text,p_message text,p_body text,p_status text default null) returns void language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype; u uuid; m uuid;
begin
 select a.user_id into u from public.discord_accounts a join public.profiles p on p.id=a.user_id join auth.users au on au.id=p.id where a.discord_id=p_discord and p.role='admin' and au.email_confirmed_at is not null;
 if u is null or not public.account_allowed(u) then raise exception 'Unauthorized'; end if;
 select s.* into t from public.support_tickets s join public.discord_ticket_channels c on c.ticket_id=s.id join public.discord_integration i on i.guild_id=c.guild_id where c.channel_id=p_channel for update of s;
 if not found then raise exception 'Ticket unavailable'; end if;
 if p_status is not null then
 if p_status not in ('open','closed') then raise exception 'Invalid status'; end if;
 if t.status=p_status or (p_status='open' and t.status<>'closed') then return; end if;
 update public.support_tickets set status=p_status,updated_at=now() where id=t.id;
 insert into public.notifications(user_id,type,title,message,link) values(t.user_id,'ticket','Support ticket status changed','Ticket #'||t.ticket_number||': '||p_status,'/account/tickets/'||t.id);
 else
 if exists(select 1 from public.discord_ticket_inbound where discord_message_id=p_message) then return; end if;
 if t.status='closed' or p_body is null or char_length(btrim(p_body)) not between 1 and 5000 or p_body !~ '[^[:space:]]' then raise exception 'Invalid reply'; end if;
 if (select count(*) from public.support_ticket_messages where ticket_id=t.id and author_id=u and created_at>now()-interval '1 minute')>=20 then raise exception 'Reply limit reached'; end if;
 insert into public.support_ticket_messages(ticket_id,author_id,author_role,body) values(t.id,u,'admin',btrim(p_body)) returning id into m;
 insert into public.discord_ticket_inbound(discord_message_id,message_id) values(p_message,m);
 update public.discord_ticket_outbox set state='sent' where message_id=m;
 update public.support_tickets set status='replied',updated_at=now() where id=t.id;
 insert into public.notifications(user_id,type,title,message,link) values(t.user_id,'ticket','Support ticket replied','A reply is available on ticket #'||t.ticket_number||'.','/account/tickets/'||t.id);
 end if;
end $$;
revoke all on function public.discord_ticket_action(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.discord_ticket_action(text,text,text,text,text) to service_role;
commit;
