alter table public.discord_integration
 add column if not exists client_role_id text check (client_role_id ~ '^[0-9]{17,20}$'),
 add column if not exists platform_role_id text check (platform_role_id ~ '^[0-9]{17,20}$');
create or replace function public.discord_clear_roles_on_guild_change()
returns trigger language plpgsql set search_path = '' as $$
begin
 if new.guild_id is distinct from old.guild_id then
  new.client_role_id := null;
  new.platform_role_id := null;
 end if;
 return new;
end;
$$;
drop trigger if exists discord_clear_roles_on_guild_change on public.discord_integration;
create trigger discord_clear_roles_on_guild_change before update on public.discord_integration
for each row execute function public.discord_clear_roles_on_guild_change();
