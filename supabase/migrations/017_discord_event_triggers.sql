begin;
-- Queue only configured events; never expose private ticket bodies or payment details.
create or replace function public.enqueue_discord_event(p_event text,p_key text,p_payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 insert into public.discord_notification_queue(guild_id,event,dedupe_key,payload)
 select i.guild_id,p_event,p_key,p_payload from public.discord_integration i
 join public.discord_notification_channels c on c.guild_id=i.guild_id and c.event=p_event
 where i.id=true and c.channel_id is not null
 on conflict(guild_id,event,dedupe_key) do nothing;
exception when others then raise warning 'Discord enqueue failed: %',SQLSTATE;
end $$;
revoke all on function public.enqueue_discord_event(text,text,jsonb) from public,anon,authenticated;
create or replace function public.discord_event_trigger() returns trigger
language plpgsql security definer set search_path='' as $$
declare e text; k text; p jsonb; product record; ticket record; customer text; base constant text := 'https://www.embernix.org';
begin
 k:=new.id::text;
 case TG_TABLE_NAME
 when 'profiles' then
 e:='registration'; p:=jsonb_build_object('title','New registration','description','A new customer joined Embernix.');
 when 'purchases' then
 if not new.active or new.order_id is null then return new; end if;
 if TG_OP='UPDATE' then if old.active and old.order_id is not distinct from new.order_id then return new; end if; end if;
 if not exists(select 1 from public.orders o where o.id=new.order_id and o.status='paid' and (o.provider='free' or o.provider_environment='live')) then return new; end if;
 select pr.title,pr.slug,c.slug as category into product from public.products pr join public.categories c on c.id=pr.category_id where pr.id=new.product_id;
 select username into customer from public.profiles where id=new.user_id;
 e:='purchase'; k:=new.order_id::text||':'||new.product_id::text; p:=jsonb_build_object('title',product.title,'description',coalesce(customer,'A customer')||' has acquired your resource '||product.title||'.','url',base||'/products/'||product.category||'/'||product.slug);
 when 'reviews' then
 if not new.visible then return new; end if;
 select pr.title,pr.slug,c.slug as category into product from public.products pr join public.categories c on c.id=pr.category_id where pr.id=new.product_id;
 e:='review'; p:=jsonb_build_object('title',product.title,'description',repeat('★',new.rating)||repeat('☆',5-new.rating)||' · '||new.username||E'\n\n'||new.body,'url',base||'/products/'||product.category||'/'||product.slug);
 when 'products' then
 if not new.published then return new; end if;
 if TG_OP='UPDATE' then if old.published then return new; end if; end if;
 select slug as category into product from public.categories where id=new.category_id;
 e:='product_publication'; p:=jsonb_build_object('title',new.title,'description',left(new.summary,1000)||E'\n\n'||case when new.price_cents=0 then 'Free' else '$'||to_char(new.price_cents/100.0,'FM999999990.00') end,'url',base||'/products/'||product.category||'/'||new.slug);
 when 'product_releases' then
 select pr.title,pr.slug,pr.published,c.slug as category into product from public.products pr join public.categories c on c.id=pr.category_id where pr.id=new.product_id;
 if not product.published then return new; end if;
 e:='product_update'; p:=jsonb_build_object('title',product.title||' · '||new.version,'description',coalesce(nullif(new.notes,''),'A new version is available.'),'url',base||'/products/'||product.category||'/'||product.slug);
 when 'blog_posts' then
 if not new.published then return new; end if;
 if TG_OP='UPDATE' then if old.published then return new; end if; end if;
 e:='blog_publication'; p:=jsonb_build_object('title',new.title,'description',new.excerpt,'url',base||'/blog/'||new.slug);
 when 'orders' then
 if new.provider_environment is distinct from 'live' then return new; end if;
 if new.status='refunded' and old.status is distinct from new.status then e:='refund';
 elsif (new.status='failed' and old.status is distinct from new.status) or (new.payment_review is not null and old.payment_review is distinct from new.payment_review) then e:='payment_error';
 else return new; end if;
 p:=jsonb_build_object('title',case when e='refund' then 'Refund processed' else 'Payment requires attention' end,'description','Check the Embernix administration dashboard for details.');
 when 'support_tickets' then
 e:='support_ticket'; p:=jsonb_build_object('title','Support ticket #'||new.ticket_number,'description','A new support ticket has been opened.');
 when 'support_ticket_messages' then
 if not exists(select 1 from public.support_ticket_messages m where m.ticket_id=new.ticket_id and m.message_number<new.message_number) then return new; end if;
 select ticket_number into ticket from public.support_tickets where id=new.ticket_id;
 e:='support_reply'; p:=jsonb_build_object('title','Support ticket #'||ticket.ticket_number,'description','A new support reply has been posted.');
 else return new;
 end case;
 perform public.enqueue_discord_event(e,k,p);
 return new;
exception when others then raise warning 'Discord event trigger failed: %',SQLSTATE; return new;
end $$;
revoke all on function public.discord_event_trigger() from public,anon,authenticated;
drop trigger if exists discord_event on public.profiles; create trigger discord_event after insert on public.profiles for each row execute function public.discord_event_trigger();
drop trigger if exists discord_event on public.purchases; create trigger discord_event after insert or update on public.purchases for each row execute function public.discord_event_trigger();
drop trigger if exists discord_event on public.reviews; create trigger discord_event after insert on public.reviews for each row execute function public.discord_event_trigger();
drop trigger if exists discord_event on public.products; create trigger discord_event after insert or update on public.products for each row execute function public.discord_event_trigger();
drop trigger if exists discord_event on public.product_releases; create trigger discord_event after insert on public.product_releases for each row execute function public.discord_event_trigger();
drop trigger if exists discord_event on public.blog_posts; create trigger discord_event after insert or update on public.blog_posts for each row execute function public.discord_event_trigger();
drop trigger if exists discord_event on public.orders; create trigger discord_event after update on public.orders for each row execute function public.discord_event_trigger();
drop trigger if exists discord_event on public.support_tickets; create trigger discord_event after insert on public.support_tickets for each row execute function public.discord_event_trigger();
drop trigger if exists discord_event on public.support_ticket_messages; create trigger discord_event after insert on public.support_ticket_messages for each row execute function public.discord_event_trigger();
commit;
