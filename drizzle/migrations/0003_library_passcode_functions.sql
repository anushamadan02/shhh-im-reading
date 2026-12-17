CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.library_secret (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  passcode_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.library_secret TO service_role;
ALTER TABLE public.library_secret ENABLE ROW LEVEL SECURITY;

-- Owner-side only: stores the passcode as a bcrypt hash.
CREATE FUNCTION public.library_set_passcode(p_passcode text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS $$
  INSERT INTO public.library_secret (id, passcode_hash)
  VALUES (true, crypt(btrim(p_passcode), gen_salt('bf', 10)))
  ON CONFLICT (id) DO UPDATE SET passcode_hash = excluded.passcode_hash, updated_at = now();
$$;
REVOKE ALL ON FUNCTION public.library_set_passcode(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.library_set_passcode(text) TO service_role;

-- 'ok', 'passcode' (wrong) or 'setup' (none saved yet).
CREATE FUNCTION public.library_unlock(p_passcode text) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE stored text;
BEGIN
  SELECT passcode_hash INTO stored FROM public.library_secret WHERE id;
  IF stored IS NULL THEN RETURN 'setup'; END IF;
  IF p_passcode IS NULL OR length(p_passcode) > 200 THEN RETURN 'passcode'; END IF;
  IF crypt(btrim(p_passcode), stored) = stored THEN RETURN 'ok'; END IF;
  RETURN 'passcode';
END $$;

CREATE FUNCTION public.library_add_book(
  p_passcode text, p_title text, p_author text, p_read_year integer, p_summary text, p_isbn text
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE allowed text := public.library_unlock(p_passcode);
  v_title text := btrim(coalesce(p_title, ''));
  v_slug text;
BEGIN
  IF allowed <> 'ok' THEN RETURN allowed; END IF;
  IF length(v_title) NOT BETWEEN 1 AND 200
     OR length(coalesce(p_author, '')) > 200
     OR length(coalesce(p_summary, '')) > 2000
     OR length(coalesce(p_isbn, '')) > 20
     OR (p_read_year IS NOT NULL AND p_read_year NOT BETWEEN 1900 AND 2100) THEN
    RETURN 'failed';
  END IF;
  v_slug := left(btrim(regexp_replace(normalize(lower(v_title), NFKD), '[^a-z0-9]+', '-', 'g'), '-'), 60);
  IF v_slug = '' THEN v_slug := 'book'; END IF;
  INSERT INTO public.library_edits (book_id, action, title, author, read_year, summary, isbn)
  VALUES (
    'added-' || v_slug || '-' || left(gen_random_uuid()::text, 6), 'add', v_title,
    nullif(btrim(coalesce(p_author, '')), ''), p_read_year,
    nullif(btrim(coalesce(p_summary, '')), ''), nullif(btrim(coalesce(p_isbn, '')), '')
  );
  RETURN 'ok';
END $$;

-- An added book is deleted outright; a starting book gets a "removed" note so it can be put back.
CREATE FUNCTION public.library_remove_book(p_passcode text, p_book_id text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE allowed text := public.library_unlock(p_passcode);
BEGIN
  IF allowed <> 'ok' THEN RETURN allowed; END IF;
  IF p_book_id IS NULL OR length(p_book_id) NOT BETWEEN 1 AND 300 THEN RETURN 'failed'; END IF;
  IF p_book_id LIKE 'added-%' THEN
    DELETE FROM public.library_edits WHERE book_id = p_book_id AND action = 'add';
  ELSE
    INSERT INTO public.library_edits (book_id, action) VALUES (p_book_id, 'remove')
    ON CONFLICT (book_id) DO UPDATE SET action = 'remove';
  END IF;
  RETURN 'ok';
END $$;

CREATE FUNCTION public.library_mark_read(p_passcode text, p_book_id text, p_read_year integer) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE allowed text := public.library_unlock(p_passcode);
BEGIN
  IF allowed <> 'ok' THEN RETURN allowed; END IF;
  IF p_book_id IS NULL OR length(p_book_id) NOT BETWEEN 1 AND 300
     OR p_read_year IS NULL OR p_read_year NOT BETWEEN 1900 AND 2100 THEN
    RETURN 'failed';
  END IF;
  IF p_book_id LIKE 'added-%' THEN
    UPDATE public.library_edits SET read_year = p_read_year WHERE book_id = p_book_id AND action = 'add';
  ELSE
    INSERT INTO public.library_edits (book_id, action, read_year) VALUES (p_book_id, 'read', p_read_year)
    ON CONFLICT (book_id) DO UPDATE SET action = 'read', read_year = excluded.read_year;
  END IF;
  RETURN 'ok';
END $$;

-- A removed book that had been marked as read comes back still read.
CREATE FUNCTION public.library_restore_book(p_passcode text, p_book_id text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE allowed text := public.library_unlock(p_passcode);
BEGIN
  IF allowed <> 'ok' THEN RETURN allowed; END IF;
  UPDATE public.library_edits SET action = 'read'
    WHERE book_id = p_book_id AND action = 'remove' AND read_year IS NOT NULL;
  DELETE FROM public.library_edits WHERE book_id = p_book_id AND action = 'remove';
  RETURN 'ok';
END $$;

-- No passcode: anyone may rearrange a rack. Keeps a bounded list of distinct, plain book ids.
CREATE FUNCTION public.library_save_order(p_section text, p_book_ids text[]) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cleaned text[];
BEGIN
  IF p_section NOT IN ('unread', 'read') OR p_book_ids IS NULL
     OR coalesce(array_length(p_book_ids, 1), 0) > 2000 THEN
    RETURN 'failed';
  END IF;
  SELECT coalesce(array_agg(id ORDER BY first_at), '{}') INTO cleaned FROM (
    SELECT id, min(position) AS first_at
    FROM unnest(p_book_ids) WITH ORDINALITY AS listed(id, position)
    WHERE id ~ '^[a-z0-9][a-z0-9-]{0,199}$'
    GROUP BY id
  ) distinct_ids;
  INSERT INTO public.library_order (section, book_ids, updated_at) VALUES (p_section, cleaned, now())
  ON CONFLICT (section) DO UPDATE SET book_ids = excluded.book_ids, updated_at = now();
  RETURN 'ok';
END $$;

REVOKE ALL ON FUNCTION
  public.library_unlock(text),
  public.library_add_book(text, text, text, integer, text, text),
  public.library_remove_book(text, text),
  public.library_mark_read(text, text, integer),
  public.library_restore_book(text, text),
  public.library_save_order(text, text[])
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
  public.library_unlock(text),
  public.library_add_book(text, text, text, integer, text, text),
  public.library_remove_book(text, text),
  public.library_mark_read(text, text, integer),
  public.library_restore_book(text, text),
  public.library_save_order(text, text[])
TO anon, authenticated, service_role;