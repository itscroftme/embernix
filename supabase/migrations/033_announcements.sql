-- Website and client-dashboard announcements. Apply after 032_payment_reliability.
-- No changes to orders, entitlement data, notifications or Discord delivery.
begin;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  revision uuid not null default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  placement text not null check (placement in ('website','dashboard','both')),
  appearance text not null default 'brand' check (appearance in ('brand','neutral','success','info','warning','critical')),
  audience text not null default 'everyone' check (audience in ('everyone','guests','registered','customers','owners')),
  target_product_id uuid references public.products(id) on delete restrict,
  action_text text,
  action_url text,
  show_icon boolean not null default true,
  dismissible boolean not null default true,
  priority integer not null default 0 check (priority between 0 and 100),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((audience = 'owners') = (target_product_id is not null)),
  check (audience <> 'guests' or placement = 'website'),
  check (placement = 'dashboard' or char_length(btrim(message)) <= 240),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check ((action_text is null and action_url is null) or (
    action_text is not null and action_url is not null and
    char_length(btrim(action_text)) between 1 and 60 and
    char_length(action_url) between 1 and 2048 and
    action_url !~ '[[:space:][:cntrl:]]' and position(chr(92) in action_url) = 0 and
    ((left(action_url,1) = '/' and left(action_url,2) <> '//') or
      action_url ~ '^https://[^/?#@]+([/?#]|$)')
  ))
);

create index announcements_visibility_idx on public.announcements(priority desc, created_at desc, id)
  where status = 'published';

create table public.announcement_dismissals (
  user_id uuid not null references auth.users(id) on delete cascade,
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  revision uuid not null,
  placement text not null check (placement in ('website','dashboard')),
  dismissed_at timestamptz not null default now(),
  primary key (user_id, announcement_id, revision, placement)
);
alter table public.announcements enable row level security;
alter table public.announcement_dismissals enable row level security;
revoke all on public.announcements, public.announcement_dismissals from public, anon, authenticated;
grant select, insert, update on public.announcements to authenticated;
create policy announcement_admin on public.announcements for all to authenticated
  using (public.is_admin() and public.account_allowed(auth.uid()))
  with check (public.is_admin() and public.account_allowed(auth.uid()));

-- Revision changes invalidate old dismissals and guard against stale admin edits.
create function public.bump_announcement_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.id := old.id;
  new.created_at := old.created_at;
  new.revision := old.revision;
  new.updated_at := old.updated_at;
  if new is distinct from old then
    new.revision := gen_random_uuid();
    new.updated_at := now();
  end if;
  return new;
end $$;
revoke all on function public.bump_announcement_revision() from public, anon, authenticated;
create trigger announcement_revision before update on public.announcements
  for each row execute function public.bump_announcement_revision();

-- Private eligibility helper. Callers cannot supply a different user ID.
create function public.announcement_eligible(a public.announcements, p_placement text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_placement in ('website','dashboard')
    and (a.placement = p_placement or a.placement = 'both')
    and a.status = 'published'
    and (a.starts_at is null or a.starts_at <= now())
    and (a.ends_at is null or a.ends_at > now())
    and (auth.uid() is null or public.account_allowed(auth.uid()))
    and (p_placement <> 'dashboard' or auth.uid() is not null)
    and (
      a.audience = 'everyone'
      or (a.audience = 'guests' and auth.uid() is null)
      or (a.audience = 'registered' and auth.uid() is not null)
      or (a.audience in ('customers','owners') and auth.uid() is not null
        and exists (
          select 1 from public.purchases p
          where p.user_id = auth.uid() and p.active
            and (a.audience = 'customers' or p.product_id = a.target_product_id)
        ))
    )
$$;
revoke all on function public.announcement_eligible(public.announcements,text) from public, anon, authenticated;

-- Public projection deliberately omits targeting and admin fields, and never returns drafts
-- even when called by a logged-in administrator.
create function public.visible_announcements(p_placement text)
returns table (
  id uuid, revision uuid, title text, message text, appearance text,
  action_text text, action_url text, show_icon boolean, dismissible boolean,
  priority integer, ends_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select a.id, a.revision, a.title, a.message, a.appearance, a.action_text,
    a.action_url, a.show_icon, a.dismissible, a.priority, a.ends_at
  from public.announcements a
  where public.announcement_eligible(a,p_placement)
    and (not a.dismissible or not exists (
      select 1 from public.announcement_dismissals d
      where d.user_id = auth.uid() and d.announcement_id = a.id
        and d.revision = a.revision and d.placement = p_placement
    ))
  order by a.priority desc, a.created_at desc, a.id
  limit 50
$$;
revoke all on function public.visible_announcements(text) from public, anon, authenticated;
grant execute on function public.visible_announcements(text) to anon, authenticated;

create function public.dismiss_announcement(p_id uuid, p_revision uuid, p_placement text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.account_allowed(auth.uid()) then return false; end if;
  if not exists (
    select 1 from public.announcements a
    where a.id = p_id and a.revision = p_revision and a.dismissible
      and public.announcement_eligible(a,p_placement)
  ) then return false; end if;
  insert into public.announcement_dismissals(user_id,announcement_id,revision,placement)
    values(auth.uid(),p_id,p_revision,p_placement) on conflict do nothing;
  return true;
end $$;
revoke all on function public.dismiss_announcement(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.dismiss_announcement(uuid,uuid,text) to authenticated;

commit;
