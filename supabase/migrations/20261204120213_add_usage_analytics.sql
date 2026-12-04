create table if not exists public.usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  model text not null,
  success boolean not null,
  duration_ms integer not null check (duration_ms between 0 and 300000),
  created_at timestamptz not null default now()
);

create index if not exists usage_events_created_idx on public.usage_events(created_at desc);
alter table public.usage_events enable row level security;
create policy "Users can log own usage" on public.usage_events for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Admins can inspect usage" on public.usage_events for select to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
