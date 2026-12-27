CREATE TABLE private.daily_exercise_visitor_token_rate_limits (
  scope text NOT NULL CHECK (scope IN ('ip_hour','ip_day','device_hour','device_day')),
  key_hash text NOT NULL CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL,
  hit_count integer NOT NULL CHECK (hit_count >= 1),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, key_hash)
);

ALTER TABLE private.daily_exercise_visitor_token_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.daily_exercise_visitor_token_rate_limits FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.consume_daily_exercise_visitor_token_rate_limit(
  p_ip_hash text,
  p_device_hash text
)
RETURNS TABLE (
  allowed boolean,
  hits_ip_hour integer,
  hits_ip_day integer,
  hits_device_hour integer,
  hits_device_day integer,
  retry_after_seconds integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_scope text;
  v_key text;
  v_window integer;
  v_limit integer;
  v_start timestamptz;
  v_hits integer;
  v_allowed boolean := true;
  v_retry integer := 0;
  v_ip_hour integer := 0;
  v_ip_day integer := 0;
  v_device_hour integer := 0;
  v_device_day integer := 0;
BEGIN
  IF p_ip_hash IS NULL OR p_ip_hash !~ '^[0-9a-f]{64}$'
     OR p_device_hash IS NULL OR p_device_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'invalid_visitor_rate_limit_key' USING errcode = '22023';
  END IF;

  FOR v_scope, v_key, v_window, v_limit IN
    SELECT * FROM (VALUES
      ('ip_hour', p_ip_hash, 3600, 100),
      ('ip_day', p_ip_hash, 86400, 500),
      ('device_hour', p_device_hash, 3600, 10),
      ('device_day', p_device_hash, 86400, 30)
    ) AS limits(scope, key_hash, window_seconds, limit_count)
  LOOP
    v_start := to_timestamp(floor(extract(epoch FROM v_now) / v_window) * v_window);

    INSERT INTO private.daily_exercise_visitor_token_rate_limits
      (scope, key_hash, window_started_at, hit_count, updated_at)
    VALUES (v_scope, v_key, v_start, 1, v_now)
    ON CONFLICT (scope, key_hash) DO UPDATE
      SET window_started_at = CASE
            WHEN private.daily_exercise_visitor_token_rate_limits.window_started_at
                 + make_interval(secs => v_window) <= v_now
            THEN EXCLUDED.window_started_at
            ELSE private.daily_exercise_visitor_token_rate_limits.window_started_at
          END,
          hit_count = CASE
            WHEN private.daily_exercise_visitor_token_rate_limits.window_started_at
                 + make_interval(secs => v_window) <= v_now
            THEN 1
            ELSE private.daily_exercise_visitor_token_rate_limits.hit_count + 1
          END,
          updated_at = v_now
    RETURNING window_started_at, hit_count INTO v_start, v_hits;

    IF v_scope = 'ip_hour' THEN v_ip_hour := v_hits; END IF;
    IF v_scope = 'ip_day' THEN v_ip_day := v_hits; END IF;
    IF v_scope = 'device_hour' THEN v_device_hour := v_hits; END IF;
    IF v_scope = 'device_day' THEN v_device_day := v_hits; END IF;

    IF v_hits > v_limit THEN
      v_allowed := false;
      v_retry := greatest(
        v_retry,
        ceil(extract(epoch FROM (v_start + make_interval(secs => v_window) - v_now)))::integer
      );
    END IF;
  END LOOP;

  RETURN QUERY SELECT v_allowed, v_ip_hour, v_ip_day, v_device_hour, v_device_day, v_retry;
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_daily_exercise_visitor_token_rate_limit(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_daily_exercise_visitor_token_rate_limit(text, text)
  TO service_role;