create function public.assign_property_expense(
  p_source uuid, p_target uuid, p_month date, p_raw_id uuid, p_recorded_id uuid,
  p_category text, p_description text, p_note text
) returns setof uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  entry public.real_estate_property_transactions%rowtype;
  saved_count integer;
  bank public.real_estate_raw_bank_transactions%rowtype;
begin
  if p_source is null or p_target is null or p_source = p_target or p_month is null then
    raise exception 'Select two different properties and a review month.';
  end if;

  if not exists (select 1 from public.real_estate_properties where asset_id = p_target) then
    raise exception 'Select an existing target property.';
  end if;

  if p_recorded_id is not null then
    select * into strict entry from public.real_estate_property_transactions
      where id = p_recorded_id and asset_id = p_source;
  else
    select * into strict bank from public.real_estate_raw_bank_transactions where id = p_raw_id;
    if not exists (
      select 1 from public.real_estate_bank_connections c where c.asset_id = p_source
        and c.account_id = bank.provider_account_id and c.provider = bank.provider
        and coalesce(nullif(trim(c.provider_item_id), ''), 'legacy:' || c.account_id) = bank.provider_item_id
    ) then
      raise exception 'This bank transaction does not belong to the source account.';
    end if;
    entry.raw_bank_transaction_id := bank.id;
    entry.bank_connection_id := bank.bank_connection_id;
    entry.provider := bank.provider;
    entry.account_id := bank.provider_account_id;
    entry.provider_transaction_id := bank.provider_transaction_id;
    entry.account_name := bank.account_name;
    entry.posted_at := bank.posted_at;
    entry.direction := bank.direction;
    entry.amount := bank.amount;
    entry.description := bank.description;
    entry.original_description := bank.description;
    entry.memo := bank.memo;
  end if;

  if entry.direction <> 'debit' or date_trunc('month', entry.posted_at)::date <> p_month then
    raise exception 'Select a debit posted in the review month.';
  end if;
  -- Serialize assignments for legacy rows as well as rows with a raw bank ID.
  perform pg_advisory_xact_lock(hashtextextended(
    jsonb_build_array(entry.provider, entry.account_id, entry.provider_transaction_id)::text, 0));
  if exists (
    select 1 from public.real_estate_monthly_reviews
    where asset_id in (p_source, p_target) and review_month = p_month and closed_at is not null
  ) then
    raise exception 'Reopen this monthly review before changing transactions.';
  end if;
  if exists (
    select 1 from public.real_estate_property_transactions t
    where t.provider = entry.provider and t.account_id = entry.account_id
      and t.provider_transaction_id = entry.provider_transaction_id
      and t.raw_bank_transaction_id is not distinct from entry.raw_bank_transaction_id
      and t.classification in ('expense', 'rental_income') and t.asset_id <> p_target
  ) then
    raise exception 'This bank transaction is already recorded for another property.';
  end if;

  -- The target claim and source decision must succeed in the same transaction.
  insert into public.real_estate_property_transactions as ledger
    (asset_id, raw_bank_transaction_id, bank_connection_id, provider, account_id, provider_transaction_id,
     account_name, posted_at, direction, amount, description, original_description, memo, classification, category, note)
  select asset, entry.raw_bank_transaction_id, entry.bank_connection_id, entry.provider, entry.account_id,
    entry.provider_transaction_id, entry.account_name, entry.posted_at, entry.direction, entry.amount,
    coalesce(nullif(p_description, ''), entry.description), entry.original_description, entry.memo,
    case when asset = p_target then 'expense' else 'ignored' end,
    case when asset = p_target then p_category end, case when asset = p_target then p_note end
  from (values (p_target), (p_source)) as properties(asset)
  on conflict (asset_id, provider, account_id, provider_transaction_id) do update set
    classification = excluded.classification,
    category = case when ledger.classification = 'expense' then ledger.category else excluded.category end,
    note = case when ledger.classification = 'expense' then ledger.note else excluded.note end,
    description = case when ledger.classification = 'expense' then ledger.description else excluded.description end,
    updated_at = now()
  where ledger.raw_bank_transaction_id is not distinct from excluded.raw_bank_transaction_id
    and (ledger.asset_id = p_target or ledger.classification is distinct from 'expense');
  -- A provider ID collision with a different raw ID must roll back both decisions.
  get diagnostics saved_count = row_count;
  if saved_count <> 2 then
    raise exception 'The bank transaction identity changed. Refresh the review.';
  end if;
  return query
    update public.real_estate_property_transactions t set classification = 'ignored', category = null,
      note = null, description = coalesce(nullif(p_description, ''), entry.description), updated_at = now()
    where t.raw_bank_transaction_id = entry.raw_bank_transaction_id and t.classification is null
      and t.direction = 'debit' and t.asset_id not in (p_source, p_target)
      and not exists (
        select 1 from public.real_estate_monthly_reviews m
        where m.asset_id = t.asset_id and m.review_month = p_month and m.closed_at is not null
      )
    returning t.asset_id;
  return next p_source;
  return next p_target;
end;
$$;

revoke all on function public.assign_property_expense(uuid, uuid, date, uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.assign_property_expense(uuid, uuid, date, uuid, uuid, text, text, text) to service_role;
