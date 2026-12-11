-- Synchronise automatiquement le profil public lors de la création ou mise à jour d'un compte Auth par e-mail.
-- Périmètre : Supabase LS-PSYCHOPEDA-TEST uniquement.
create or replace function public.handle_new_auth_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, role, display_name, concours, email)
  values (
    new.id,
    'candidate',
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    nullif(btrim(new.raw_user_meta_data ->> 'concours'), ''),
    lower(new.email)
  )
  on conflict (id) do update
  set
    email = excluded.email,
    display_name = coalesce(nullif(public.profiles.display_name, ''), excluded.display_name),
    concours = coalesce(public.profiles.concours, excluded.concours);
  return new;
end;
$$;

revoke all on function public.handle_new_auth_user_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_profile_created on auth.users;
create trigger on_auth_user_profile_created
after insert or update of email, raw_user_meta_data on auth.users
for each row execute function public.handle_new_auth_user_profile();
