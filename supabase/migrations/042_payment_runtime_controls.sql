-- DB10: existing singleton configuration; no new tables, no data deletions.
BEGIN;
ALTER TABLE public.payment_environment_config
 ADD COLUMN active_provider text NOT NULL DEFAULT 'paddle' CHECK (active_provider IN ('paddle','whop')),
 ADD COLUMN checkout_enabled boolean NOT NULL DEFAULT false,
 ADD COLUMN revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
 ADD COLUMN updated_at timestamptz,
 ADD COLUMN updated_by uuid;

-- Only the trusted Next.js server may call this; recheck the verified admin.
CREATE FUNCTION public.set_payment_runtime_controls(
 p_actor uuid,p_environment text,p_provider text,p_enabled boolean,p_expected_revision integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg public.payment_environment_config%ROWTYPE;
BEGIN
 IF p_actor IS NULL OR NOT public.account_allowed(p_actor) OR NOT EXISTS (
  SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id
  WHERE p.id=p_actor AND p.role='admin' AND u.email_confirmed_at IS NOT NULL
 ) THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 IF p_environment IS NULL OR p_environment NOT IN ('sandbox','live')
 OR p_provider IS NULL OR p_provider NOT IN ('paddle','whop')
 OR p_enabled IS NULL OR p_expected_revision IS NULL
 THEN RAISE EXCEPTION 'Invalid configuration' USING ERRCODE='22023'; END IF;

 SELECT * INTO cfg FROM public.payment_environment_config WHERE singleton FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Payment configuration unavailable'; END IF;
 IF cfg.revision IS DISTINCT FROM p_expected_revision THEN
  RAISE EXCEPTION 'Settings changed; reload the page' USING ERRCODE='40001';
 END IF;
 IF cfg.environment IS DISTINCT FROM p_environment AND EXISTS (
  SELECT 1 FROM public.orders WHERE provider IN ('paddle','whop')
 ) THEN RAISE EXCEPTION 'Environment switch blocked by existing payment orders' USING ERRCODE='23514'; END IF;
 -- Existing guard_payment_environment_change trigger remains in force.
 UPDATE public.payment_environment_config SET environment=p_environment,
 active_provider=p_provider,checkout_enabled=p_enabled,revision=revision+1,
 updated_at=now(),updated_by=p_actor WHERE singleton RETURNING * INTO cfg;
 RETURN jsonb_build_object('revision',cfg.revision);
END $$;

-- Atomic settings check before reservation. Owner privileges are needed for
-- the row lock (the service role has SELECT, not UPDATE on the config table).
CREATE FUNCTION public.reserve_configured_payment_checkout(
 p_user uuid,p_provider text,p_environment text,p_products uuid[],p_code text,p_expected_revision integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg public.payment_environment_config%ROWTYPE;
BEGIN
 SELECT * INTO cfg FROM public.payment_environment_config WHERE singleton FOR SHARE;
 IF NOT FOUND OR NOT cfg.checkout_enabled
 OR cfg.environment IS DISTINCT FROM p_environment
 OR cfg.active_provider IS DISTINCT FROM p_provider
 OR cfg.revision IS DISTINCT FROM p_expected_revision THEN
  RAISE EXCEPTION 'Checkout settings changed; refresh and try again' USING ERRCODE='40001';
 END IF;
 RETURN public.reserve_payment_checkout(p_user,p_provider,p_environment,p_products,p_code);
END $$;

REVOKE ALL ON FUNCTION public.set_payment_runtime_controls(uuid,text,text,boolean,integer),
 public.reserve_configured_payment_checkout(uuid,text,text,uuid[],text,integer)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.set_payment_runtime_controls(uuid,text,text,boolean,integer),
 public.reserve_configured_payment_checkout(uuid,text,text,uuid[],text,integer) TO service_role;
-- Prevent old deployments from bypassing the runtime checkout controls.
-- Both functions remain callable internally by the owner/definer wrapper.
REVOKE EXECUTE ON FUNCTION public.reserve_payment_checkout(uuid,text,text,uuid[],text),
 public.begin_paid_order(uuid,text,text,uuid[],text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
