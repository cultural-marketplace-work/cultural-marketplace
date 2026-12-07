alter table public.artisans
  add column if not exists product_sample_paths jsonb not null default '[]'::jsonb;
