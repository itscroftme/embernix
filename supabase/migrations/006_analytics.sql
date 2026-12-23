create table public.store_analytics (
 id uuid primary key, visitor uuid not null, event text not null check(event in ('page','product','category','checkout','paid')), path text not null check(length(path)<=200), created_at timestamptz not null default now()
);
create index store_analytics_date on public.store_analytics(created_at);
alter table public.store_analytics enable row level security;
revoke all on public.store_analytics from anon,authenticated;
grant select on public.store_analytics to authenticated;
create policy analytics_admin_read on public.store_analytics for select to authenticated using(public.is_admin());
grant insert,select on public.store_analytics to service_role;
