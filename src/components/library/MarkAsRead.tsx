import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { library } from "@/data/books";
import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Book } from "@/data/books";
import { markBookRead } from "@/lib/library-edits.functions";
import { rememberedPasscode, rememberPasscode } from "@/lib/passcode-memory";

const MESSAGES = {
  passcode: "Nope, that's not the secret word.",
  setup: "This library doesn't have a secret word yet.",
  failed: "Hmm, that didn't stick. Try again?",
} as const;

/** For a book still to be read: tick it off, say which year, and it moves to the read racks. */
export function MarkAsRead({ book, queryKey }: { book: Book; queryKey: readonly string[] }) {
  const queryClient = useQueryClient();
  const markRead = useServerFn(markBookRead);
  const [asking, setAsking] = useState(false);
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const [passcode, setPasscode] = useState(rememberedPasscode);
  const [message, setMessage] = useState("");

  const mutation = useMutation({
    mutationFn: () => markRead({ data: { passcode, bookId: book.id, readYear: Number(year) } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        if (result.reason === "passcode") rememberPasscode("");
        setMessage(MESSAGES[result.reason]);
        return;
      }
      rememberPasscode(passcode);
      await queryClient.invalidateQueries({ queryKey });
    },
    onError: () => setMessage(MESSAGES.failed),
  });

  if (!asking) {
    return (
      <div className="mt-3">
        <Button variant="outline" size="sm" onClick={() => setAsking(true)}>
          <Check /> Ta-da, I've read this!
        </Button>
      </div>
    );
  }

  return (
    <form
      className="mt-3 rounded-lg border border-border bg-secondary/50 p-4"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        setMessage("");
        mutation.mutate();
      }}
    >
      <p className="text-sm font-medium">Ooh, which year did you finish it?</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="read-year">Year</Label>
          <Input
            id="read-year"
            type="number"
            inputMode="numeric"
            min={1900}
            max={2100}
            required
            value={year}
            onChange={(event) => setYear(event.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="read-passcode">Passcode</Label>
          <Input
            id="read-passcode"
            type="password"
            autoComplete="current-password"
            required
            value={passcode}
            onChange={(event) => setPasscode(event.target.value)}
          />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="submit" size="sm" disabled={mutation.isPending}>
          <Check /> {mutation.isPending ? "Shuffling it over…" : `Off to ${library.readRackName}!`}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(false)}>
          Never mind
        </Button>
      </div>
      {message ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {message}
        </p>
      ) : null}
    </form>
  );
}
