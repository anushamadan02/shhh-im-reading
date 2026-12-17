<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Names, personal notes and the starting book entries live in `src/data/books.ts`; components never hard-code them. Why: the owner edits content in one file.
- Books added or removed in the app are rows in the Lovable Cloud table `library_edits`, merged over the starting list by `applyEdits` in `src/lib/library-edits.ts`. Why: edits must persist without changing code.
- The book order is saved per section in the Lovable Cloud table `library_order` and applied by `applyOrder` in `src/lib/library-edits.ts`. Why: the arrangement must persist and stay independent of the starting list.
- All library reads and writes run in the browser through `src/lib/library-store.ts`; there are no server functions or edge functions for them. Why: the site is hosted as static files on GitHub Pages.
- Library writes call `SECURITY DEFINER` database functions (`library_add_book`, `library_remove_book`, `library_mark_read`, `library_restore_book`) that check the passcode against the bcrypt hash in `library_secret`; the tables have no public write policy. Why: only the owner may edit, with no server to check it.
- The passcode is changed only with the service-role-only function `library_set_passcode`. Why: the hash in the database is the single source of truth.
- Exception: `library_save_order` needs no passcode and keeps a bounded list of distinct, plain book ids; `applyOrder` ignores ids that are not on the rack. Why: the owner wants any visitor to rearrange racks.
- Root-relative URLs (hosted pictures, `/books/` PDFs, the favicon) go through `sitePath` in `src/lib/site-path.ts`, and the router's `basepath` is `import.meta.env.BASE_URL`. Why: GitHub Pages serves the site from a sub-folder.
- The GitHub Pages copy is built by `scripts/build-pages.sh <base>` (SPA shell, pictures copied in) and pushed to the `gh-pages` branch. Why: Pages serves static files only.
- Book PDFs are static files in `public/books/`, named by each book's `pdf` field. Why: no backend is needed to serve them.
