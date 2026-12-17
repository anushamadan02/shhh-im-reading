/** Looks a book up in Open Library, the free catalogue the cover pictures also come from. */

export interface BookMatch {
  title: string;
  author: string;
  /** An ISBN of the edition whose cover Open Library shows, so the cover picture loads. */
  isbn: string;
  summary: string;
}

import { keyWords, matchesQuery } from "@/lib/fuzzy-search";

const SITE = "https://openlibrary.org";
const SUMMARY_LIMIT = 2000;

type Json = Record<string, unknown>;

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/** Open Library descriptions are plain text or { value }, often followed by source notes and links. */
export function tidySummary(description: unknown): string {
  const raw =
    typeof description === "string"
      ? description
      : typeof (description as Json | null)?.["value"] === "string"
        ? String((description as Json)["value"])
        : "";
  const text = (
    raw.split(/\n\s*-{3,}|\(\[source\]|\[source\]|\n\s*Contains:|\n\s*Also contained in:/i)[0] ?? ""
  )
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[\d+\]:\s*\S+/g, "")
    .replace(/[*_]{1,2}([^*_]+)[*_]{1,2}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= SUMMARY_LIMIT) return text;
  const cut = text.slice(0, SUMMARY_LIMIT - 1);
  const sentenceEnd = cut.lastIndexOf(". ");
  return sentenceEnd > 200 ? cut.slice(0, sentenceEnd + 1) : `${cut.trimEnd()}…`;
}

async function getJson(url: string): Promise<Json | null> {
  const response = await fetch(url);
  if (!response.ok) return null;
  return (await response.json()) as Json;
}

const FIELDS = "key,title,author_name,cover_edition_key,isbn,edition_count";

async function search(title: string, author: string): Promise<Json[]> {
  const params = new URLSearchParams({ title, limit: "10", fields: FIELDS });
  if (author.trim()) params.set("author", author.trim());
  const found = await getJson(`${SITE}/search.json?${params.toString()}`);
  const docs = Array.isArray(found?.["docs"]) ? (found["docs"] as Json[]) : [];
  return docs.filter((doc) => typeof doc["title"] === "string");
}

const bare = (title: string) =>
  title
    .toLocaleLowerCase()
    .replace(/^(the|a|an)\s+/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Picks the book meant by what was typed: a same-named book first (the best-known one), else the closest. */
export function pickMatch<T extends Json>(typed: string, docs: T[]): T | undefined {
  const fitting = docs.filter((doc) => matchesQuery(String(doc["title"]), typed));
  const sameName = fitting.filter((doc) => matchesQuery(typed, bare(String(doc["title"]))));
  if (sameName.length) {
    return sameName.reduce((best, doc) =>
      Number(doc["edition_count"] ?? 0) > Number(best["edition_count"] ?? 0) ? doc : best,
    );
  }
  return fitting[0];
}

/**
 * Returns the best match for a title (and author, when given), or null when nothing fits.
 * Part of a title is enough. When a misspelled word hides the book, the other words are tried on their own.
 */
export async function lookUpBook(title: string, author: string): Promise<BookMatch | null> {
  const typed = title.trim();
  let doc = pickMatch(typed, await search(typed, author));
  if (!doc) {
    const rest = keyWords(typed).slice(0, 3);
    if (rest.length > 1) {
      const tries = await Promise.all(rest.map((word) => search(word, author).catch(() => [])));
      doc = pickMatch(typed, tries.flat());
    }
  }
  if (!doc || typeof doc["title"] !== "string") return null;

  const workKey = typeof doc["key"] === "string" ? doc["key"] : "";
  const coverEdition = typeof doc["cover_edition_key"] === "string" ? doc["cover_edition_key"] : "";
  // Either extra detail may be missing; the rest still fills in.
  const [work, edition] = await Promise.all([
    workKey ? getJson(`${SITE}${workKey}.json`).catch(() => null) : null,
    coverEdition ? getJson(`${SITE}/books/${coverEdition}.json`).catch(() => null) : null,
  ]);
  const isbn =
    strings(edition?.["isbn_13"])[0] ??
    strings(edition?.["isbn_10"])[0] ??
    strings(doc["isbn"]).find((value) => value.length === 13) ??
    strings(doc["isbn"])[0] ??
    "";

  return {
    title: doc["title"],
    author: strings(doc["author_name"]).join(", "),
    isbn,
    summary: tidySummary(work?.["description"]),
  };
}
