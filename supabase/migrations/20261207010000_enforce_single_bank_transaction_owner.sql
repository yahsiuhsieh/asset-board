create unique index real_estate_property_transactions_raw_claim_unique
  on public.real_estate_property_transactions (raw_bank_transaction_id)
  where raw_bank_transaction_id is not null
    and classification in ('rental_income', 'expense');
