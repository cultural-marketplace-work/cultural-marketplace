create index if not exists idx_artisans_active_created_at
  on public.artisans (created_at desc)
  include (id, name, email, craft_type, location, verification_status, application_submitted)
  where account_deleted_at is null;
