-- À EXAMINER ET À AUTORISER AVANT APPLICATION.
-- Moteur QCM, OTP visiteurs, quota global de 2 essais et correction différée.
-- Le secret DAILY_EXERCISE_HMAC_SECRET reste exclusivement côté serveur Netlify.

create table if not exists public.daily_exercises(
  id text primary key check(char_length(id) between 1 and 120),
  exercise_date date not null default current_date,
  subject text not null check(subject in ('logique','sgfp','psychopedagogie')),
  title text not null check(char_length(btrim(title)) between 3 and 180),
  question text not null check(char_length(btrim(question)) between 5 and 4000),
  options jsonb not null check(jsonb_typeof(options)='array' and jsonb_array_length(options)=4),
  answer_index smallint not null check(answer_index between 0 and 3),
  explanation text not null check(char_length(btrim(explanation)) between 3 and 5000),
  position integer not null default 0 check(position>=0),
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists daily_exercises_date_subject_idx on public.daily_exercises(exercise_date,subject,position);
alter table public.daily_exercises enable row level security;
revoke all on public.daily_exercises from public,anon,authenticated;
grant all on public.daily_exercises to service_role;
-- Aucune politique SELECT publique : les clés de réponse restent inaccessibles au navigateur.

-- Permet aux comptes visiteurs créés exclusivement par la fonction Netlify service_role
-- de recevoir un OTP sans préinscription. user_metadata ne peut pas activer ce contournement.
create or replace function public.hook_require_candidate_preregistration(event jsonb)
returns jsonb language plpgsql security definer set search_path='pg_catalog','public' as $function$
declare
  v_email text;v_phone text;v_role text;v_match boolean:=false;
begin
  v_email:=nullif(lower(btrim(event->'user'->>'email')),'');
  v_phone:=nullif(regexp_replace(coalesce(event->'user'->>'phone',''),'[^0-9]','','g'),'');
  v_role:=coalesce(event->'user'->'app_metadata'->>'role','');
  if v_role in ('admin','exercise_visitor') then return '{}'::jsonb; end if;
  if v_email is null and v_phone is null then
    return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','Une inscription préalable LS-PSYCHOPEDA est obligatoire avant la création du compte.'));
  end if;
  select exists(select 1 from public.candidate_service_requests r
    where r.service_type='registration' and r.request_status in ('received','in_review','completed')
    and ((v_email is not null and lower(btrim(coalesce(r.email,'')))=v_email) or (v_phone is not null and regexp_replace(coalesce(r.phone,''),'[^0-9]','','g')=v_phone))
    and (v_email is null or lower(btrim(coalesce(r.email,'')))=v_email)
    and (v_phone is null or regexp_replace(coalesce(r.phone,''),'[^0-9]','','g')=v_phone)
  ) into v_match;
  if not v_match then return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','Aucune inscription préalable correspondante n’a été trouvée. Contactez LS-PSYCHOPEDA.')); end if;
  return '{}'::jsonb;
end;$function$;
revoke all on function public.hook_require_candidate_preregistration(jsonb) from public,anon,authenticated;
grant execute on function public.hook_require_candidate_preregistration(jsonb) to supabase_auth_admin;

create or replace function private.submit_daily_exercise_answer(
  p_visitor_key_hash text,p_exercise_id text,p_request_id uuid,p_selected_index smallint,
  p_answer_index smallint,p_is_correct boolean,p_correction_available_at timestamptz
) returns jsonb language plpgsql security definer set search_path='' as $function$
declare v_quota jsonb;v_existing private.daily_exercise_submissions%rowtype;
begin
  if p_selected_index not between 0 and 3 or p_answer_index not between 0 and 3 or p_correction_available_at<=clock_timestamp() then
    raise exception 'invalid_exercise_submission' using errcode='22023';
  end if;
  v_quota:=private.consume_daily_exercise_attempt(p_visitor_key_hash,p_exercise_id,p_request_id);
  if v_quota->>'status'='accepted' then
    insert into private.daily_exercise_submissions(request_id,visitor_key_hash,exercise_id,selected_index,answer_index,is_correct,correction_available_at)
    values(p_request_id,p_visitor_key_hash,p_exercise_id,p_selected_index,p_answer_index,p_is_correct,p_correction_available_at);
    return v_quota||jsonb_build_object('correction_available_at',p_correction_available_at);
  end if;
  if v_quota->>'status'='duplicate' then
    select * into v_existing from private.daily_exercise_submissions where request_id=p_request_id;
    if found then return v_quota||jsonb_build_object('correction_available_at',v_existing.correction_available_at); end if;
  end if;
  return v_quota;
end;$function$;

create or replace function private.get_daily_exercise_correction(p_visitor_key_hash text,p_exercise_id text)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare v_submission private.daily_exercise_submissions%rowtype;
begin
  if p_visitor_key_hash is null or p_visitor_key_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_visitor_key' using errcode='22023'; end if;
  select * into v_submission from private.daily_exercise_submissions
  where visitor_key_hash=p_visitor_key_hash and exercise_id=p_exercise_id
  order by submitted_at desc limit 1;
  if not found then return jsonb_build_object('status','no_submission'); end if;
  if v_submission.correction_available_at>clock_timestamp() then return jsonb_build_object('status','locked','correction_available_at',v_submission.correction_available_at); end if;
  return jsonb_build_object('status','available','selected_index',v_submission.selected_index,'answer_index',v_submission.answer_index,'is_correct',v_submission.is_correct,'submitted_at',v_submission.submitted_at,'correction_available_at',v_submission.correction_available_at);
end;$function$;

create or replace function private.get_daily_exercise_quota(p_visitor_key_hash text)
returns jsonb language plpgsql stable security definer set search_path='' as $function$
declare v_used smallint;
begin
  if p_visitor_key_hash is null or p_visitor_key_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_visitor_key' using errcode='22023'; end if;
  select attempts_used into v_used from private.daily_exercise_visitor_quota where visitor_key_hash=p_visitor_key_hash;
  v_used:=coalesce(v_used,0);
  return jsonb_build_object('attempts_used',v_used,'attempts_remaining',greatest(0,2-v_used));
end;$function$;

revoke all on function private.submit_daily_exercise_answer(text,text,uuid,smallint,smallint,boolean,timestamptz) from public,anon,authenticated;
revoke all on function private.get_daily_exercise_correction(text,text) from public,anon,authenticated;
revoke all on function private.get_daily_exercise_quota(text) from public,anon,authenticated;
grant execute on function private.submit_daily_exercise_answer(text,text,uuid,smallint,smallint,boolean,timestamptz) to service_role;
grant execute on function private.get_daily_exercise_correction(text,text) to service_role;
grant execute on function private.get_daily_exercise_quota(text) to service_role;

create or replace function public.submit_daily_exercise_answer(p_visitor_key_hash text,p_exercise_id text,p_request_id uuid,p_selected_index smallint,p_answer_index smallint,p_is_correct boolean,p_correction_available_at timestamptz)
returns jsonb language sql security definer set search_path='' as $function$
  select private.submit_daily_exercise_answer(p_visitor_key_hash,p_exercise_id,p_request_id,p_selected_index,p_answer_index,p_is_correct,p_correction_available_at)
$function$;
create or replace function public.get_daily_exercise_correction(p_visitor_key_hash text,p_exercise_id text)
returns jsonb language sql security definer set search_path='' as $function$
  select private.get_daily_exercise_correction(p_visitor_key_hash,p_exercise_id)
$function$;
create or replace function public.get_daily_exercise_quota(p_visitor_key_hash text)
returns jsonb language sql security definer set search_path='' as $function$
  select private.get_daily_exercise_quota(p_visitor_key_hash)
$function$;
revoke all on function public.submit_daily_exercise_answer(text,text,uuid,smallint,smallint,boolean,timestamptz) from public,anon,authenticated;
revoke all on function public.get_daily_exercise_correction(text,text) from public,anon,authenticated;
revoke all on function public.get_daily_exercise_quota(text) from public,anon,authenticated;
grant execute on function public.submit_daily_exercise_answer(text,text,uuid,smallint,smallint,boolean,timestamptz) to service_role;
grant execute on function public.get_daily_exercise_correction(text,text) to service_role;
grant execute on function public.get_daily_exercise_quota(text) to service_role;

create or replace function public.admin_upsert_daily_exercise(
  p_exercise_id text,p_exercise_date date,p_subject text,p_title text,p_question text,p_options jsonb,
  p_answer_index smallint,p_explanation text,p_position integer,p_is_published boolean,p_admin_id uuid
) returns text language plpgsql security definer set search_path='' as $function$
declare v_old jsonb;
begin
  if p_admin_id is null or not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if p_subject not in ('logique','sgfp','psychopedagogie') or p_exercise_id is null or length(p_exercise_id) not between 1 and 120 or char_length(btrim(coalesce(p_title,''))) not between 3 and 180 or char_length(btrim(coalesce(p_question,''))) not between 5 and 4000 or jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<>4 or p_answer_index not between 0 and 3 or char_length(btrim(coalesce(p_explanation,''))) not between 3 and 5000 then raise exception 'invalid_daily_exercise' using errcode='22023'; end if;
  select to_jsonb(e) into v_old from public.daily_exercises e where e.id=p_exercise_id for update;
  insert into public.daily_exercises(id,exercise_date,subject,title,question,options,answer_index,explanation,position,is_published,created_by)
  values(p_exercise_id,coalesce(p_exercise_date,current_date),p_subject,left(btrim(p_title),180),btrim(p_question),p_options,p_answer_index,btrim(p_explanation),greatest(0,coalesce(p_position,0)),coalesce(p_is_published,false),p_admin_id)
  on conflict(id) do update set exercise_date=excluded.exercise_date,subject=excluded.subject,title=excluded.title,question=excluded.question,options=excluded.options,answer_index=excluded.answer_index,explanation=excluded.explanation,position=excluded.position,is_published=excluded.is_published,updated_at=clock_timestamp();
  insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data)
  values('daily_exercises',p_exercise_id,case when v_old is null then 'created' else 'updated' end,p_admin_id,v_old,(select to_jsonb(e) from public.daily_exercises e where e.id=p_exercise_id));
  return p_exercise_id;
end;$function$;
revoke all on function public.admin_upsert_daily_exercise(text,date,text,text,text,jsonb,smallint,text,integer,boolean,uuid) from public,anon,authenticated;
grant execute on function public.admin_upsert_daily_exercise(text,date,text,text,text,jsonb,smallint,text,integer,boolean,uuid) to service_role;

-- Trois premiers QCM rédigés comme brouillons : la Direction pédagogique doit les relire avant publication.
insert into public.daily_exercises(id,exercise_date,subject,title,question,options,answer_index,explanation,position,is_published)
values
(to_char(current_date,'YYYYMMDD')||'-logique-001',current_date,'logique','Suite numérique — progression','Quelle valeur complète la suite : 2 ; 5 ; 11 ; 23 ; … ?', '["35","45","47","49"]'::jsonb,2,'Chaque terme est obtenu en multipliant le précédent par 2 puis en ajoutant 1 : 2×2+1=5 ; 5×2+1=11 ; 11×2+1=23 ; 23×2+1=47.',1,false),
(to_char(current_date,'YYYYMMDD')||'-sgfp-001',current_date,'sgfp','Évaluation professionnelle','Dans une démarche de gestion des ressources humaines, l’évaluation professionnelle sert principalement à :', '["sanctionner automatiquement l’agent","apprécier le travail réalisé et identifier les besoins de progression","remplacer les textes statutaires","supprimer les actions de formation"]'::jsonb,1,'L’évaluation permet d’apprécier les résultats et les compétences, de formuler des objectifs et d’identifier les besoins d’accompagnement. Elle ne constitue pas, à elle seule, une sanction automatique.',1,false),
(to_char(current_date,'YYYYMMDD')||'-psychopedagogie-001',current_date,'psychopedagogie','Étiquetage de l’apprenant','Quel effet l’étiquetage répété d’un élève comme « incapable » risque-t-il principalement de produire ?', '["une amélioration automatique de ses résultats","une neutralité totale dans sa motivation","une intériorisation de l’étiquette et une baisse de confiance","une disparition immédiate de ses difficultés"]'::jsonb,2,'L’étiquetage peut être intériorisé par l’apprenant, fragiliser son sentiment de compétence et favoriser une prophétie autoréalisatrice. L’enseignant doit décrire les difficultés sans réduire l’élève à celles-ci.',1,false)
on conflict(id) do nothing;
