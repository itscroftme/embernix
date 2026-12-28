-- Embernix DB01–DB05 schema cleanup, consolidated 2026-12-27.
-- Apply after 037_independent_support.sql, as postgres on Supabase.
-- Replayable on the audited cleaned schema or the original schema.
-- Does not delete orders, customer licenses, catalog entries or storage files.
-- Additional correction: anonymous product/release RLS must not read purchases.
-- Back up and pause checkout/schema-changing jobs before applying.
BEGIN;

-- DB01: replay the audited client-role grant matrix on the known application
-- tables. Service-role/owner privileges and Supabase-managed schemas are untouched.
REVOKE ALL PRIVILEGES ON TABLE
    public.announcement_dismissals, public.announcements,
    public.blog_post_tags, public.blog_posts, public.blog_tags,
    public.categories, public.coupons, public.discord_accounts,
    public.discord_dm_queue, public.discord_dm_settings, public.discord_integration,
    public.discord_notification_channels, public.discord_notification_queue,
    public.discord_oauth_states, public.discord_product_roles, public.discord_role_grants,
    public.discord_ticket_channels, public.discord_ticket_inbound,
    public.discord_ticket_outbox, public.discord_ticket_panel,
    public.discord_ticket_settings, public.discord_ticket_status_inbound,
    public.kb_articles, public.kb_categories, public.kb_feedback,
    public.notifications, public.order_items, public.orders,
    public.paddle_item_refunds, public.pages, public.payment_environment_config,
    public.payment_events, public.product_releases, public.products,
    public.profiles, public.purchases, public.release_files, public.reviews,
    public.software_addons, public.store_analytics, public.support_ticket_attachments,
    public.support_ticket_messages, public.support_tickets
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
    public.blog_post_tags, public.blog_posts, public.blog_tags, public.categories,
    public.kb_articles, public.kb_categories, public.pages, public.product_releases,
    public.products, public.reviews
TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.blog_post_tags, public.blog_posts, public.blog_tags, public.categories,
    public.coupons, public.discord_product_roles, public.kb_articles,
    public.kb_categories, public.pages, public.product_releases,
    public.products, public.reviews
TO authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE
    public.announcements, public.discord_dm_settings, public.discord_integration,
    public.discord_notification_channels, public.kb_feedback, public.software_addons
TO authenticated;

GRANT SELECT ON TABLE
    public.discord_ticket_settings, public.order_items, public.orders,
    public.profiles, public.purchases, public.release_files, public.store_analytics,
    public.support_ticket_attachments, public.support_ticket_messages, public.support_tickets
TO authenticated;

GRANT SELECT, DELETE ON public.notifications TO authenticated;
GRANT UPDATE (username, avatar_url) ON public.profiles TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;

-- DB01: trigger functions are not directly exposed as RPCs.
DO $$
DECLARE r record;
BEGIN
    FOR r IN
        SELECT n.nspname AS schema_name, p.proname AS function_name,
               pg_get_function_identity_arguments(p.oid) AS arguments
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.prokind = 'f'
          AND p.prorettype = 'pg_catalog.trigger'::regtype
    LOOP
        EXECUTE format(
            'REVOKE EXECUTE ON FUNCTION %I.%I(%s) FROM PUBLIC, anon, authenticated',
            r.schema_name, r.function_name, r.arguments);
    END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION
    public.publish_release(uuid, text, text, text),
    public.send_notification(text, text, text, text, text),
    public.submit_review(uuid, integer, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
    public.publish_release(uuid, text, text, text),
    public.send_notification(text, text, text, text, text),
    public.submit_review(uuid, integer, text)
TO authenticated;

-- Supabase-managed helper can be absent in local test databases.
DO $$
BEGIN
    IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
        REVOKE EXECUTE ON FUNCTION public.rls_auto_enable()
        FROM PUBLIC, anon, authenticated;
    END IF;
END;
$$;

-- DB01: remove redundant coupon policy and consolidate timestamps.
DROP POLICY IF EXISTS coupons_admin_read ON public.coupons;
DROP TRIGGER IF EXISTS pages_updated_at ON public.pages;
CREATE TRIGGER pages_updated_at BEFORE UPDATE ON public.pages
FOR EACH ROW EXECUTE FUNCTION public.content_set_updated_at();
DROP FUNCTION IF EXISTS public.pages_set_updated_at() RESTRICT;

-- Compatibility correction: split public read policies by role.
-- Anonymous storefront access does not reference private purchases.
-- Authenticated users retain existing admin and active-entitlement access.
DROP POLICY IF EXISTS product_read ON public.products;
DROP POLICY IF EXISTS product_read_anon ON public.products;
CREATE POLICY product_read_anon ON public.products
FOR SELECT TO anon USING (published);
CREATE POLICY product_read ON public.products
FOR SELECT TO authenticated USING (
    published OR public.is_admin() OR EXISTS (
        SELECT 1 FROM public.purchases p
        WHERE p.user_id = auth.uid()
          AND p.product_id = products.id
          AND p.active
    )
);

DROP POLICY IF EXISTS release_read ON public.product_releases;
DROP POLICY IF EXISTS release_read_anon ON public.product_releases;
CREATE POLICY release_read_anon ON public.product_releases
FOR SELECT TO anon USING (
    EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = product_releases.product_id AND p.published
    )
);
CREATE POLICY release_read ON public.product_releases
FOR SELECT TO authenticated USING (
    public.is_admin() OR EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = product_releases.product_id AND p.published
    ) OR EXISTS (
        SELECT 1 FROM public.purchases p
        WHERE p.product_id = product_releases.product_id
          AND p.user_id = auth.uid() AND p.active
    )
);

-- DB04-A: obsolete RPC entry points and unused full-text indexes.
DROP FUNCTION IF EXISTS public.discord_ticket_action(text, text, text, text, text) RESTRICT;
DROP FUNCTION IF EXISTS public.discord_ticket_respond(text, text, text, text, text, text, boolean) RESTRICT;
DROP INDEX IF EXISTS public.blog_posts_search_idx RESTRICT;
DROP INDEX IF EXISTS public.kb_articles_search_idx RESTRICT;

-- DB04-B: refuse to destroy any unrecognized product relationship.
-- Fresh installations have no old rows. The audited old installation has only
-- Ather -> Frost. The cleaned live installation does not have this table.
DO $$
DECLARE unexpected boolean;
BEGIN
    IF to_regclass('public.product_addons') IS NOT NULL THEN
        EXECUTE 'LOCK TABLE public.product_addons IN ACCESS EXCLUSIVE MODE';
        EXECUTE $check$
            SELECT EXISTS (
                SELECT 1 FROM public.product_addons
                WHERE product_id IS DISTINCT FROM
                    '4846f576-7044-437c-86ff-8f2dc6b500b4'::uuid
                OR addon_id IS DISTINCT FROM
                    'd74802cf-7167-4578-8eda-f43119f7e4cd'::uuid
            )
        $check$ INTO unexpected;
        IF unexpected THEN
            RAISE EXCEPTION 'Unrecognized legacy product relationships; review before migration';
        END IF;
    END IF;
END;
$$;

-- Remove only the three audited legacy calls from current function bodies.
-- Keep modern software_addons checks, pricing, entitlement and payment logic.
-- CREATE OR REPLACE retains existing function identity, ownership and grants.
DO $$
DECLARE r record; old_definition text; new_definition text;
BEGIN
    FOR r IN SELECT * FROM (VALUES
        ('public.begin_paid_order(uuid,text,text,uuid[],text)',
         'perform public.assert_addon_dependencies(p_user,v_ids);'),
        ('public.claim_free_products(uuid[])',
         'perform public.assert_addon_dependencies(v_user,v_ids);'),
        ('public.quote_cart(uuid[],text)',
         'perform public.assert_addon_dependencies(auth.uid(),v_ids);')
    ) AS targets(signature, legacy_statement)
    LOOP
        old_definition := pg_get_functiondef(r.signature::regprocedure);
        new_definition := replace(old_definition, r.legacy_statement, '');
        IF old_definition <> new_definition THEN
            EXECUTE new_definition;
        ELSIF old_definition ~ '\massert_addon_dependencies\M' THEN
            RAISE EXCEPTION 'Unrecognized legacy call in %', r.signature;
        END IF;
    END LOOP;
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.prokind = 'f'
          AND p.proname <> 'assert_addon_dependencies'
          AND (p.prosrc ~ '\massert_addon_dependencies\M'
               OR p.prosrc ~ '\mproduct_addons\M')
    ) THEN
        RAISE EXCEPTION 'Remaining legacy function references';
    END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.assert_addon_dependencies(uuid, uuid[]) RESTRICT;
DROP TABLE IF EXISTS public.product_addons RESTRICT;

-- DB01: future default grants. The PUBLIC function default is global for postgres.
-- Preserve existing explicit service-role defaults. Do not modify managed roles.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE ALL PRIVILEGES ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

COMMIT;
