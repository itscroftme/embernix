alter table public.discord_integration
 add column if not exists client_role_policy text not null default 'shared' check (client_role_policy = 'shared'),
 add column if not exists platform_role_policy text not null default 'shared' check (platform_role_policy in ('shared','exclusive'));
alter table public.discord_product_roles
 add column if not exists role_policy text not null default 'shared' check (role_policy in ('shared','exclusive'));
create or replace function public.discord_clear_roles_on_guild_change()
returns trigger language plpgsql set search_path = '' as $$
begin
 if new.guild_id is distinct from old.guild_id then
  new.client_role_id := null;
  new.platform_role_id := null;
  new.client_role_policy := 'shared';
  new.platform_role_policy := 'shared';
 end if;
 return new;
end;
$$;
