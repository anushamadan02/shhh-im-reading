import { useEffect, useRef, useState } from "react";

import type { Book } from "@/data/books";
import { coverSrc } from "@/lib/library";
import { cn } from "@/lib/utils";

interface BookCoverProps {
  book: Book;
  className?: string;
  eager?: boolean;
}

export function BookCover({ book, className, eager = false }: BookCoverProps) {
  const src = coverSrc(book);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  // An image can fail before the page becomes interactive, so check once on mount too.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth < 2) setFailed(true);
  }, []);

  return (
    <div
      className={cn("relative aspect-[2/3] w-full overflow-hidden rounded-[3px]", className)}
      style={{ backgroundColor: book.coverColor }}
    >
      {/* Fallback cover: sits underneath and shows if the image is missing. */}
      <div
        aria-hidden
        data-testid="fallback-cover"
        className="absolute inset-0 flex flex-col justify-between p-[9%] text-primary-foreground"
      >
        <div className="absolute inset-[5%] rounded-[2px] border border-primary-foreground/30" />
        <p className="relative mt-[12%] font-display text-[clamp(0.85rem,1.1em,1.6rem)] leading-tight font-semibold text-balance">
          {book.title}
        </p>
        <p className="relative text-[0.7em] tracking-wide uppercase opacity-80">{book.author}</p>
      </div>

      {src && !failed ? (
        <img
          ref={imgRef}
          src={src}
          alt={`Cover of ${book.title}`}
          width={400}
          height={600}
          loading={eager ? "eager" : "lazy"}
          onError={() => setFailed(true)}
          onLoad={(event) => {
            if (event.currentTarget.naturalWidth < 2) setFailed(true);
          }}
          className={cn(
            "absolute inset-0 size-full",
            book.coverFit === "contain" ? "bg-letterbox object-contain" : "object-cover",
          )}
        />
      ) : null}

      {/* Soft spine highlight */}
      <div aria-hidden className="book-spine pointer-events-none absolute inset-0" />
    </div>
  );
}
