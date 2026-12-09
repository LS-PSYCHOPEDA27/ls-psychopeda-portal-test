alter table public.diagnostic_requests
  add column if not exists lead_source_first text,
  add column if not exists lead_source_last text,
  add column if not exists lead_source_detail text,
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists campaign_code text;
