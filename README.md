# Anusha's book nook

A coastal reading library with searchable wooden racks, real book covers, summaries, Amazon links, and a reading journey.

## Website

The full app includes server-side editing and shared saving. Its final public hosting setup is pending; a static-only host cannot run those features by itself.

- GitHub Pages: https://anushamadan02.github.io/Anusha_Library/

The full source is included in this repository. GitHub Pages hosting has not yet been configured.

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

The app requires the connected Cloud environment for persistent reads and writes. Private environment settings and the library passcode are deliberately excluded from this repository; do not commit them. Private credentials belong in the hosting environment.

```sh
bun run test --maxWorkers=2
bun run build
```

## Content and deployment

Starting books and library names are in `src/data/books.ts`. Live additions, removals, reading years, and rack order are stored in the connected cloud service, not in the source export. Media pointers in `src/assets/` refer to hosted assets.

Source changes need deploying before they appear on the full website. This repository is a source export, not an automatic two-way sync.

A GitHub Pages deployment requires a static frontend and separate hosting for server-side functionality.
