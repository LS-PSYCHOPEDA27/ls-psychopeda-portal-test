-- À EXAMINER ET À AUTORISER AVANT APPLICATION.
-- Sécurise les documents Premium et permet à l'admin d'accorder l'accès après paiement confirmé.

create unique index if not exists premium_access_user_document_key
  on public.premium_access(user_id, document_id);

create or replace function private.candidate_has_premium_access(p_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.premium_access pa
    where pa.user_id = (select auth.uid())
      and pa.document_id = p_document_id
      and pa.active = true
      and (pa.expires_at is null or pa.expires_at > now())
  );
$function$;
revoke all on function private.candidate_has_premium_access(uuid) from public, anon;
grant execute on function private.candidate_has_premium_access(uuid) to authenticated;

drop policy if exists documents_select_by_access on public.documents;
create policy documents_select_by_access on public.documents
for select to authenticated
using (
  (select private.is_admin())
  or (
    (select private.candidate_is_active())
    and (
      (is_premium = true and (select private.candidate_has_premium_access(id)))
      or
      (is_premium = false and (
        access_level = 'free'
        or (access_level = 'partial' and (select private.candidate_access_level()) in ('partial','full'))
        or (access_level = 'full' and (select private.candidate_access_level()) = 'full')
      ))
    )
  )
);

create or replace function public.admin_grant_premium_access(
  p_payment_id uuid,
  p_document_id uuid,
  p_admin_id uuid,
  p_expires_at timestamptz default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_payment public.payments%rowtype;
  v_document public.documents%rowtype;
  v_old jsonb;
begin
  if p_admin_id is null or not exists (select 1 from public.profiles where id=p_admin_id and role='admin') then
    raise exception 'admin_required' using errcode='42501';
  end if;
  select * into v_payment from public.payments where id=p_payment_id for update;
  if not found then raise exception 'payment_not_found' using errcode='P0002'; end if;
  if v_payment.status <> 'confirmed' then raise exception 'payment_not_confirmed' using errcode='55000'; end if;
  if v_payment.service_code not in ('coffre_fort','guides_premium') then raise exception 'payment_not_premium' using errcode='22023'; end if;
  select * into v_document from public.documents where id=p_document_id for update;
  if not found or v_document.is_premium is not true then raise exception 'premium_document_not_found' using errcode='P0002'; end if;

  select to_jsonb(pa) into v_old from public.premium_access pa
  where pa.user_id=v_payment.user_id and pa.document_id=p_document_id;
  insert into public.premium_access(user_id,document_id,active,expires_at)
  values(v_payment.user_id,p_document_id,true,p_expires_at)
  on conflict(user_id,document_id) do update set active=true,expires_at=excluded.expires_at;

  insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data)
  values('premium_access',v_payment.user_id::text||':'||p_document_id::text,'grant',p_admin_id,v_old,
    (select to_jsonb(pa) from public.premium_access pa where pa.user_id=v_payment.user_id and pa.document_id=p_document_id));
  return true;
end;
$function$;
revoke all on function public.admin_grant_premium_access(uuid,uuid,uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.admin_grant_premium_access(uuid,uuid,uuid,timestamptz) to service_role;
