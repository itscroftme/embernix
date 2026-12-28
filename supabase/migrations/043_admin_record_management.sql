-- ADM02: narrow administrator operations. No new tables or client table grants.
begin;
create or replace function public.admin_manage_records(p_kind text,p_action text,p_ids text[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_id text; v_uuid uuid; v_table text; v_flag boolean;
  v_changed integer; v_result jsonb:='[]'::jsonb; v_paths text[];
  v_parent uuid; v_user uuid; v_source text;
begin
  if auth.uid() is null or not public.is_admin() or not public.account_allowed(auth.uid())
     or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then
    raise exception 'Administrator access required';
  end if;
  if p_ids is null or cardinality(p_ids) not between 1 and 100
     or p_kind is null or p_action is null then raise exception 'Invalid selection'; end if;
  if p_kind not in ('products','categories','releases','addons','reviews','coupons','pages',
      'blog_posts','blog_tags','kb_articles','kb_categories','announcements','notifications','tickets','licenses')
      or p_action not in ('delete','publish','unpublish','activate','deactivate','show','hide','archive','close','reopen','claim','unclaim','revoke','restore') then
    raise exception 'Unsupported action';
  end if;
  foreach v_id in array p_ids loop
    -- Each record has a savepoint; a blocked record does not hide successful records.
    begin
      v_paths:='{}'; v_changed:=0; v_uuid:=null;
      if v_id is null then raise exception 'Invalid record'; end if;
      if p_kind='pages' then
        if v_id !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(v_id)>100 then raise exception 'Invalid record'; end if;
      else
        v_uuid:=v_id::uuid;
      end if;
      v_table:=case p_kind when 'releases' then 'product_releases' when 'addons' then 'software_addons'
        when 'tickets' then 'support_tickets' else p_kind end;
      if p_kind='licenses' then
        if p_action not in ('revoke','restore') then raise exception 'Unsupported action'; end if;
        select user_id,product_id into v_user,v_parent from public.purchases where id=v_uuid;
        if not found then raise exception 'Record not found'; end if;
        perform public.admin_license(v_user,v_parent,p_action,false); v_changed:=1;
      elsif p_kind='tickets' then
        select source into v_source from public.support_tickets where id=v_uuid for update;
        if not found then raise exception 'Record not found'; end if;
        if v_source<>'website' then raise exception 'Discord tickets are managed separately'; end if;
        if p_action='delete' then
          if exists(select 1 from public.discord_ticket_channels where ticket_id=v_uuid) then
            raise exception 'Ticket has a Discord channel association';
          end if;
          select coalesce(array_agg(object_path),'{}') into v_paths from public.support_ticket_attachments where ticket_id=v_uuid;
          delete from public.notifications where link in ('/account/tickets/'||v_id,'/admin/tickets/'||v_id);
          delete from public.support_tickets where id=v_uuid;
          get diagnostics v_changed=row_count;
        elsif p_action in ('close','reopen') then
          perform public.set_support_ticket_status(v_uuid,case when p_action='close' then 'closed' else 'open' end,true);
          v_changed:=1;
        elsif p_action in ('claim','unclaim') then
          perform public.claim_support_ticket(v_uuid,p_action='claim'); v_changed:=1;
        else raise exception 'Unsupported action'; end if;
      elsif p_action='delete' then
        if p_kind='products' then
          perform 1 from public.products where id=v_uuid for update;
          if exists(select 1 from public.purchases where product_id=v_uuid)
            or exists(select 1 from public.order_items where product_id=v_uuid) then
            raise exception 'Product has purchase or order history; unpublish instead';
          end if;
        elsif p_kind='releases' then
          select product_id into v_parent from public.product_releases where id=v_uuid;
          if not found then raise exception 'Record not found'; end if;
          perform 1 from public.products where id=v_parent for update;
          if (exists(select 1 from public.purchases where product_id=v_parent)
              or exists(select 1 from public.order_items where product_id=v_parent))
             and not exists(select 1 from public.product_releases r join public.release_files f on f.release_id=r.id
                 where r.product_id=v_parent and r.id<>v_uuid) then
            raise exception 'Keep a downloadable release for existing customers';
          end if;
        elsif p_kind='addons' then
          perform 1 from public.software_addons where id=v_uuid for update;
          if exists(select 1 from public.order_items where addon_id=v_uuid) then
            raise exception 'Add-on has order history; retire instead';
          end if;
        elsif p_kind='coupons' then
          if exists(select 1 from public.coupons where id=v_uuid and whop_promo_id is not null) then
            raise exception 'Deactivate linked Whop promotion and unlink it before deleting';
          end if;
        end if;
        -- Whitelist above is the only source of an identifier. The value is bound.
        if p_kind='pages' then
          delete from public.pages where slug=v_id; get diagnostics v_changed=row_count;
        else
          execute format('delete from public.%I where id=$1',v_table) using v_uuid;
          get diagnostics v_changed=row_count;
        end if;
      elsif p_kind='announcements' and p_action='archive' then
        update public.announcements set status='archived' where id=v_uuid;
        get diagnostics v_changed=row_count;
      elsif p_kind in ('products','addons','pages','blog_posts','kb_articles','kb_categories') and p_action in ('publish','unpublish') then
        v_flag:=p_action='publish';
        if p_kind='pages' then
          update public.pages set published=v_flag where slug=v_id;
        elsif p_kind='products' and not v_flag then
          update public.products set published=false,featured=false where id=v_uuid;
        elsif p_kind='addons' then
          update public.software_addons set published=v_flag where id=v_uuid and deleted_at is null;
        else
          execute format('update public.%I set published=$1 where id=$2',v_table) using v_flag,v_uuid;
        end if;
        get diagnostics v_changed=row_count;
      elsif p_kind='coupons' and p_action in ('activate','deactivate') then
        update public.coupons set active=(p_action='activate') where id=v_uuid;
        get diagnostics v_changed=row_count;
      elsif p_kind='reviews' and p_action in ('show','hide') then
        update public.reviews set visible=(p_action='show') where id=v_uuid;
        get diagnostics v_changed=row_count;
      else raise exception 'Unsupported action';
      end if;
      if v_changed<>1 then raise exception 'Record not found or unavailable'; end if;
      v_result:=v_result||jsonb_build_array(jsonb_build_object('id',v_id,'ok',true,'paths',v_paths));
    exception when foreign_key_violation then
      v_result:=v_result||jsonb_build_array(jsonb_build_object('id',v_id,'ok',false,'error','Record is referenced by other records; remove or move dependencies first'));
    when invalid_text_representation then
      v_result:=v_result||jsonb_build_array(jsonb_build_object('id',v_id,'ok',false,'error','Invalid record'));
    when raise_exception then
      v_result:=v_result||jsonb_build_array(jsonb_build_object('id',v_id,'ok',false,'error',SQLERRM));
    when others then
      v_result:=v_result||jsonb_build_array(jsonb_build_object('id',v_id,'ok',false,'error','Unable to complete action'));
    end;
  end loop;
  return v_result;
end $$;
revoke all on function public.admin_manage_records(text,text,text[]) from public,anon,authenticated;
grant execute on function public.admin_manage_records(text,text,text[]) to authenticated;
commit;
