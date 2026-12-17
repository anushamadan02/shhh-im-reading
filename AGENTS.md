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
- Library writes go through server functions that check the `LIBRARY_PASSCODE` secret; the tables have no public write policy. Why: only the owner may edit.
- Exception: saving the book order needs no passcode; `saveOrder` keeps only that section's real book ids via `cleanOrder`. Why: the owner wants any visitor to rearrange racks.
- Book PDFs are static files in `public/books/`, named by each book's `pdf` field. Why: no backend is needed to serve them.
