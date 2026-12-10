alter table public.profiles add column if not exists email text;
update public.profiles p set email = lower(u.email)
from auth.users u where u.id = p.id and p.email is null and u.email is not null;
create unique index if not exists profiles_email_lower_uidx
  on public.profiles (lower(email)) where email is not null;

alter table public.diagnostic_requests add column if not exists email text;
alter table public.diagnostic_requests alter column phone drop not null;
create index if not exists diagnostic_requests_email_created_idx
  on public.diagnostic_requests (lower(email), created_at desc) where email is not null;

alter table public.candidate_service_requests add column if not exists email text;
create index if not exists candidate_service_requests_email_created_idx
  on public.candidate_service_requests (lower(email), created_at desc) where email is not null;

alter table public.support_tickets add column if not exists email text;
create index if not exists support_tickets_email_created_idx
  on public.support_tickets (lower(email), created_at desc) where email is not null;
alter table public.support_ticket_messages add column if not exists sender_email text;

create or replace function public.enforce_candidate_email_fields()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_table_name = 'candidate_service_requests' then
    if new.email is null or btrim(new.email) = '' or new.email !~* '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]{2,}$' then
      raise exception 'valid_email_required' using errcode = '23514';
    end if;
    new.email := lower(btrim(new.email));
  elsif tg_table_name = 'diagnostic_requests' then
    if new.email is null or btrim(new.email) = '' or new.email !~* '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]{2,}$' then
      raise exception 'valid_email_required' using errcode = '23514';
    end if;
    new.email := lower(btrim(new.email));
  elsif tg_table_name = 'support_tickets' then
    if new.email is null or btrim(new.email) = '' or new.email !~* '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]{2,}$' then
      raise exception 'valid_email_required' using errcode = '23514';
    end if;
    new.email := lower(btrim(new.email));
  elsif tg_table_name = 'support_ticket_messages' and new.sender_role = 'candidate' then
    if new.sender_email is null or btrim(new.sender_email) = '' or new.sender_email !~* '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]{2,}$' then
      raise exception 'valid_sender_email_required' using errcode = '23514';
    end if;
    new.sender_email := lower(btrim(new.sender_email));
  end if;
  return new;
end;
$$;

drop trigger if exists candidate_service_requests_email_required on public.candidate_service_requests;
create trigger candidate_service_requests_email_required
before insert or update of email on public.candidate_service_requests
for each row execute function public.enforce_candidate_email_fields();

drop trigger if exists diagnostic_requests_email_required on public.diagnostic_requests;
create trigger diagnostic_requests_email_required
before insert or update of email on public.diagnostic_requests
for each row execute function public.enforce_candidate_email_fields();

drop trigger if exists support_tickets_email_required on public.support_tickets;
create trigger support_tickets_email_required
before insert or update of email on public.support_tickets
for each row execute function public.enforce_candidate_email_fields();

drop trigger if exists support_ticket_messages_email_required on public.support_ticket_messages;
create trigger support_ticket_messages_email_required
before insert or update of sender_email on public.support_ticket_messages
for each row execute function public.enforce_candidate_email_fields();
