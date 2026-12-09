alter table public.payment_adjustment_requests
  add column if not exists resolution_reference text,
  add column if not exists resolution_note text;
