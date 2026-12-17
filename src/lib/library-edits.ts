import { z } from "zod";

import type { Book } from "@/data/books";

/** One saved change to the library: a book added, a starting book taken off the shelves, or a starting book marked as read. */
export interface LibraryEdit {
  bookId: string;
  action: "add" | "remove" | "read";
  title: string | null;
  author: string | null;
  readYear: number | null;
  summary: string | null;
  isbn: string | null;
}

export type EditResult = { ok: true } | { ok: false; reason: "passcode" | "setup" | "failed" };

export const passcodeSchema = z.object({ passcode: z.string().min(1).max(200) });

export const newBookSchema = passcodeSchema.extend({
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().max(200),
  readYear: z.number().int().min(1900).max(2100).nullable(),
  summary: z.string().trim().max(2000),
  isbn: z.string().trim().max(20),
});

export const bookIdSchema = passcodeSchema.extend({ bookId: z.string().min(1).max(300) });

export const markReadSchema = bookIdSchema.extend({
  readYear: z.number().int().min(1900).max(2100),
});

/** The order each section was last arranged in; books not listed yet stand after the listed ones. */
export interface LibraryOrder {
  unread: string[];
  read: string[];
}

export const orderSchema = z.object({
  section: z.enum(["unread", "read"]),
  bookIds: z.array(z.string().min(1).max(300)).max(5000),
});

/** Anyone may rearrange a rack, so a saved order keeps only that section's real books, once each. */
export function cleanOrder(items: Book[], section: "unread" | "read", bookIds: string[]): string[] {
  const allowed = new Set(
    items.filter((book) => Boolean(book.readYear) === (section === "read")).map((book) => book.id),
  );
  return [...new Set(bookIds)].filter((id) => allowed.has(id));
}

/** Puts the books in the owner's saved order, section by section. */
export function applyOrder(items: Book[], order: LibraryOrder): Book[] {
  const unread = new Map(order.unread.map((id, index) => [id, index]));
  const read = new Map(order.read.map((id, index) => [id, index]));
  const rank = (book: Book) =>
    (book.readYear ? read : unread).get(book.id) ?? Number.MAX_SAFE_INTEGER;
  return items
    .map((book, index) => ({ book, index }))
    .sort((a, b) => rank(a.book) - rank(b.book) || a.index - b.index)
    .map((entry) => entry.book);
}

/** The section's new order after carrying one book to another book's place. */
export function moveBook(ids: string[], movedId: string, targetId: string): string[] {
  const from = ids.indexOf(movedId);
  const to = ids.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return ids;
  const next = [...ids];
  next.splice(from, 1);
  next.splice(to, 0, movedId);
  return next;
}

export const AUTHOR_UNKNOWN = "Author not yet confirmed";

/** The library as visitors see it: the starting books, minus removed ones, plus added ones. */
export function applyEdits(base: Book[], edits: LibraryEdit[]): Book[] {
  const removed = new Set(
    edits.filter((edit) => edit.action === "remove").map((edit) => edit.bookId),
  );
  const baseIds = new Set(base.map((book) => book.id));
  const added = edits
    .filter((edit) => edit.action === "add" && edit.title && !baseIds.has(edit.bookId))
    .map((edit): Book => {
      const isbn = edit.isbn?.replace(/[^0-9Xx]/g, "") ?? "";
      return {
        id: edit.bookId,
        title: edit.title ?? "",
        author: edit.author || AUTHOR_UNKNOWN,
        genres: [],
        tags: edit.readYear ? [String(edit.readYear)] : ["To be read"],
        description: edit.summary || "No summary has been added for this book yet.",
        why: "",
        pdf: `${edit.bookId}.pdf`,
        coverColor: "oklch(0.42 0.06 235)",
        ...(isbn ? { isbn } : {}),
        ...(edit.readYear ? { readYear: edit.readYear } : {}),
      };
    });
  // A starting book marked as read moves to the read racks, under the year it was finished.
  const finished = new Map(
    edits.flatMap((edit) =>
      edit.action === "read" && edit.readYear ? [[edit.bookId, edit.readYear] as const] : [],
    ),
  );
  const kept = base
    .filter((book) => !removed.has(book.id))
    .map((book) => {
      const year = finished.get(book.id);
      return year && !book.readYear ? { ...book, readYear: year, tags: [String(year)] } : book;
    });
  return [...kept, ...added];
}

/** Starting books that were removed and can be put back. */
export function removedBooks(base: Book[], edits: LibraryEdit[]): Book[] {
  const removed = new Set(
    edits.filter((edit) => edit.action === "remove").map((edit) => edit.bookId),
  );
  return base.filter((book) => removed.has(book.id));
}

/** Years that appear in the library, oldest first, for the "Read in" filter. */
export function readYears(items: Book[]): number[] {
  return [...new Set(items.flatMap((book) => (book.readYear ? [book.readYear] : [])))].sort(
    (a, b) => a - b,
  );
}
