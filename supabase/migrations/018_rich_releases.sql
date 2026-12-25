alter table public.product_releases add column if not exists notes_json jsonb;
create or replace function public.publish_release_rich(p_product uuid,p_version text,p_notes text,p_file text,p_rich jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Admin required'; end if;
 perform public.publish_release(p_product,p_version,p_notes,p_file);
 update public.product_releases set notes_json=p_rich where product_id=p_product and version=p_version;
end$$;
create or replace function public.update_release_rich(p_release uuid,p_notes text,p_rich jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Admin required'; end if;
 perform public.update_release_notes(p_release,p_notes);
 update public.product_releases set notes_json=p_rich where id=p_release;
end$$;
create or replace function public.delete_release(p_release uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Admin required'; end if;
 delete from public.product_releases where id=p_release;
 if not found then raise exception 'Release not found'; end if;
end$$;
revoke all on function public.publish_release_rich(uuid,text,text,text,jsonb),public.update_release_rich(uuid,text,jsonb),public.delete_release(uuid) from public,anon;
grant execute on function public.publish_release_rich(uuid,text,text,text,jsonb),public.update_release_rich(uuid,text,jsonb),public.delete_release(uuid) to authenticated;
