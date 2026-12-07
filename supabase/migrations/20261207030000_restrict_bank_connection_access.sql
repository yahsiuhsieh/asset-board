alter table public.real_estate_bank_connections enable row level security;

revoke all privileges on table public.real_estate_bank_connections
  from public, anon, authenticated;

grant select, insert, update, delete on table public.real_estate_bank_connections
  to service_role;
