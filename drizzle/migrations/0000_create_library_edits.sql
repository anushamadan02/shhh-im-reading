CREATE TABLE public.library_edits (
  book_id text PRIMARY KEY,
  action text NOT NULL CHECK (action IN ('add', 'remove')),
  title text,
  author text,
  read_year integer,
  summary text,
  isbn text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.library_edits TO anon, authenticated;
GRANT ALL ON public.library_edits TO service_role;
ALTER TABLE public.library_edits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read library edits" ON public.library_edits FOR SELECT TO anon, authenticated USING (true);