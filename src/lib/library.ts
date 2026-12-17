import { sitePath } from "@/lib/site-path";
import { matchesQuery } from "@/lib/fuzzy-search";
import { GENRES, type Book, type GenreId } from "@/data/books";

export type GenreFilter = GenreId | "all";

export function resolveGenre(value: string | undefined): GenreFilter {
  const match = GENRES.find((genre) => genre.id === value);
  return match ? match.id : "all";
}

export function filterBooks(books: Book[], genre: GenreFilter): Book[] {
  if (genre === "all") return books;
  return books.filter((book) => book.genres.includes(genre));
}

export function countRead(books: Book[], readIds: string[]): number {
  return books.filter((book) => readIds.includes(book.id)).length;
}

export function coverSrc(book: Book): string | undefined {
  if (book.coverUrl) return book.coverUrl;
  // default=false makes Open Library answer with an error instead of a blank image.
  if (book.isbn) return `https://covers.openlibrary.org/b/isbn/${book.isbn}-L.jpg?default=false`;
  return undefined;
}

/** The Amazon store that book links open. */
export const AMAZON_SITE = "https://www.amazon.com";

/** Every book's Amazon link: a book search for its title and author, so it works without a product code. */
export function amazonHref(book: Book): string {
  const author = book.author === "Author not yet confirmed" ? "" : book.author;
  const query = `${book.title} ${author}`.trim();
  return `${AMAZON_SITE}/s?k=${encodeURIComponent(query)}&i=stripbooks`;
}

export function pdfHref(book: Book): string {
  return sitePath(`/books/${book.pdf}`);
}

/** A long rack (books already read) never holds more than this many books; the rest go on the next rack. */
export const BOOKS_PER_SHELF = 26;
/** The shorter rack for books still to be read fills up sooner. */
export const UNREAD_PER_SHELF = 16;

export function searchBooks(items: Book[], query: string, year: string = "all"): Book[] {
  return items.filter((book) => {
    if (year !== "all" && String(book.readYear ?? "") !== year) return false;
    return matchesQuery(`${book.title} ${book.author} ${book.readYear ?? ""}`, query);
  });
}

/** Every book stands on a rack: unread ones first, then read ones, each group spilling onto further racks. */
export function readingRacks(items: Book[]): { unread: Book[][]; read: Book[][] } {
  const shelves = (group: Book[], perShelf: number) => {
    const split = splitIntoShelves(group, perShelf);
    return split.length ? split : [[]];
  };
  return {
    unread: shelves(
      items.filter((book) => !book.readYear),
      UNREAD_PER_SHELF,
    ),
    read: shelves(
      items.filter((book) => book.readYear),
      BOOKS_PER_SHELF,
    ),
  };
}

export function splitIntoShelves<T>(items: T[], perShelf: number = BOOKS_PER_SHELF): T[][] {
  const shelves: T[][] = [];
  for (let start = 0; start < items.length; start += perShelf) {
    shelves.push(items.slice(start, start + perShelf));
  }
  return shelves;
}

// Thick and thin, tall and short: sizes repeat in a fixed order so the shelf looks the same on every visit.
const SPINE_WIDTHS = [66, 46, 84, 54, 92, 44, 72, 58, 80, 50, 62];
const SPINE_HEIGHTS = [322, 264, 348, 290, 238, 334, 276, 356, 250, 304, 282, 342, 258];

export function bookSize(position: number): { width: number; height: number } {
  return {
    width: SPINE_WIDTHS[position % SPINE_WIDTHS.length] ?? 60,
    height: SPINE_HEIGHTS[position % SPINE_HEIGHTS.length] ?? 300,
  };
}
