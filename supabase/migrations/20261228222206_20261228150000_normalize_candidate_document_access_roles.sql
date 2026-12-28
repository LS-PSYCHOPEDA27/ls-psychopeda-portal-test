-- LS-PSYCHOPEDA TEST only
-- Normalize candidate role checks across the document and content access helpers.
-- This migration preserves the existing payment thresholds and entitlement rules.

CREATE OR REPLACE FUNCTION private.candidate_can_access_content_level(p_access_level text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles pr
    JOIN public.inscriptions i ON i.user_id = pr.id AND i.status = 'approved'
    WHERE pr.id = (SELECT auth.uid())
      AND private.has_profile_role(pr.id, 'candidate')
      AND pr.access_mode = 'active'
      AND (
        COALESCE(i.registration_fee, 0) = 0
        OR EXISTS (
          SELECT 1
          FROM public.payments rp
          WHERE rp.inscription_id = i.id
            AND rp.user_id = pr.id
            AND rp.payment_type = 'inscription'
            AND rp.status = 'confirmed'
            AND rp.verified_at IS NOT NULL
        )
      )
      AND CASE lower(COALESCE(p_access_level, ''))
        WHEN 'free' THEN true
        WHEN 'partial' THEN EXISTS (
          SELECT 1
          FROM public.payments p
          WHERE p.inscription_id = i.id
            AND p.user_id = pr.id
            AND p.payment_type IN ('tuition', 'scolarite')
            AND p.status = 'confirmed'
            AND p.verified_at IS NOT NULL
          GROUP BY p.user_id
          HAVING SUM(p.amount) >= 10000
        )
        WHEN 'full' THEN EXISTS (
          SELECT 1
          FROM public.payments p
          WHERE p.inscription_id = i.id
            AND p.user_id = pr.id
            AND p.payment_type IN ('tuition', 'scolarite')
            AND p.status = 'confirmed'
            AND p.verified_at IS NOT NULL
          GROUP BY p.user_id
          HAVING SUM(p.amount) >= 20000
        )
        ELSE false
      END
  );
$function$;

CREATE OR REPLACE FUNCTION private.candidate_can_access_document(p_document_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.documents d
    JOIN public.profiles pr ON pr.id = (SELECT auth.uid())
    WHERE d.id = p_document_id
      AND private.has_profile_role(pr.id, 'candidate')
      AND pr.access_mode = 'active'
      AND (
        (
          d.is_premium IS TRUE
          AND EXISTS (
            SELECT 1
            FROM public.premium_access pa
            WHERE pa.user_id = pr.id
              AND pa.document_id = d.id
              AND pa.active
              AND (pa.expires_at IS NULL OR pa.expires_at > now())
          )
        )
        OR
        (
          d.is_premium IS FALSE
          AND (
            (
              d.course_id IS NOT NULL
              AND EXISTS (
                SELECT 1
                FROM public.courses c
                WHERE c.id = d.course_id
                  AND c.is_published
                  AND c.formation IS NOT NULL
                  AND EXISTS (
                    SELECT 1
                    FROM public.inscriptions i
                    WHERE i.user_id = pr.id
                      AND i.status = 'approved'
                      AND lower(btrim(i.formation)) = lower(btrim(c.formation))
                      AND (
                        COALESCE(i.registration_fee, 0) = 0
                        OR EXISTS (
                          SELECT 1
                          FROM public.payments rp
                          WHERE rp.inscription_id = i.id
                            AND rp.user_id = pr.id
                            AND rp.payment_type = 'inscription'
                            AND rp.status = 'confirmed'
                            AND rp.verified_at IS NOT NULL
                        )
                      )
                  )
                  AND CASE lower(COALESCE(d.access_level, ''))
                    WHEN 'free' THEN true
                    WHEN 'partial' THEN private.candidate_access_level_for_formation(c.formation) IN ('partial', 'full')
                    WHEN 'full' THEN private.candidate_access_level_for_formation(c.formation) = 'full'
                    ELSE false
                  END
              )
            )
            OR
            (
              d.course_id IS NULL
              AND d.access_level = 'free'
              AND EXISTS (
                SELECT 1
                FROM public.inscriptions i
                WHERE i.user_id = pr.id
                  AND i.status = 'approved'
                  AND (
                    COALESCE(i.registration_fee, 0) = 0
                    OR EXISTS (
                      SELECT 1
                      FROM public.payments rp
                      WHERE rp.inscription_id = i.id
                        AND rp.user_id = pr.id
                        AND rp.payment_type = 'inscription'
                        AND rp.status = 'confirmed'
                        AND rp.verified_at IS NOT NULL
                    )
                  )
              )
            )
          )
        )
      )
  );
$function$;
