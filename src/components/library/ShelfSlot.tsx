import { useSortable } from "@dnd-kit/sortable";
import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";

interface ShelfSlotProps {
  id: string;
  /** Unless a search is on, the book can be picked up and dropped elsewhere on its rack. */
  arranging: boolean;
  /** The room is drawn smaller than the window on desktop; movement is corrected for it. */
  zoom: number;
  delayMs: number;
  children: ReactNode;
}

/** One book's place on a rack. Its neighbours slide over to close the gap while a book is carried. */
export function ShelfSlot({ id, arranging, zoom, delayMs, children }: ShelfSlotProps) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({
    id,
    disabled: !arranging,
  });
  const style: CSSProperties = {
    animationDelay: `${delayMs}ms`,
    ...(transform ? { transform: `translate3d(${transform.x / zoom}px, 0, 0)` } : {}),
    ...(transition ? { transition } : {}),
  };

  return (
    <li
      ref={setNodeRef}
      className={cn(
        "shelf-slot",
        "book-in",
        arranging && "shelf-slot-arranging",
        isDragging && "shelf-slot-carried",
      )}
      style={style}
      {...(arranging ? listeners : {})}
    >
      {children}
    </li>
  );
}
