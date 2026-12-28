-- DB06-B: additive, admin-only aggregation of existing Embernix analytics.
-- After 039_validate_coupon_constraint.sql. No data, checkout or schema columns changed.
BEGIN;

CREATE OR REPLACE FUNCTION public.admin_analytics_report(p_start date, p_end date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    report jsonb;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
    END IF;
    IF p_start IS NULL OR p_end IS NULL OR p_end < p_start
       OR p_end - p_start > 365
       OR p_end > (now() AT TIME ZONE 'UTC')::date THEN
        RAISE EXCEPTION 'Invalid UTC report date range' USING ERRCODE = '22023';
    END IF;

    WITH events AS MATERIALIZED (
        SELECT visitor, event, path, created_at,
               (created_at AT TIME ZONE 'UTC')::date AS day
        FROM public.store_analytics
        WHERE created_at >= (p_start::timestamp AT TIME ZONE 'UTC')
          AND created_at < ((p_end + 1)::timestamp AT TIME ZONE 'UTC')
    ),
    first_checkout AS (
        SELECT visitor, min(created_at) AS first_at
        FROM events WHERE event = 'checkout'
        GROUP BY visitor
    ),
    converted AS (
        SELECT count(DISTINCT e.visitor) AS visitors
        FROM events e
        JOIN first_checkout c ON c.visitor = e.visitor
        WHERE e.event = 'paid' AND e.created_at >= c.first_at
    ),
    totals AS (
        SELECT count(*) AS events,
               count(DISTINCT visitor) AS visitors,
               count(*) FILTER (WHERE event = 'page') AS page_views,
               count(DISTINCT visitor) FILTER (WHERE event = 'product') AS product_viewers,
               count(DISTINCT visitor) FILTER (WHERE event = 'checkout') AS checkout_browsers
        FROM events
    ),
    daily_events AS (
        SELECT day, count(DISTINCT visitor) AS visitors,
               count(*) FILTER (WHERE event = 'page') AS page_views
        FROM events GROUP BY day
    ),
    -- Matches existing paid() predicate: paid, USD, not sandbox.
    -- Uses order creation date, not settlement/refund date.
    paid_daily AS (
        SELECT (created_at AT TIME ZONE 'UTC')::date AS day,
               count(*) AS paid_orders, sum(total_cents)::bigint AS revenue_cents
        FROM public.orders
        WHERE created_at >= (p_start::timestamp AT TIME ZONE 'UTC')
          AND created_at < ((p_end + 1)::timestamp AT TIME ZONE 'UTC')
          AND status = 'paid'
          AND currency = 'USD'
          AND provider_environment IS DISTINCT FROM 'sandbox'
        GROUP BY 1
    ),
    days AS (
        SELECT p_start + i AS day
        FROM generate_series(0, p_end - p_start) AS g(i)
    ),
    daily AS (
        SELECT d.day, coalesce(e.visitors, 0) AS visitors,
               coalesce(e.page_views, 0) AS page_views,
               coalesce(p.paid_orders, 0) AS paid_orders,
               coalesce(p.revenue_cents, 0) AS revenue_cents
        FROM days d
        LEFT JOIN daily_events e USING (day)
        LEFT JOIN paid_daily p USING (day)
    ),
    categories AS (
        SELECT path, count(*) AS views
        FROM events WHERE event = 'category' GROUP BY path
    ),
    products AS (
        SELECT path, count(*) AS views
        FROM events WHERE event = 'product' GROUP BY path
        ORDER BY views DESC, path ASC LIMIT 30
    )
    SELECT jsonb_build_object(
        'start', p_start,
        'end', p_end,
        'totals', jsonb_build_object(
            'events', t.events,
            'visitors', t.visitors,
            'page_views', t.page_views,
            'product_viewers', t.product_viewers,
            'checkout_browsers', t.checkout_browsers,
            'converted_browsers', c.visitors,
            'conversion_percent',
                CASE WHEN t.checkout_browsers > 0 THEN
                    round(100.0 * c.visitors / t.checkout_browsers, 1)
                ELSE NULL END,
            'paid_orders', coalesce((SELECT sum(p.paid_orders) FROM paid_daily p), 0),
            'revenue_cents', coalesce((SELECT sum(p.revenue_cents) FROM paid_daily p), 0)
        ),
        'daily', coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.day) FROM daily d), '[]'::jsonb),
        'categories', coalesce((SELECT jsonb_agg(to_jsonb(k) ORDER BY k.views DESC, k.path) FROM categories k), '[]'::jsonb),
        'products', coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.views DESC, p.path) FROM products p), '[]'::jsonb)
    ) INTO report
    FROM totals t CROSS JOIN converted c;

    RETURN report;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_analytics_report(date, date)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_analytics_report(date, date)
    TO authenticated;

COMMIT;
