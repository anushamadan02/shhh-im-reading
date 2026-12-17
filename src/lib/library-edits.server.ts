import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { books as startingBooks } from "@/data/books";
import { applyEdits, cleanOrder } from "@/lib/library-edits";
import type { EditResult, LibraryEdit, LibraryOrder } from "@/lib/library-edits";

function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    // Opaque sb_ keys aren't JWTs; send only apikey, not the default Authorization bearer.
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

export async function readEdits(): Promise<LibraryEdit[]> {
  const { data, error } = await publicClient()
    .from("library_edits")
    .select("book_id, action, title, author, read_year, summary, isbn")
    .order("created_at")
    .order("book_id");
  if (error) {
    // The starting library still shows if saved changes cannot be read.
    console.error("Could not read library edits", error.message);
    return [];
  }
  return data.map((row) => ({
    bookId: row.book_id,
    action: row.action === "remove" ? "remove" : row.action === "read" ? "read" : "add",
    title: row.title,
    author: row.author,
    readYear: row.read_year,
    summary: row.summary,
    isbn: row.isbn,
  }));
}

export async function readOrder(): Promise<LibraryOrder> {
  const order: LibraryOrder = { unread: [], read: [] };
  const { data, error } = await publicClient().from("library_order").select("section, book_ids");
  if (error) {
    // The books still show in their starting order if the saved order cannot be read.
    console.error("Could not read book order", error.message);
    return order;
  }
  for (const row of data) {
    if (row.section === "unread" || row.section === "read") order[row.section] = row.book_ids;
  }
  return order;
}

export async function saveOrder(
  section: "unread" | "read",
  bookIds: string[],
): Promise<EditResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const onShelves = applyEdits(startingBooks, await readEdits());
  const { error } = await supabaseAdmin
    .from("library_order")
    .upsert(
      {
        section,
        book_ids: cleanOrder(onShelves, section, bookIds),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "section" },
    );
  if (error) {
    console.error("Could not save book order", error.message);
    return { ok: false, reason: "failed" };
  }
  return { ok: true };
}

async function digest(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

/** Only the library's owner knows the passcode; every change checks it here, on the server. */
export async function checkPasscode(given: string): Promise<EditResult> {
  const expected = process.env["LIBRARY_PASSCODE"]?.trim();
  if (!expected) return { ok: false, reason: "setup" };
  const [a, b] = await Promise.all([digest(given.trim()), digest(expected)]);
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }
  return difference === 0 ? { ok: true } : { ok: false, reason: "passcode" };
}

function slug(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "book"
  );
}

export async function insertBook(book: {
  title: string;
  author: string;
  readYear: number | null;
  summary: string;
  isbn: string;
}): Promise<EditResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("library_edits").insert({
    book_id: `added-${slug(book.title)}-${crypto.randomUUID().slice(0, 6)}`,
    action: "add",
    title: book.title,
    author: book.author || null,
    read_year: book.readYear,
    summary: book.summary || null,
    isbn: book.isbn || null,
  });
  if (error) {
    console.error("Could not add book", error.message);
    return { ok: false, reason: "failed" };
  }
  return { ok: true };
}

/** An added book is deleted outright; a starting book gets a "removed" note so it can be put back. */
export async function takeOffShelf(bookId: string): Promise<EditResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = bookId.startsWith("added-")
    ? await supabaseAdmin.from("library_edits").delete().eq("book_id", bookId).eq("action", "add")
    : await supabaseAdmin
        .from("library_edits")
        .upsert({ book_id: bookId, action: "remove" }, { onConflict: "book_id" });
  if (error) {
    console.error("Could not remove book", error.message);
    return { ok: false, reason: "failed" };
  }
  return { ok: true };
}

/** A book that is finished moves to the read racks: an added book keeps its row, a starting book gets a "read" note. */
export async function markRead(bookId: string, readYear: number): Promise<EditResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = bookId.startsWith("added-")
    ? await supabaseAdmin
        .from("library_edits")
        .update({ read_year: readYear })
        .eq("book_id", bookId)
        .eq("action", "add")
    : await supabaseAdmin
        .from("library_edits")
        .upsert(
          { book_id: bookId, action: "read", read_year: readYear },
          { onConflict: "book_id" },
        );
  if (error) {
    console.error("Could not mark book as read", error.message);
    return { ok: false, reason: "failed" };
  }
  return { ok: true };
}

export async function putBack(bookId: string): Promise<EditResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // A removed book that had been marked as read comes back still read.
  const kept = await supabaseAdmin
    .from("library_edits")
    .update({ action: "read" })
    .eq("book_id", bookId)
    .eq("action", "remove")
    .not("read_year", "is", null);
  if (kept.error) {
    console.error("Could not restore book", kept.error.message);
    return { ok: false, reason: "failed" };
  }
  const { error } = await supabaseAdmin
    .from("library_edits")
    .delete()
    .eq("book_id", bookId)
    .eq("action", "remove");
  if (error) {
    console.error("Could not restore book", error.message);
    return { ok: false, reason: "failed" };
  }
  return { ok: true };
}
