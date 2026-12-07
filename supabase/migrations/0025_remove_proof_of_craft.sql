alter table public.artisans
  drop column if exists proof_of_craft_path;

alter table public.artisan_verification_results
  drop column if exists proof_of_craft_media_type;
