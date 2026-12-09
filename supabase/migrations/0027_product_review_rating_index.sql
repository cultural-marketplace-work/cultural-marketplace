create index if not exists idx_order_items_review_product
  on public.order_items (product_id) include (review_rating)
  where review_rating is not null;
