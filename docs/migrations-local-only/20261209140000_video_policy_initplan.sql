-- Cache le rôle JWT par requête dans la policy vidéo (optimisation RLS).
drop policy if exists video_library_read_authorized on public.video_library;
create policy video_library_read_authorized on public.video_library for select to anon,authenticated using (
  (is_published and access_level='free' and playback_url is not null and provider<>'unconfigured' and ((select auth.role())='anon' or (select private.candidate_is_active())))
  or ((select auth.role())='authenticated' and (select private.is_admin()))
  or ((select auth.role())='authenticated' and is_published and playback_url is not null and provider<>'unconfigured'
      and access_level in ('partial','full') and formation is not null and (select private.candidate_is_active())
      and ((access_level='partial' and (select private.candidate_access_level_for_formation(formation)) in ('partial','full'))
        or (access_level='full' and (select private.candidate_access_level_for_formation(formation))='full')))
);
