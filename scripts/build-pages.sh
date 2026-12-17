#!/usr/bin/env bash
# Builds the static copy of the library for GitHub Pages into ./pages-site (git-ignored).
# Usage: scripts/build-pages.sh /shhh-im-reading/ [where-to-fetch-pictures-from]
set -euo pipefail
base="${1:?base path such as /shhh-im-reading/}"
pictures="${2:-http://localhost:8080}"
out="${PAGES_OUT:-pages-site}"

PAGES_BASE="$base" bunx vite build
rm -rf "$out" && mkdir -p "$out"
cp -R dist/client/. "$out/"
rm -f "$out/_headers"
# The page shell is the whole site: one page, rendered in the browser.
mv "$out/_shell.html" "$out/index.html"
cp "$out/index.html" "$out/404.html"
# GitHub Pages skips folders that start with an underscore unless this file exists.
touch "$out/.nojekyll"
# The pictures are hosted assets; a static site needs its own copies.
for pointer in src/assets/*.asset.json; do
  path="$(sed -n 's/.*"url": "\(.*\)".*/\1/p' "$pointer")"
  mkdir -p "$out$(dirname "$path")"
  curl -fsS "$pictures$path" -o "$out$path"
done
