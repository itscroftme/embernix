BEGIN;
CREATE TABLE public.kb_feedback (
 article_id uuid NOT NULL REFERENCES public.kb_articles(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 helpful boolean NOT NULL,
 PRIMARY KEY(article_id,user_id)
);
ALTER TABLE public.kb_feedback ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.kb_feedback TO authenticated;
CREATE POLICY feedback_read ON public.kb_feedback FOR SELECT TO authenticated USING (user_id=auth.uid() OR public.is_admin());
CREATE POLICY feedback_insert ON public.kb_feedback FOR INSERT TO authenticated WITH CHECK (user_id=auth.uid() AND EXISTS (SELECT 1 FROM public.kb_articles a JOIN public.kb_categories c ON c.id=a.category_id WHERE a.id=article_id AND a.published AND c.published));
CREATE POLICY feedback_update ON public.kb_feedback FOR UPDATE TO authenticated USING (user_id=auth.uid()) WITH CHECK (user_id=auth.uid() AND EXISTS (SELECT 1 FROM public.kb_articles a JOIN public.kb_categories c ON c.id=a.category_id WHERE a.id=article_id AND a.published AND c.published));
COMMIT;
