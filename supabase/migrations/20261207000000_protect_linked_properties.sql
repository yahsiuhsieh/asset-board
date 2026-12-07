alter table public.real_estate_bank_connections
  drop constraint real_estate_bank_connections_asset_id_fkey,
  add constraint real_estate_bank_connections_asset_id_fkey
    foreign key (asset_id) references public.assets(id) on delete restrict;
