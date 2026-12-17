import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Book } from "@/data/books";
import { lookUpBook } from "@/lib/book-lookup";
import { matchesQuery } from "@/lib/fuzzy-search";
import type { EditResult } from "@/lib/library-edits";
import { addBook, removeBook, restoreBook, unlockLibrary } from "@/lib/library-edits.functions";

const MESSAGES = {
  passcode: "Nope, that's not the secret word.",
  setup: "This library doesn't have a secret word yet.",
  failed: "Hmm, that didn't stick. Try again?",
} as const;

interface EditLibraryProps {
  books: Book[];
  removed: Book[];
  queryKey: readonly string[];
}

export function EditLibrary({ books, removed, queryKey }: EditLibraryProps) {
  const queryClient = useQueryClient();
  const unlock = useServerFn(unlockLibrary);
  const add = useServerFn(addBook);
  const remove = useServerFn(removeBook);
  const restore = useServerFn(restoreBook);

  const [passcode, setPasscode] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [message, setMessage] = useState("");
  const [lookupNote, setLookupNote] = useState("");
  const [filter, setFilter] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [year, setYear] = useState("");
  const [summary, setSummary] = useState("");
  const [isbn, setIsbn] = useState("");

  const settle = async (result: EditResult, done: string) => {
    if (!result.ok) {
      setMessage(MESSAGES[result.reason]);
      if (result.reason !== "failed") setUnlocked(false);
      return false;
    }
    setMessage(done);
    await queryClient.invalidateQueries({ queryKey });
    return true;
  };

  const unlockMutation = useMutation({
    mutationFn: () => unlock({ data: { passcode } }),
    onSuccess: (result) => {
      setUnlocked(result.ok);
      setMessage(result.ok ? "" : MESSAGES[result.reason]);
    },
    onError: () => setMessage(MESSAGES.failed),
  });
  const addMutation = useMutation({
    mutationFn: () =>
      add({
        data: { passcode, title, author, readYear: year ? Number(year) : null, summary, isbn },
      }),
    onSuccess: async (result) => {
      if (await settle(result, `“${title.trim()}” has moved in!`)) {
        setTitle("");
        setAuthor("");
        setYear("");
        setSummary("");
        setIsbn("");
        setLookupNote("");
        typed.current = { author: false, isbn: false, summary: false };
        lookedUp.current = "";
      }
    },
    onError: () => setMessage(MESSAGES.failed),
  });
  // Fields Anusha typed herself; the auto-fill never overwrites those.
  const typed = useRef({ author: false, isbn: false, summary: false });
  // The last title looked up, so tidying its capital letters doesn't ask the catalogue again.
  const lookedUp = useRef("");
  // As the title is typed, the author, cover number and summary fill in from the book catalogue.
  useEffect(() => {
    const wanted = title.trim();
    if (!unlocked || wanted.length < 3) {
      setLookupNote("");
      return;
    }
    if (wanted.toLocaleLowerCase() === lookedUp.current) return;
    let current = true;
    // Waits for a short pause in typing, so every keystroke doesn't ask the catalogue.
    const timer = setTimeout(() => {
      setLookupNote("Rummaging through the catalogue…");
      lookUpBook(wanted, "")
        .then((match) => {
          if (!current) return;
          lookedUp.current = wanted.toLocaleLowerCase();
          if (!match) {
            setLookupNote("No match yet. Keep typing, or fill it in yourself.");
            return;
          }
          if (!typed.current.author) setAuthor(match.author);
          if (!typed.current.isbn) setIsbn(match.isbn);
          if (!typed.current.summary) setSummary(match.summary);
          // Tidies the capital letters once the whole title has been typed.
          if (match.title.toLocaleLowerCase() === wanted.toLocaleLowerCase()) setTitle(match.title);
          setLookupNote(
            `Found “${match.title}”${match.author ? ` by ${match.author}` : ""}. Not the one? Keep typing.`,
          );
        })
        .catch(() => {
          if (current)
            setLookupNote("The book catalogue didn't answer. You can fill it in yourself.");
        });
    }, 500);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [title, unlocked]);
  const removeMutation = useMutation({
    mutationFn: (book: Book) => remove({ data: { passcode, bookId: book.id } }),
    onSuccess: (result, book) => settle(result, `“${book.title}” has left the building.`),
    onError: () => setMessage(MESSAGES.failed),
  });
  const restoreMutation = useMutation({
    mutationFn: (book: Book) => restore({ data: { passcode, bookId: book.id } }),
    onSuccess: (result, book) => settle(result, `“${book.title}” is back where it belongs.`),
    onError: () => setMessage(MESSAGES.failed),
  });

  const busy = addMutation.isPending || removeMutation.isPending || restoreMutation.isPending;
  const shown = books.filter((book) => matchesQuery(`${book.title} ${book.author}`, filter));

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="flex items-center justify-center gap-2 rounded-full border border-border bg-card/90 px-5 py-3 text-sm transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Pencil className="size-4 text-muted-foreground" aria-hidden /> Tidy the shelves
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto rounded-xl border-border bg-card p-6 shadow-lifted sm:p-8">
        <DialogTitle className="font-display text-2xl font-semibold">Tidy the shelves</DialogTitle>
        <DialogDescription>
          {unlocked
            ? "Adopt a new book, or send one packing."
            : "Whisper the secret word to add or remove books."}
        </DialogDescription>

        {!unlocked ? (
          <form
            className="mt-2 flex flex-wrap items-end gap-3"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              unlockMutation.mutate();
            }}
          >
            <div className="min-w-0 flex-1">
              <Label htmlFor="library-passcode">Passcode</Label>
              <Input
                id="library-passcode"
                type="password"
                autoComplete="current-password"
                required
                value={passcode}
                onChange={(event) => setPasscode(event.target.value)}
                className="mt-1.5"
              />
            </div>
            <Button type="submit" disabled={unlockMutation.isPending}>
              Open sesame
            </Button>
          </form>
        ) : (
          <>
            <form
              className="mt-2 grid gap-3 sm:grid-cols-2"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                addMutation.mutate();
              }}
            >
              <div className="sm:col-span-2">
                <Label htmlFor="new-title">Title</Label>
                <Input
                  id="new-title"
                  required
                  maxLength={200}
                  placeholder="Start typing a title and I'll fetch the rest"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className="mt-1.5"
                />
                {lookupNote ? (
                  <p role="status" className="mt-1.5 text-sm text-muted-foreground">
                    {lookupNote}
                  </p>
                ) : null}
              </div>
              <div>
                <Label htmlFor="new-author">Author</Label>
                <Input
                  id="new-author"
                  maxLength={200}
                  value={author}
                  onChange={(event) => {
                    typed.current.author = event.target.value !== "";
                    setAuthor(event.target.value);
                  }}
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="new-year">Year read</Label>
                <Input
                  id="new-year"
                  type="number"
                  min={1900}
                  max={2100}
                  placeholder="Blank if it's still unread"
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                  className="mt-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="new-isbn">ISBN (for the cover picture)</Label>
                <Input
                  id="new-isbn"
                  maxLength={20}
                  placeholder="Optional"
                  value={isbn}
                  onChange={(event) => {
                    typed.current.isbn = event.target.value !== "";
                    setIsbn(event.target.value);
                  }}
                  className="mt-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="new-summary">Summary</Label>
                <Textarea
                  id="new-summary"
                  maxLength={2000}
                  rows={3}
                  placeholder="Optional"
                  value={summary}
                  onChange={(event) => {
                    typed.current.summary = event.target.value !== "";
                    setSummary(event.target.value);
                  }}
                  className="mt-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={busy}>
                  <Plus /> Add to the shelves
                </Button>
              </div>
            </form>

            <div className="mt-4 border-t border-border pt-5">
              <Label htmlFor="edit-filter">Send a book packing</Label>
              <Input
                id="edit-filter"
                type="search"
                placeholder="Which one? Type a title or author…"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className="mt-1.5"
              />
              <ul className="mt-3 max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                {shown.map((book) => (
                  <li
                    key={book.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-display">{book.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {book.author} · {book.readYear ?? "TBR"}
                      </span>
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      aria-label={`Remove ${book.title}`}
                      onClick={() => removeMutation.mutate(book)}
                    >
                      <Trash2 /> Remove
                    </Button>
                  </li>
                ))}
                {!shown.length ? (
                  <li className="px-3 py-4 text-center text-sm text-muted-foreground">
                    Nobody here by that name.
                  </li>
                ) : null}
              </ul>
            </div>

            {removed.length ? (
              <div className="mt-2">
                <p className="text-sm font-medium">Books in exile</p>
                <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                  {removed.map((book) => (
                    <li
                      key={book.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2"
                    >
                      <span className="min-w-0 truncate font-display">{book.title}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        aria-label={`Put back ${book.title}`}
                        onClick={() => restoreMutation.mutate(book)}
                      >
                        <RotateCcw /> Put back
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}
        <p role="status" className="min-h-5 text-sm text-muted-foreground">
          {message}
        </p>
      </DialogContent>
    </Dialog>
  );
}
