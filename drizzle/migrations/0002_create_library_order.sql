CREATE TABLE public.library_order (
  section text PRIMARY KEY CHECK (section = ANY (ARRAY['unread'::text, 'read'::text])),
  book_ids text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.library_order TO anon, authenticated;
GRANT ALL ON public.library_order TO service_role;
ALTER TABLE public.library_order ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read the book order" ON public.library_order FOR SELECT TO anon, authenticated USING (true);