-- DB07: bounded OAuth cleanup and non-destructive health reporting.
-- No cron extension, queue deletion, payment changes or storage deletion.
BEGIN;

CREATE OR REPLACE FUNCTION public.run_database_maintenance(p_apply boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    cutoff timestamptz := now();
    eligible bigint;
    deleted bigint := 0;
    remaining bigint;
BEGIN
    IF p_apply IS NULL THEN
        RAISE EXCEPTION 'Explicit maintenance mode required' USING ERRCODE = '22023';
    END IF;
    IF p_apply AND NOT pg_try_advisory_xact_lock(41601401::bigint) THEN
        RETURN jsonb_build_object('status','busy','mode','apply');
    END IF;

    SELECT count(*) INTO eligible
    FROM public.discord_oauth_states WHERE expires_at < cutoff;

    IF p_apply THEN
        -- OAuth callbacks reject expired states. Keep a hard limit and skip
        -- rows locked by another transaction. No other table is modified.
        WITH batch AS (
            SELECT state_hash FROM public.discord_oauth_states
            WHERE expires_at < cutoff
            ORDER BY expires_at, state_hash
            LIMIT 500
            FOR UPDATE SKIP LOCKED
        )
        DELETE FROM public.discord_oauth_states s
        USING batch b
        WHERE s.state_hash = b.state_hash AND s.expires_at < cutoff;
        GET DIAGNOSTICS deleted = ROW_COUNT;
    END IF;

    SELECT count(*) INTO remaining
    FROM public.discord_oauth_states WHERE expires_at < cutoff;

    RETURN jsonb_build_object(
        'status','ok',
        'mode',CASE WHEN p_apply THEN 'apply' ELSE 'preview' END,
        'oauth',jsonb_build_object(
            'expired_before',eligible,'deleted',deleted,'expired_remaining',remaining
        ),
        'queues',jsonb_build_object(
            'notification',coalesce((
                SELECT jsonb_object_agg(q.status,q.total)
                FROM (SELECT status,count(*) AS total
                      FROM public.discord_notification_queue GROUP BY status) q
            ),'{}'::jsonb),
            'dm',coalesce((
                SELECT jsonb_object_agg(q.status,q.total)
                FROM (SELECT status,count(*) AS total
                      FROM public.discord_dm_queue GROUP BY status) q
            ),'{}'::jsonb),
            'ticket_outbox',coalesce((
                SELECT jsonb_object_agg(q.state,q.total)
                FROM (SELECT state,count(*) AS total
                      FROM public.discord_ticket_outbox GROUP BY state) q
            ),'{}'::jsonb)
        ),
        'analytics',jsonb_build_object(
            'events', (SELECT count(*) FROM public.store_analytics),
            'older_than_366_days', (
                SELECT count(*) FROM public.store_analytics
                WHERE created_at < cutoff - interval '366 days'
            )
        )
    );
END;
$$;

REVOKE ALL ON FUNCTION public.run_database_maintenance(boolean)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.run_database_maintenance(boolean) TO service_role;

COMMIT;
