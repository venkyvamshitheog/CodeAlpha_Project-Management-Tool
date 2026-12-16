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

- Board data (projects, members, tasks, comments, notifications) is read and written from the browser client under row-level security; queries live in `src/lib/board.ts` as queryOptions. Why: access is fully decided by membership policies, so no server functions are needed.
- Adding a project member goes through the `add_project_member` database function, never a direct insert. Why: it looks people up by email without exposing other users' profiles.
- Notifications are created only by database triggers. Why: every write path then notifies consistently.
- Live updates subscribe per project in `src/hooks/use-project-realtime.ts` and invalidate query keys; unfiltered DELETE events are checked against the cache first. Why: delete events cannot be filtered server-side.
- Signed-in pages live under `src/routes/_authenticated/`; the user comes from that layout's route context via `useCurrentUser`.
