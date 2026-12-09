-- TRACE D’AUDIT — SQL DÉJÀ APPLIQUÉ EN TEST le 2026-12-09.
-- Les trois avertissements multiple_permissive_policies ont disparu après contrôle du linter.
-- Ne pas rejouer aveuglément : ce fichier documente les policies actives.

BEGIN;
DROP POLICY announcements_admin_read ON public.announcements;
DROP POLICY announcements_candidate_read ON public.announcements;
DROP POLICY announcements_public_read ON public.announcements;
CREATE POLICY announcements_authenticated_read ON public.announcements
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (is_published AND audience='candidates' AND publish_at<=now()
        AND (expires_at IS NULL OR expires_at>now())
        AND (SELECT private.candidate_is_active()))
    OR (is_published AND audience='all' AND publish_at<=now()
        AND (expires_at IS NULL OR expires_at>now()))
  );
CREATE POLICY announcements_anon_public_read ON public.announcements
  FOR SELECT TO anon
  USING (is_published AND audience='all' AND publish_at<=now()
         AND (expires_at IS NULL OR expires_at>now()));

DROP POLICY courses_admin_read ON public.courses;
DROP POLICY courses_select_published_by_formation ON public.courses;
CREATE POLICY courses_authenticated_read ON public.courses
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      is_published AND formation IS NOT NULL
      AND (SELECT private.candidate_is_active())
      AND (
        (access_level='free' AND EXISTS (
          SELECT 1 FROM public.inscriptions i
          WHERE i.user_id=(SELECT auth.uid()) AND i.status='approved'
            AND (COALESCE(i.registration_fee,0)=0 OR EXISTS (
              SELECT 1 FROM public.payments rp
              WHERE rp.inscription_id=i.id AND rp.user_id=(SELECT auth.uid())
                AND rp.payment_type='inscription' AND rp.status='confirmed'))
            AND lower(btrim(i.formation))=lower(btrim(courses.formation))))
        OR (access_level='partial' AND
          (SELECT private.candidate_access_level_for_formation(courses.formation))=ANY(ARRAY['partial','full']))
        OR (access_level='full' AND
          (SELECT private.candidate_access_level_for_formation(courses.formation))='full')
      )
    )
  );

DROP POLICY lessons_admin_read ON public.lessons;
DROP POLICY lessons_candidate_read ON public.lessons;
CREATE POLICY lessons_authenticated_read ON public.lessons
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_admin())
    OR (
      is_published AND (SELECT private.candidate_is_active())
      AND EXISTS (
        SELECT 1 FROM public.courses c
        WHERE c.id=lessons.course_id AND c.is_published AND c.formation IS NOT NULL
          AND (
            (lessons.access_level='free' AND EXISTS (
              SELECT 1 FROM public.inscriptions i
              WHERE i.user_id=(SELECT auth.uid()) AND i.status='approved'
                AND (COALESCE(i.registration_fee,0)=0 OR EXISTS (
                  SELECT 1 FROM public.payments rp
                  WHERE rp.inscription_id=i.id AND rp.user_id=(SELECT auth.uid())
                    AND rp.payment_type='inscription' AND rp.status='confirmed'))
                AND lower(btrim(i.formation))=lower(btrim(c.formation))))
            OR (lessons.access_level='partial' AND
              (SELECT private.candidate_access_level_for_formation(c.formation))=ANY(ARRAY['partial','full']))
            OR (lessons.access_level='full' AND
              (SELECT private.candidate_access_level_for_formation(c.formation))='full')
          )
      )
    )
  );
COMMIT;
