alter table public.products add column if not exists navigation_links jsonb not null default '[]'::jsonb;
