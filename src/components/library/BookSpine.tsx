import { useEffect, useRef, useState } from "react";

import type { Book } from "@/data/books";
import { coverSrc } from "@/lib/library";

/** The edge of a book as it stands on the shelf: a slice of its real cover. */
export function BookSpine({ book, eager = false }: { book: Book; eager?: boolean }) {
  const src = coverSrc(book);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  // An image can fail before the page becomes interactive, so check once on mount too.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth < 2) setFailed(true);
  }, []);

  return (
    <span className="book-spine-face" style={{ backgroundColor: book.coverColor }}>
      {src && !failed ? (
        <img
          ref={imgRef}
          src={src}
          alt=""
          width={400}
          height={600}
          loading={eager ? "eager" : "lazy"}
          onError={() => setFailed(true)}
          onLoad={(event) => {
            if (event.currentTarget.naturalWidth < 2) setFailed(true);
          }}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        // Only when the cover picture is missing, so the book can still be told apart.
        <span data-testid="spine-fallback" className="spine-title">
          {book.title}
        </span>
      )}
    </span>
  );
}
