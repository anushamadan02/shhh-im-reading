import { describe, expect, it } from "vitest";
import { books, type Book } from "@/data/books";
import { pickMatch, tidySummary } from "@/lib/book-lookup";
import { amazonHref, readingRacks, searchBooks, splitIntoShelves } from "@/lib/library";
import {
  applyEdits,
  applyOrder,
  cleanOrder,
  moveBook,
  readYears,
  removedBooks,
  type LibraryEdit,
} from "@/lib/library-edits";

describe("Anusha's reading library", () => {
  it("imports every uploaded book without duplicate IDs", () => {
    expect(books).toHaveLength(52);
    expect(new Set(books.map((book) => book.id)).size).toBe(52);
  });
  it("keeps the uploaded reading years and TBR count", () => {
    expect(
      [2020, 2021, 2022, 2023].map((year) => books.filter((book) => book.readYear === year).length),
    ).toEqual([11, 16, 5, 8]);
    expect(books.filter((book) => !book.readYear)).toHaveLength(12);
  });
  it("stands every book on a rack, read and unread apart, 26 to a rack", () => {
    const racks = readingRacks(books);
    expect(racks.unread.map((rack) => rack.length)).toEqual([12]);
    expect(racks.read.map((rack) => rack.length)).toEqual([26, 14]);
    expect(racks.read.flat().every((book) => Boolean(book.readYear))).toBe(true);
    expect(racks.unread.flat().every((book) => !book.readYear)).toBe(true);
    expect(splitIntoShelves(books).map((rack) => rack.length)).toEqual([26, 26]);
    expect(readingRacks([]).read).toEqual([[]]);
  });
  it("fills each rack before starting a new one as books are added", () => {
    const more = (count: number, readYear?: number) =>
      Array.from({ length: count }, (_, index): Book => {
        const { readYear: _year, ...rest } = books[0]!;
        return {
          ...rest,
          id: `extra-${readYear ?? "tbr"}-${index}`,
          ...(readYear ? { readYear } : {}),
        };
      });
    const sizes = (extraRead: number, extraUnread: number) => {
      const racks = readingRacks([...books, ...more(extraRead, 2025), ...more(extraUnread)]);
      return [racks.unread.map((rack) => rack.length), racks.read.map((rack) => rack.length)];
    };
    // 40 read books: the second long rack fills to 26 before a third appears.
    expect(sizes(12, 0)[1]).toEqual([26, 26]);
    expect(sizes(13, 0)[1]).toEqual([26, 26, 1]);
    // 12 unread books: the shorter rack fills to 16 before a second appears.
    expect(sizes(0, 4)[0]).toEqual([16]);
    expect(sizes(0, 5)[0]).toEqual([16, 1]);
  });
  it("searches all books, including books outside the racks", () => {
    expect(searchBooks(books, "  PSYCHOLOGY money ").map((book) => book.title)).toEqual([
      "The Psychology of Money",
    ]);
    expect(searchBooks(books, "Rushdie").map((book) => book.title)).toEqual([
      "Midnight's Children",
    ]);
  });
  it("gives every book an Amazon link for its title and author", () => {
    const sapiens = books.find((book) => book.title.startsWith("Sapiens"))!;
    const url = new URL(amazonHref(sapiens));
    expect(url.hostname).toBe("www.amazon.com");
    expect(url.searchParams.get("k")).toBe(`${sapiens.title} ${sapiens.author}`);
    expect(books.every((book) => amazonHref(book).startsWith("https://www.amazon.com/s?k="))).toBe(
      true,
    );
  });
  it("searches reading years and combines them with titles", () => {
    expect(searchBooks(books, "2021")).toHaveLength(16);
    expect(searchBooks(books, "", "2022")).toHaveLength(5);
    expect(searchBooks(books, "breath", "2023").map((book) => book.title)).toEqual([
      "When Breath Becomes Air",
    ]);
    expect(searchBooks(books, "breath", "2020")).toEqual([]);
  });
  it("adds and removes books on top of the starting library", () => {
    const blank = { title: null, author: null, readYear: null, summary: null, isbn: null };
    const edits: LibraryEdit[] = [
      { ...blank, bookId: "sapiens", action: "remove" },
      { ...blank, bookId: "added-circe-ab12cd", action: "add", title: "Circe", readYear: 2025 },
      {
        ...blank,
        bookId: "added-dune-ef34ab",
        action: "add",
        title: "Dune",
        author: "Frank Herbert",
      },
    ];
    const edited = applyEdits(books, edits);
    expect(edited).toHaveLength(53);
    expect(edited.some((book) => book.id === "sapiens")).toBe(false);
    expect(removedBooks(books, edits).map((book) => book.title)).toEqual(["Sapiens"]);
    expect(searchBooks(edited, "circe 2025").map((book) => book.title)).toEqual(["Circe"]);
    expect(
      readingRacks(edited)
        .unread.flat()
        .map((book) => book.title),
    ).toContain("Dune");
    expect(readYears(edited)).toEqual([2020, 2021, 2022, 2023, 2025]);
    expect(applyEdits(books, [])).toEqual(books);
  });
  it("moves a to-be-read book to the read racks under the year it was finished", () => {
    const blank = { title: null, author: null, summary: null, isbn: null };
    const unread = books.find((book) => !book.readYear)!;
    const edited = applyEdits(books, [
      { ...blank, bookId: unread.id, action: "read", readYear: 2026 },
    ]);
    const racks = readingRacks(edited);
    expect(racks.unread.flat().map((book) => book.id)).not.toContain(unread.id);
    expect(racks.read.flat().find((book) => book.id === unread.id)?.readYear).toBe(2026);
    expect(racks.unread.flat()).toHaveLength(11);
    expect(searchBooks(edited, "", "2026").map((book) => book.id)).toEqual([unread.id]);
    expect(readYears(edited)).toContain(2026);
  });
  it("carries a book between two others and closes the gap it left", () => {
    expect(moveBook(["a", "b", "c", "d"], "a", "c")).toEqual(["b", "c", "a", "d"]);
    expect(moveBook(["a", "b", "c", "d"], "d", "b")).toEqual(["a", "d", "b", "c"]);
    expect(moveBook(["a", "b", "c"], "b", "b")).toEqual(["a", "b", "c"]);
  });
  it("shows books in the saved order, with books not arranged yet after them", () => {
    const unread = books.filter((book) => !book.readYear).map((book) => book.id);
    const saved = [unread[2]!, unread[0]!];
    const arranged = readingRacks(applyOrder(books, { unread: saved, read: [] }));
    expect(arranged.unread.flat().map((book) => book.id)).toEqual([
      unread[2],
      unread[0],
      unread[1],
      ...unread.slice(3),
    ]);
    // The read racks are untouched, and nothing is lost.
    expect(arranged.read.flat()).toEqual(readingRacks(books).read.flat());
    expect(applyOrder(books, { unread: [], read: [] })).toEqual(books);
  });
  it("saves a visitor's arrangement with only that rack's real books, once each", () => {
    const unread = books.filter((book) => !book.readYear).map((book) => book.id);
    const read = books.find((book) => book.readYear)!.id;
    const sent = [unread[1]!, "not-a-book", unread[0]!, unread[1]!, read];
    expect(cleanOrder(books, "unread", sent)).toEqual([unread[1], unread[0]]);
  });
  it("keeps only the summary from a catalogue description, without source notes or links", () => {
    expect(
      tidySummary({
        value:
          "A woman finds a [library](https://x.test) between life and death.\n\n----------\nAlso contained in: X",
      }),
    ).toBe("A woman finds a library between life and death.");
    expect(tidySummary(undefined)).toBe("");
    expect(tidySummary("word ".repeat(1000)).length).toBeLessThanOrEqual(2000);
  });
  it("finds a book from part of its name, or with a small spelling slip", () => {
    const found = (query: string) => searchBooks(books, query).map((book) => book.title);
    expect(found("pyschology of money")).toEqual(["The Psychology of Money"]);
    expect(found("psychology of money")).toEqual(["The Psychology of Money"]);
    expect(found("money")).toEqual(["The Psychology of Money"]);
    expect(found("mone")).toContain("The Psychology of Money");
    expect(found("rushdi")).toEqual(["Midnight's Children"]);
    expect(found("midnights childern")).toEqual(["Midnight's Children"]);
    expect(found("xylophone quartz")).toEqual([]);
  });
  it("picks the best-known book of that name when adding one by title", () => {
    const docs = [
      { title: "The psychology of money", edition_count: 1 },
      { title: "The Psychology of Money", edition_count: 28 },
      { title: "Making Money", edition_count: 30 },
    ];
    expect(pickMatch("pyschology of money", docs)).toBe(docs[1]);
    expect(pickMatch("money", docs)).toBe(docs[0]);
    expect(pickMatch("gardening", docs)).toBeUndefined();
  });
});
