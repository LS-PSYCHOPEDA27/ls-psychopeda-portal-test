-- Ajoute la description initiale du ticket afin que la création reste atomique côté API.
alter table public.support_tickets
  add column if not exists description text not null default '';
alter table public.support_tickets
  drop constraint if exists support_tickets_description_length;
alter table public.support_tickets
  add constraint support_tickets_description_length check (char_length(btrim(description)) between 5 and 5000);
