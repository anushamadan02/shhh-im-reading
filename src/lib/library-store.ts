import { supabase } from "@/integrations/supabase/client";
import {
  bookIdSchema,
  markReadSchema,
  newBookSchema,
  orderSchema,
  passcodeSchema,
} from "@/lib/library-edits";
import type { EditResult, LibraryEdit, LibraryOrder } from "@/lib/library-edits";

/**
 * Everything the library reads and saves. It runs in the browser against the cloud database, so the
 * site needs no server of its own: reads are public, and every change goes through a database
 * function that checks the owner's passcode itself.
 */

export async function getLibraryEdits(): Promise<LibraryEdit[]> {
  const { data, error } = await supabase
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

export async function getLibraryOrder(): Promise<LibraryOrder> {
  const order: LibraryOrder = { unread: [], read: [] };
  const { data, error } = await supabase.from("library_order").select("section, book_ids");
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

/** The database functions answer 'ok', 'passcode', 'setup' or 'failed'. */
function toResult(answer: { data: string | null; error: { message: string } | null }): EditResult {
  if (answer.error) {
    console.error("Library change failed", answer.error.message);
    return { ok: false, reason: "failed" };
  }
  if (answer.data === "ok") return { ok: true };
  return { ok: false, reason: answer.data === "passcode" || answer.data === "setup" ? answer.data : "failed" };
}

/** No passcode: anyone may rearrange books within a rack. */
export async function saveLibraryOrder(input: {
  section: "unread" | "read";
  bookIds: string[];
}): Promise<EditResult> {
  const data = orderSchema.parse(input);
  return toResult(
    await supabase.rpc("library_save_order", { p_section: data.section, p_book_ids: data.bookIds }),
  );
}

export async function unlockLibrary(input: { passcode: string }): Promise<EditResult> {
  const data = passcodeSchema.parse(input);
  return toResult(await supabase.rpc("library_unlock", { p_passcode: data.passcode }));
}

export async function addBook(input: {
  passcode: string;
  title: string;
  author: string;
  readYear: number | null;
  summary: string;
  isbn: string;
}): Promise<EditResult> {
  const data = newBookSchema.parse(input);
  return toResult(
    await supabase.rpc("library_add_book", {
      p_passcode: data.passcode,
      p_title: data.title,
      p_author: data.author,
      // The generated types don't mark the year as optional, but the function accepts none.
      p_read_year: data.readYear as number,
      p_summary: data.summary,
      p_isbn: data.isbn,
    }),
  );
}

export async function removeBook(input: { passcode: string; bookId: string }): Promise<EditResult> {
  const data = bookIdSchema.parse(input);
  return toResult(
    await supabase.rpc("library_remove_book", { p_passcode: data.passcode, p_book_id: data.bookId }),
  );
}

export async function markBookRead(input: {
  passcode: string;
  bookId: string;
  readYear: number;
}): Promise<EditResult> {
  const data = markReadSchema.parse(input);
  return toResult(
    await supabase.rpc("library_mark_read", {
      p_passcode: data.passcode,
      p_book_id: data.bookId,
      p_read_year: data.readYear,
    }),
  );
}

export async function restoreBook(input: { passcode: string; bookId: string }): Promise<EditResult> {
  const data = bookIdSchema.parse(input);
  return toResult(
    await supabase.rpc("library_restore_book", { p_passcode: data.passcode, p_book_id: data.bookId }),
  );
}
