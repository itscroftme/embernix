BEGIN;

CREATE TABLE public.blog_posts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 slug text UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 title text NOT NULL CHECK (length(trim(title)) > 0),
 excerpt text NOT NULL DEFAULT '',
 body text NOT NULL DEFAULT '',
 body_json jsonb NOT NULL DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
 cover_url text,
 author text NOT NULL DEFAULT 'Embernix',
 published boolean NOT NULL DEFAULT false,
 published_at timestamptz NOT NULL DEFAULT now(),
 seo_title text,
 seo_description text,
 seo_image_url text,
 seo_index boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.blog_tags (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 slug text UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 name text NOT NULL CHECK (length(trim(name)) > 0),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.blog_post_tags (
 post_id uuid NOT NULL REFERENCES public.blog_posts(id) ON DELETE CASCADE,
 tag_id uuid NOT NULL REFERENCES public.blog_tags(id) ON DELETE CASCADE,
 PRIMARY KEY (post_id, tag_id)
);
CREATE TABLE public.kb_categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 slug text UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 name text NOT NULL CHECK (length(trim(name)) > 0),
 description text NOT NULL DEFAULT '',
 icon text NOT NULL DEFAULT 'book-open',
 position integer NOT NULL DEFAULT 0,
 published boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.kb_articles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 category_id uuid NOT NULL REFERENCES public.kb_categories(id) ON DELETE RESTRICT,
 slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 title text NOT NULL CHECK (length(trim(title)) > 0),
 excerpt text NOT NULL DEFAULT '',
 body text NOT NULL DEFAULT '',
 body_json jsonb NOT NULL DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
 position integer NOT NULL DEFAULT 0,
 published boolean NOT NULL DEFAULT false,
 seo_title text,
 seo_description text,
 seo_index boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(category_id, slug)
);
CREATE INDEX blog_posts_public_idx ON public.blog_posts(published_at DESC) WHERE published;
CREATE INDEX blog_post_tags_tag_idx ON public.blog_post_tags(tag_id);
CREATE INDEX kb_categories_order_idx ON public.kb_categories(position, name);
CREATE INDEX kb_articles_order_idx ON public.kb_articles(category_id, position, title);
CREATE INDEX blog_posts_search_idx ON public.blog_posts USING gin (to_tsvector('simple', title || ' ' || excerpt || ' ' || body));
CREATE INDEX kb_articles_search_idx ON public.kb_articles USING gin (to_tsvector('simple', title || ' ' || excerpt || ' ' || body));

CREATE FUNCTION public.content_set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END;
$$;
CREATE TRIGGER blog_posts_updated_at BEFORE UPDATE ON public.blog_posts FOR EACH ROW EXECUTE FUNCTION public.content_set_updated_at();
CREATE TRIGGER kb_categories_updated_at BEFORE UPDATE ON public.kb_categories FOR EACH ROW EXECUTE FUNCTION public.content_set_updated_at();
CREATE TRIGGER kb_articles_updated_at BEFORE UPDATE ON public.kb_articles FOR EACH ROW EXECUTE FUNCTION public.content_set_updated_at();

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['blog_posts','blog_tags','blog_post_tags','kb_categories','kb_articles'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
  EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', t);
  EXECUTE format('GRANT INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  EXECUTE format('CREATE POLICY admin_write ON public.%I FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())', t);
 END LOOP;
END $$;
CREATE POLICY blog_posts_read ON public.blog_posts FOR SELECT TO anon, authenticated USING (published AND published_at <= now());
CREATE POLICY blog_post_tags_read ON public.blog_post_tags FOR SELECT TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.blog_posts p WHERE p.id=post_id AND p.published AND p.published_at <= now()));
CREATE POLICY blog_tags_read ON public.blog_tags FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY kb_categories_read ON public.kb_categories FOR SELECT TO anon, authenticated USING (published);
CREATE POLICY kb_articles_read ON public.kb_articles FOR SELECT TO anon, authenticated USING (published AND EXISTS (SELECT 1 FROM public.kb_categories c WHERE c.id=category_id AND c.published));
COMMIT;
