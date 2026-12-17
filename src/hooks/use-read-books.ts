import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "library-read-books";

export function useReadBooks() {
  const [readIds, setReadIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setReadIds(parsed.filter((item): item is string => typeof item === "string"));
      }
    } catch {
      // Storage unavailable or corrupted: start with nothing read.
    }
  }, []);

  const setRead = useCallback((id: string, read: boolean) => {
    setReadIds((prev) => {
      const next = read ? [...new Set([...prev, id])] : prev.filter((item) => item !== id);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore: the tick still works for this visit.
      }
      return next;
    });
  }, []);

  return { readIds, setRead };
}
