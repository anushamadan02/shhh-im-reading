const COLORS = ["bg-accent", "bg-wood", "bg-star", "bg-wood-light", "bg-primary"] as const;
const PIECES = Array.from({ length: 56 }, (_, i) => i);

/** A gentle, one-off shower of paper confetti. Hidden for visitors who prefer reduced motion. */
export function Confetti() {
  return (
    <div
      aria-hidden
      data-testid="confetti"
      className="pointer-events-none fixed inset-0 z-[60] overflow-hidden motion-reduce:hidden"
    >
      {PIECES.map((i) => (
        <span
          key={i}
          className={`confetti-piece absolute top-0 block ${COLORS[i % COLORS.length] ?? "bg-accent"} ${i % 3 === 0 ? "rounded-full" : "rounded-[1px]"}`}
          style={{
            left: `${(i * 37) % 100}%`,
            width: `${6 + (i % 4) * 2}px`,
            height: `${8 + (i % 3) * 4}px`,
            animationDelay: `${(i % 14) * 0.16}s`,
            animationDuration: `${3.6 + (i % 5) * 0.5}s`,
          }}
        />
      ))}
    </div>
  );
}
