-- Ne présume pas d'un barème sur 20 et autorise les devoirs sans date limite.
alter table public.homework_submissions drop constraint if exists homework_submissions_grade_check;
alter table public.homework_assignments drop constraint if exists homework_assignments_due_at_check;
drop policy if exists homework_submission_candidate_insert on public.homework_submissions;
create policy homework_submission_candidate_insert on public.homework_submissions for insert to authenticated
  with check (user_id=(select auth.uid()) and exists(
    select 1 from public.homework_assignments a where a.id=assignment_id and a.is_published and (a.due_at is null or a.due_at>=now())
  ));
