import { ArrowLeft, BookOpen, Download, ExternalLink } from "lucide-react";

import { MarkAsRead } from "@/components/library/MarkAsRead";
import { useEffect, useState } from "react";

import { BookCover } from "@/components/library/BookCover";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Book } from "@/data/books";
import { amazonHref, pdfHref } from "@/lib/library";
import { cn } from "@/lib/utils";

type FileState = "checking" | "ready" | "missing";

interface BookDetailProps {
  book: Book | null;
  isRead: boolean;
  queryKey: readonly string[];
  onClose: () => void;
}

function prefersNewTab() {
  return window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
}

export function BookDetail({ book, isRead, queryKey, onClose }: BookDetailProps) {
  const [reading, setReading] = useState(false);
  const [fileState, setFileState] = useState<FileState>("checking");
  const href = book ? pdfHref(book) : null;

  useEffect(() => {
    setReading(false);
    if (!href) return;
    let cancelled = false;
    setFileState("checking");
    fetch(href, { method: "HEAD" })
      .then((response) => {
        if (cancelled) return;
        const type = response.headers.get("content-type") ?? "";
        setFileState(response.ok && type.includes("pdf") ? "ready" : "missing");
      })
      .catch(() => {
        if (!cancelled) setFileState("missing");
      });
    return () => {
      cancelled = true;
    };
  }, [href]);

  return (
    <Dialog open={book !== null} onOpenChange={(open) => !open && onClose()}>
      {book && href ? (
        <DialogContent
          className={cn(
            "max-h-[92dvh] w-[calc(100%-1.5rem)] gap-0 overflow-y-auto rounded-xl border-border bg-card p-0 shadow-lifted",
            reading ? "flex h-[92dvh] max-w-5xl flex-col" : "max-w-3xl",
          )}
        >
          {reading ? (
            <>
              <div className="flex items-center gap-3 border-b border-border py-3 pr-12 pl-4">
                <Button variant="ghost" size="sm" onClick={() => setReading(false)}>
                  <ArrowLeft /> Back
                </Button>
                <DialogTitle className="min-w-0 truncate font-display text-base">
                  {book.title}
                </DialogTitle>
                <DialogDescription className="sr-only">Reading {book.title}</DialogDescription>
              </div>
              <iframe
                src={href}
                title={`${book.title} (PDF)`}
                className="w-full flex-1 rounded-b-xl bg-muted"
              />
            </>
          ) : (
            <div className="grid gap-6 p-6 sm:p-8 md:grid-cols-[230px_minmax(0,1fr)] md:gap-9">
              <div className="mx-auto w-40 md:w-full">
                <BookCover book={book} eager className="shadow-lifted" />
              </div>

              <div className="flex min-w-0 flex-col">
                <DialogTitle className="pr-6 font-display text-2xl leading-tight font-semibold sm:text-3xl">
                  {book.title}
                </DialogTitle>
                <p className="mt-1.5 text-muted-foreground">by {book.author}</p>

                <ul className="mt-4 flex flex-wrap gap-2">
                  {book.tags.map((tag) => (
                    <li
                      key={tag}
                      className="rounded-full border border-border bg-secondary px-3 py-0.5 text-xs text-secondary-foreground"
                    >
                      {tag}
                    </li>
                  ))}
                </ul>

                <p className="mt-5 text-xs tracking-widest text-muted-foreground uppercase">
                  The gist
                </p>
                <DialogDescription className="mt-1.5 text-base leading-relaxed text-foreground">
                  {book.description}
                </DialogDescription>

                {book.why ? (
                  <div className="mt-5 rounded-lg border border-dashed border-accent/70 bg-accent/15 px-4 py-3">
                    <p className="text-xs tracking-widest text-muted-foreground uppercase">
                      Why it's worth the lost sleep
                    </p>
                    <p className="mt-1 font-hand text-2xl leading-snug">{book.why}</p>
                  </div>
                ) : null}

                <div className="mt-6 flex flex-wrap gap-3">
                  {fileState === "ready" ? (
                    <>
                      <Button asChild>
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(event) => {
                            if (prefersNewTab()) return;
                            event.preventDefault();
                            setReading(true);
                          }}
                        >
                          <BookOpen /> Read
                        </a>
                      </Button>
                      <Button asChild variant="outline">
                        <a href={href} download={book.pdf}>
                          <Download /> Download
                        </a>
                      </Button>
                    </>
                  ) : null}
                  <Button asChild variant="outline">
                    <a href={amazonHref(book)} target="_blank" rel="noopener noreferrer">
                      <ExternalLink />
                      Hunt it down on Amazon
                    </a>
                  </Button>
                  {book.readOnlineUrl ? (
                    <Button asChild variant="outline">
                      <a href={book.readOnlineUrl} target="_blank" rel="noopener noreferrer">
                        <ExternalLink />
                        Read it free (legally!)
                      </a>
                    </Button>
                  ) : null}
                </div>

                <p className="mt-6 text-sm text-muted-foreground">
                  {isRead ? `Devoured in ${book.readYear}` : "Still waiting its turn"}
                </p>
                {isRead ? null : <MarkAsRead key={book.id} book={book} queryKey={queryKey} />}
              </div>
            </div>
          )}
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
