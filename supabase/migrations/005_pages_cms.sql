BEGIN;
ALTER TABLE public.pages ADD COLUMN IF NOT EXISTS body_json jsonb,
 ADD COLUMN IF NOT EXISTS seo_title text,
 ADD COLUMN IF NOT EXISTS seo_description text,
 ADD COLUMN IF NOT EXISTS seo_index boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
UPDATE public.pages SET body_json=jsonb_build_object('type','doc','content',jsonb_build_array(CASE WHEN body='' THEN jsonb_build_object('type','paragraph') ELSE jsonb_build_object('type','paragraph','content',jsonb_build_array(jsonb_build_object('type','text','text',body))) END)) WHERE body_json IS NULL;
CREATE OR REPLACE FUNCTION public.pages_set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN NEW.updated_at:=now(); RETURN NEW; END; $$;
DROP TRIGGER IF EXISTS pages_updated_at ON public.pages;
CREATE TRIGGER pages_updated_at BEFORE UPDATE ON public.pages FOR EACH ROW EXECUTE FUNCTION public.pages_set_updated_at();
COMMIT;
