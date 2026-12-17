import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy } from "@dnd-kit/sortable";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Search } from "lucide-react";
import { useState, type CSSProperties } from "react";

import { BookCover } from "@/components/library/BookCover";
import { BookSpine } from "@/components/library/BookSpine";
import { BookDetail } from "@/components/library/BookDetail";
import { EditLibrary } from "@/components/library/EditLibrary";
import { ShelfSlot } from "@/components/library/ShelfSlot";
import coastalRoom from "@/assets/coastal-library-room.asset.json";
import hydrangeas from "@/assets/coastal-hydrangeas-grounded.asset.json";
import seashellJar from "@/assets/last-rack-seashell-jar.asset.json";
import brassClock from "@/assets/last-rack-brass-clock.asset.json";
import moneyPlant from "@/assets/bottom-rack-money-plant.asset.json";
import globe from "@/assets/bottom-rack-globe.asset.json";
import ship from "@/assets/first-rack-ship.asset.json";
import { books as startingBooks, library } from "@/data/books";
import {
  BOOKS_PER_SHELF,
  bookSize,
  readingRacks,
  searchBooks,
  splitIntoShelves,
} from "@/lib/library";
import {
  applyEdits,
  applyOrder,
  moveBook,
  readYears,
  removedBooks,
  type LibraryOrder,
} from "@/lib/library-edits";
import { getLibraryEdits, getLibraryOrder, saveLibraryOrder } from "@/lib/library-edits.functions";

/** Ornaments for the three original racks, top to bottom. Racks added later carry none. */
const START_DECOR = [
  { src: hydrangeas.url, width: 1089, height: 1319 },
  { src: moneyPlant.url, width: 552, height: 720 },
  { src: seashellJar.url, width: 405, height: 900 },
];
const END_DECOR = [
  { src: ship.url, width: 605, height: 900 },
  { src: globe.url, width: 404, height: 640 },
  { src: brassClock.url, width: 464, height: 900 },
];

const editsQuery = queryOptions({
  queryKey: ["library-edits"] as const,
  queryFn: () => getLibraryEdits(),
});

const orderQuery = queryOptions({
  queryKey: ["library-order"] as const,
  queryFn: () => getLibraryOrder(),
});

const pageTitle = `${library.friendName}'s ${library.placeName}`;
const pageDescription =
  "Books I've devoured, books still giving me the side-eye, and shelves you're welcome to shuffle.";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { q?: string; year?: string } => ({
    ...(typeof search["q"] === "string" && search["q"] ? { q: search["q"] } : {}),
    ...(typeof search["year"] === "string" && search["year"] ? { year: search["year"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: pageTitle },
      { name: "description", content: pageDescription },
      { property: "og:title", content: pageTitle },
      { property: "og:description", content: pageDescription },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(editsQuery),
      context.queryClient.ensureQueryData(orderQuery),
    ]),
  errorComponent: () => (
    <p className="p-10 text-center text-muted-foreground">
      The library door is stuck. Give the page a refresh and it should budge.
    </p>
  ),
  notFoundComponent: () => (
    <p className="p-10 text-center text-muted-foreground">This shelf wandered off somewhere.</p>
  ),
  component: Index,
});

function Index() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [openId, setOpenId] = useState<string | null>(null);
  const { data: edits } = useSuspenseQuery(editsQuery);
  const { data: order } = useSuspenseQuery(orderQuery);
  const queryClient = useQueryClient();
  const saveOrder = useServerFn(saveLibraryOrder);
  const [arrangeNote, setArrangeNote] = useState("");
  const [zoom, setZoom] = useState(1);
  const sensors = useSensors(
    // A small move starts carrying a book, so a plain click still opens it.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // On touch, press and hold, so swiping still scrolls the rack.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );
  const orderMutation = useMutation({
    mutationFn: (input: { section: "unread" | "read"; bookIds: string[] }) =>
      saveOrder({ data: input }),
    onSuccess: async (result) => {
      if (result.ok) {
        setArrangeNote("");
        return;
      }
      setArrangeNote("Oops, that shuffle didn't stick. Try again?");
      await queryClient.invalidateQueries({ queryKey: orderQuery.queryKey });
    },
    onError: async () => {
      setArrangeNote("Oops, that shuffle didn't stick. Try again?");
      await queryClient.invalidateQueries({ queryKey: orderQuery.queryKey });
    },
  });
  const unsorted = applyEdits(startingBooks, edits);
  // A book keeps the size of its starting place, so it doesn't change shape when it is moved.
  const startingRacks = readingRacks(unsorted);
  const slotOf = new Map(
    [...startingRacks.unread, ...startingRacks.read].flatMap((rack) =>
      rack.map((book, index) => [book.id, index] as const),
    ),
  );
  const books = applyOrder(unsorted, order);
  const years = readYears(books).map(String);
  const openBook = books.find((book) => book.id === openId) ?? null;
  const year = years.includes(search.year ?? "") ? (search.year ?? "all") : "all";
  const matching = searchBooks(books, search.q ?? "", year);
  const shelves = readingRacks(matching);
  const typedSearch = Boolean(search.q?.trim());
  const found = splitIntoShelves(matching, BOOKS_PER_SHELF);
  const racks = typedSearch
    ? // A typed search gathers every match onto one plain rack, with no rack names.
      (found.length ? found : [[]]).map((items, index) => ({
        key: `found-${index}`,
        title: index === 0 ? "Search results" : "Search results, continued",
        subtitle: "",
        showTitle: false,
        decor: null,
        wide: true,
        items,
        total: items.length,
      }))
    : [
        // A chosen year shows only books read that year, so the to-be-read rack steps aside.
        ...(year === "all" ? shelves.unread : []).map((items, index) => ({
          key: `unread-${index}`,
          title: index === 0 ? library.unreadRackName : `${library.unreadRackName}, continued`,
          subtitle: index === 0 ? "Patiently judging me from the shelf" : "",
          showTitle: index === 0,
          decor: index === 0 ? 0 : null,
          wide: false,
          items,
          total: index === 0 ? matching.filter((book) => !book.readYear).length : items.length,
        })),
        ...shelves.read.map((items, index) => ({
          key: `read-${index}`,
          title: index === 0 ? library.readRackName : `${library.readRackName}, continued`,
          showTitle: index === 0,
          subtitle: "",
          // Only the three original racks carry ornaments; racks added later hold books only.
          decor: index < 2 ? index + 1 : null,
          wide: true,
          items,
          total: index === 0 ? matching.filter((book) => book.readYear).length : items.length,
        })),
      ];
  const readCount = books.filter((book) => book.readYear).length;
  const searching = typedSearch || year !== "all";
  // Anyone may carry a book along its rack, except while a search narrows the shelves.
  const arranging = !searching;

  const dropBook = (event: DragEndEvent) => {
    const movedId = String(event.active.id);
    const targetId = event.over ? String(event.over.id) : movedId;
    if (!arranging || movedId === targetId) return;
    // A book stays on the rack it was picked up from.
    const rack = racks.find((entry) => entry.items.some((book) => book.id === movedId));
    if (!rack || !rack.items.some((book) => book.id === targetId)) return;
    const section = rack.wide ? "read" : "unread";
    const sectionIds = books
      .filter((book) => Boolean(book.readYear) === rack.wide)
      .map((book) => book.id);
    const bookIds = moveBook(sectionIds, movedId, targetId);
    queryClient.setQueryData<LibraryOrder>(orderQuery.queryKey, (previous) => ({
      unread: previous?.unread ?? [],
      read: previous?.read ?? [],
      [section]: bookIds,
    }));
    setArrangeNote("");
    orderMutation.mutate({ section, bookIds });
  };

  return (
    <div className="library-room min-h-screen">
      <img
        src={coastalRoom.url}
        alt=""
        aria-hidden
        width={1792}
        height={1008}
        fetchPriority="high"
        className="coastal-room-backdrop"
      />
      <header className="relative mx-auto max-w-5xl px-6 pt-12 pb-8 text-center sm:pt-16">
        <p className="archive-label text-primary">Shhh… the books are gossiping</p>
        <h1 className="mt-6 leading-tight font-normal text-balance">
          <span className="block font-welcome text-2xl text-primary sm:text-4xl">
            {library.welcomeLine}
          </span>
          <span className="mt-2 block font-script text-5xl sm:text-7xl">
            {library.friendName}'s {library.placeName}
          </span>
        </h1>
        <p className="mt-4 text-sm text-muted-foreground sm:text-base">
          {readCount} books devoured. {books.length - readCount} still giving me the side-eye.
        </p>
      </header>
      <main className="relative mx-auto max-w-[1500px] px-4 pb-16 sm:px-10">
        <div className="mx-auto grid max-w-4xl gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
          <label className="flex min-w-0 items-center gap-3 rounded-full border border-border bg-card/90 px-5 py-3 shadow-book">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="sr-only">Search books</span>
            <input
              type="search"
              value={search.q ?? ""}
              placeholder="Hunt down a title, author, or year…"
              className="min-w-0 w-full bg-transparent text-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              onChange={(event) => {
                void navigate({
                  to: ".",
                  search: (prev) => ({
                    ...(prev.year ? { year: prev.year } : {}),
                    ...(event.target.value ? { q: event.target.value } : {}),
                  }),
                  replace: true,
                  resetScroll: false,
                });
              }}
            />
          </label>
          <label className="flex items-center justify-center gap-2 rounded-full border border-border bg-card/90 px-4 py-3 text-sm">
            <span>Devoured in</span>
            <select
              aria-label="Year read"
              value={year}
              className="bg-transparent outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              onChange={(event) => {
                void navigate({
                  to: ".",
                  search: (prev) => ({
                    ...(prev.q ? { q: prev.q } : {}),
                    ...(event.target.value !== "all" ? { year: event.target.value } : {}),
                  }),
                  replace: true,
                  resetScroll: false,
                });
              }}
            >
              <option value="all">Any old year</option>
              {years.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <EditLibrary
            books={books}
            removed={removedBooks(startingBooks, edits)}
            queryKey={editsQuery.queryKey}
          />
        </div>
        <p aria-live="polite" className="mt-4 min-h-5 text-center text-sm text-muted-foreground">
          {searching
            ? matching.length
              ? `Aha! ${matching.length} ${matching.length === 1 ? "book" : "books"} came out of hiding`
              : "Not a single book raised its hand. Try another title, author, or year."
            : ""}
        </p>
        {arrangeNote ? (
          <p role="alert" className="mt-1 text-center text-sm text-destructive">
            {arrangeNote}
          </p>
        ) : null}
        <DndContext
          id="library-racks"
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={() => {
            const room = document.querySelector(".library-room");
            setZoom(room ? Number.parseFloat(getComputedStyle(room).zoom) || 1 : 1);
          }}
          onDragEnd={dropBook}
        >
          <div className="shelf-stack mt-8">
            {racks.map((rack, rackIndex) => {
              const start = rack.decor === null ? undefined : START_DECOR[rack.decor];
              const end = rack.decor === null ? undefined : END_DECOR[rack.decor];
              return (
                <section
                  key={rack.key}
                  aria-label={rack.title}
                  className={rack.wide ? undefined : "mx-auto w-full max-w-[1072px]"}
                >
                  <div className="text-center">
                    {rack.showTitle ? (
                      <h2 className="font-display text-2xl italic sm:text-3xl">{rack.title}</h2>
                    ) : null}
                    {rack.subtitle ? (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {rack.subtitle} · {rack.total} books
                      </p>
                    ) : null}
                  </div>
                  <div
                    className="rack-scroll"
                    tabIndex={0}
                    role="group"
                    aria-label={`${rack.title} — scroll to explore books`}
                  >
                    <ul
                      className="spine-row"
                      style={
                        {
                          "--fit": Math.min(
                            0.8,
                            (rack.wide ? 15.5 : 10.2) / Math.max(1, rack.items.length),
                          ),
                        } as CSSProperties
                      }
                    >
                      {rack.items.length > 0 && start ? (
                        <li className="shelf-decor shelf-plant" aria-hidden>
                          <img src={start.src} alt="" width={start.width} height={start.height} />
                        </li>
                      ) : null}
                      <SortableContext
                        items={rack.items.map((book) => book.id)}
                        strategy={horizontalListSortingStrategy}
                      >
                        {rack.items.map((book, index) => {
                          const size = bookSize(slotOf.get(book.id) ?? index);
                          return (
                            <ShelfSlot
                              key={book.id}
                              id={book.id}
                              arranging={arranging}
                              zoom={zoom}
                              delayMs={index * 35}
                            >
                              <button
                                type="button"
                                onClick={() => setOpenId(book.id)}
                                aria-label={`${book.title} by ${book.author}${book.readYear ? ` (read in ${book.readYear})` : ""}`}
                                className="shelf-book"
                                style={
                                  {
                                    "--w": `${size.width}px`,
                                    "--h": `${size.height}px`,
                                  } as CSSProperties
                                }
                              >
                                <span className="book-body">
                                  <BookSpine book={book} eager={rackIndex % 2 === 0} />
                                  <span className="book-cover-face" aria-hidden>
                                    <BookCover
                                      book={book}
                                      eager={rackIndex % 2 === 0}
                                      className="aspect-auto h-full"
                                    />
                                  </span>
                                </span>
                              </button>
                              <span className="book-label" aria-hidden>
                                <span className="book-label-text">
                                  <span className="book-label-title">{book.title}</span>
                                  <span className="book-label-author">{book.author}</span>
                                </span>
                              </span>
                            </ShelfSlot>
                          );
                        })}
                      </SortableContext>
                      {rack.items.length > 0 && end ? (
                        <li className="shelf-decor shelf-globe" aria-hidden>
                          <img
                            src={end.src}
                            alt=""
                            width={end.width}
                            height={end.height}
                            loading={rackIndex === 0 ? "eager" : "lazy"}
                          />
                        </li>
                      ) : null}
                      {!rack.items.length ? (
                        <li className="py-14 text-center text-sm text-muted-foreground">
                          No matching books on this rack.
                        </li>
                      ) : null}
                    </ul>
                  </div>
                  <div className="shelf-board" aria-hidden />
                  <p className="mt-5 text-center text-xs text-muted-foreground sm:hidden">
                    Psst… swipe the rack, there's more
                  </p>
                </section>
              );
            })}
          </div>
        </DndContext>
      </main>
      <footer className="border-t border-border px-5 py-8 text-center text-sm text-muted-foreground">
        {library.friendName}'s reading journey · One book at a time.
      </footer>
      <BookDetail
        book={openBook}
        isRead={Boolean(openBook?.readYear)}
        queryKey={editsQuery.queryKey}
        onClose={() => setOpenId(null)}
      />
    </div>
  );
}
