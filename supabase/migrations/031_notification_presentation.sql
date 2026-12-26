begin;
-- Idempotent compatibility for installations missing the support detail role column.
alter table public.discord_notification_channels
 add column if not exists detail_role_id text check (detail_role_id ~ '^[0-9]{17,20}$');

-- Channel events remain per resource; personal purchase DMs are per order.
-- Requires phase 04B (migration 028); keeps the existing channel enqueue function intact.
do $$ begin
 if to_regprocedure('public.enqueue_discord_channel_event(text,text,jsonb)') is null then
  raise exception 'Apply migration 028 before this update';
 end if;
end $$;
create or replace function public.enqueue_discord_event(p_event text,p_key text,p_payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare dm_key text:=p_key;
begin
 if p_event='purchase' and split_part(p_key,':',1) ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
  dm_key:=split_part(p_key,':',1);
 end if;
 begin
 insert into public.discord_dm_queue(recipient_id,event,dedupe_key,payload)
 select recipient_id,p_event,dm_key,p_payload from public.discord_dm_settings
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
