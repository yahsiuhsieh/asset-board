alter table public.assets enable row level security;
alter table public.real_estate_properties enable row level security;
alter table public.real_estate_metric_snapshots enable row level security;
alter table public.real_estate_monthly_reviews enable row level security;
alter table public.real_estate_property_transactions enable row level security;
alter table public.real_estate_raw_bank_transactions enable row level security;
alter table public.real_estate_transaction_rules enable row level security;

revoke all privileges on table
  public.assets,
  public.real_estate_properties,
  public.real_estate_metric_snapshots,
  public.real_estate_monthly_reviews,
  public.real_estate_property_transactions,
  public.real_estate_raw_bank_transactions,
  public.real_estate_transaction_rules
  from public, anon, authenticated;

grant select, insert, update, delete on table
  public.assets,
  public.real_estate_properties,
  public.real_estate_metric_snapshots,
  public.real_estate_monthly_reviews,
  public.real_estate_property_transactions,
  public.real_estate_raw_bank_transactions,
  public.real_estate_transaction_rules
  to service_role;

do $$
begin
  if to_regclass('public.real_estate_expense_items') is not null then
    alter table public.real_estate_expense_items enable row level security;
    revoke all privileges on table public.real_estate_expense_items from public, anon, authenticated;
    grant select, insert, update, delete on table public.real_estate_expense_items to service_role;
  end if;
end
$$;
