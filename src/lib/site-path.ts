/** Prefixes a root path ("/books/x.pdf") with the folder the site is served from, e.g. on GitHub Pages. */
export function sitePath(path: string): string {
  return `${import.meta.env.BASE_URL.replace(/\/+$/, "")}${path}`;
}
