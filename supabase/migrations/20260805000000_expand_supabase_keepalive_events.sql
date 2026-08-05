alter table public.supabase_keepalive_events
  drop constraint if exists supabase_keepalive_events_slot_check;

alter table public.supabase_keepalive_events
  add constraint supabase_keepalive_events_slot_check check (slot between 1 and 50);

comment on table public.supabase_keepalive_events is
  'Small fixed-size table used by the Vercel cron keepalive job to prevent Supabase inactivity pauses. It stores up to 50 rolling heartbeat rows.';
