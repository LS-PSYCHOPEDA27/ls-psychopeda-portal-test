-- Consolidate admin/candidate SELECT rules to avoid overlapping permissive policies.
drop policy if exists video_library_public_free on public.video_library;
drop policy if exists video_library_candidate_access on public.video_library;
drop policy if exists video_library_admin_read on public.video_library;
create policy video_library_read_authorized on public.video_library for select to anon,authenticated using (
  (is_published and access_level='free' and playback_url is not null and provider<>'unconfigured' and (auth.role()='anon' or (select private.candidate_is_active())))
  or (auth.role()='authenticated' and (select private.is_admin()))
  or (auth.role()='authenticated' and is_published and playback_url is not null and provider<>'unconfigured'
      and access_level in ('partial','full') and formation is not null and (select private.candidate_is_active())
      and ((access_level='partial' and (select private.candidate_access_level_for_formation(formation)) in ('partial','full'))
        or (access_level='full' and (select private.candidate_access_level_for_formation(formation))='full')))
);
drop policy if exists homework_assignment_candidate_read on public.homework_assignments;
drop policy if exists homework_assignment_admin_read on public.homework_assignments;
create policy homework_assignment_read_authorized on public.homework_assignments for select to authenticated using (
  (select private.is_admin())
  or (is_published and (select private.candidate_is_active()) and (select private.candidate_access_level_for_formation(formation)) in ('partial','full'))
);
