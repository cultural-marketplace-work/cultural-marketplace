alter table public.products
  drop column if exists tutorial_price,
  drop column if exists tutorial_capacity,
  drop column if exists tutorial_fee_type;

update public.products
set tutorial_details = tutorial_details
  - 'minimum_participants'
  - 'cancellation_policy'
  - 'refund_policy'
where tutorial_details is not null
  and jsonb_typeof(tutorial_details) = 'object';
