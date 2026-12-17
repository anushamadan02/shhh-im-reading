/** Forgiving text search: part of a name is enough, and a small spelling slip still finds the book. */

function words(text: string): string[] {
  return text
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** How many single-letter slips (wrong, missing, extra or swapped letters) separate two words. */
function slips(a: string, b: string): number {
  let twoBack: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1];
      let best = Math.min(
        (previous[j] ?? 0) + 1,
        (row[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + (same ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, (twoBack[j - 2] ?? 0) + 1);
      }
      row.push(best);
    }
    twoBack = previous;
    previous = row;
  }
  return previous[b.length] ?? 0;
}

function wordMatches(term: string, word: string): boolean {
  if (word.includes(term)) return true;
  // Short words must be spelled right; longer ones may carry one slip, long ones two.
  // Years and other numbers must be exact too: 2021 is not 2022.
  const allowed = /\d/.test(term) ? 0 : term.length >= 8 ? 2 : term.length >= 4 ? 1 : 0;
  // A slip rarely lands on the first letter, and "money" should not find "Honeyman".
  if (!allowed || term[0] !== word[0]) return false;
  // Compared with the whole word, and with its start for a word still being typed.
  return (
    slips(term, word) <= allowed ||
    (word.length > term.length && slips(term, word.slice(0, term.length)) <= allowed)
  );
}

/** True when every word of the query is found somewhere in the text, in any order. */
export function matchesQuery(text: string, query: string): boolean {
  const textWords = words(text);
  const joined = textWords.join(" ");
  return words(query).every(
    (term) => joined.includes(term) || textWords.some((word) => wordMatches(term, word)),
  );
}

/** The longer words of a query, the ones worth searching a catalogue for on their own. */
export function keyWords(query: string): string[] {
  return words(query).filter((word) => word.length >= 4);
}
