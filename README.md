# Anusha's book nook

A coastal reading library with searchable wooden racks, real book covers, summaries, Amazon links, and a reading journey.

## Website

https://anushamadan02.github.io/shhh-im-reading/

The site is served as static files from the `gh-pages` branch. Reading, searching and rearranging work for everyone; adding, removing and marking books as read ask for the owner's passcode, which the database checks.

## Features

- Partial and typo-tolerant title, author, and reading-year search.
- Racks that grow as books are added.
- Drag books within their rack; shared order saves automatically.
- Passcode-protected adding, removing, and marking books as read.
- Automatic book-detail lookup while typing a title.

## Local development

Install Bun, then run:

```sh
bun install
bun run dev
```

The app reads and saves through its cloud database. Create a `.env` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (both public values). The library passcode is never stored in this repository.

```sh
bun run test --maxWorkers=2
bun run build
```

## Content and deployment

Starting books and library names are in `src/data/books.ts`. Books added or removed on the site, reading years and rack order are stored in the cloud database, so they need no rebuild.

To rebuild the GitHub Pages copy, run the dev server and then:

```sh
scripts/build-pages.sh /shhh-im-reading/
```

The static site is written to `pages-site/`; its contents go on the `gh-pages` branch.
