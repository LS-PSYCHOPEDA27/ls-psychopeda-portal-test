-- PROPOSITION SEPAREE — NE PAS EXECUTER SANS VALIDATION DE LA DIRECTION.
-- Constat : les politiques actuelles courses/lessons accordent l'accès si la somme
-- des paiements tuition confirmés atteint 10 000 F CFA. Le cahier exige le paiement
-- intégral du montant dû. Le schéma inscriptions ne porte pas actuellement de montant dû.
-- Cette proposition ajoute un montant attendu par dossier, à renseigner/valider par la Direction.

begin;

alter table public.inscriptions
  add column if not exists tuition_total_due numeric(12,2)
  check (tuition_total_due is null or tuition_total_due > 0);

drop policy if exists courses_read_paid_candidates_or_admin on public.courses;
create policy courses_read_paid_candidates_or_admin
  on public.courses
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      is_published
      and exists (
        select 1
        from public.inscriptions i
        where i.user_id = (select auth.uid())
          and i.status = 'approved'
          and i.tuition_total_due is not null
          and i.tuition_total_due > 0
          and coalesce((
            select sum(p.amount)
            from public.payments p
            where p.user_id = i.user_id
              and p.payment_type = 'tuition'
              and p.status = 'confirmed'
          ), 0) >= i.tuition_total_due
      )
    )
  );

drop policy if exists lessons_read_paid_candidates_or_admin on public.lessons;
create policy lessons_read_paid_candidates_or_admin
  on public.lessons
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      exists (
        select 1 from public.courses c
        where c.id = lessons.course_id and c.is_published
      )
      and exists (
        select 1
        from public.inscriptions i
        where i.user_id = (select auth.uid())
          and i.status = 'approved'
          and i.tuition_total_due is not null
          and i.tuition_total_due > 0
          and coalesce((
            select sum(p.amount)
            from public.payments p
            where p.user_id = i.user_id
              and p.payment_type = 'tuition'
              and p.status = 'confirmed'
          ), 0) >= i.tuition_total_due
      )
    )
  );

commit;
