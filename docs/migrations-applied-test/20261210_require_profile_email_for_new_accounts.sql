create or replace function public.enforce_profile_email()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.email is null or btrim(new.email) = '' or new.email !~* '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]{2,}$' then
    raise exception 'valid_profile_email_required' using errcode = '23514';
  end if;
  new.email := lower(btrim(new.email));
  return new;
end;
$$;

drop trigger if exists profiles_email_required on public.profiles;
create trigger profiles_email_required
before insert or update of email on public.profiles
for each row execute function public.enforce_profile_email();

create or replace function public.sync_profile_email_from_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and (tg_op = 'INSERT' or old.email is distinct from new.email) then
    update public.profiles set email = lower(btrim(new.email)) where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists auth_users_sync_profile_email on auth.users;
create trigger auth_users_sync_profile_email
after insert or update of email on auth.users
for each row execute function public.sync_profile_email_from_auth_user();
