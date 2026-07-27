create table if not exists public.supabase_keepalive_events (
  slot smallint primary key check (slot between 1 and 10),
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

comment on table public.supabase_keepalive_events is
  'Small fixed-size table used by the Vercel cron keepalive job to prevent Supabase inactivity pauses.';

alter table public.supabase_keepalive_events enable row level security;

revoke all on table public.supabase_keepalive_events from anon, authenticated;
