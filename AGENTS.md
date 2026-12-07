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
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->
- Team access: roles live in public.user_roles (admin/membro); team management runs through admin-checked server functions in src/lib/equipe.functions.ts; login uses usernames mapped to internal emails in src/lib/usuario.ts. Why: signup is disabled, only admins add people.
- Reuse Cadastro for trip creation and editing, preserving the trip ID and replacing the saved row after success; this avoids duplicated trips and keeps attachments intact.
- Keep product aggregation and invoice search in browser-safe pure helpers in viagens.ts; search visibility and eligible calculation totals are separate so open trips remain searchable.
- Google Sheets backups share one server-only routine between the admin button and the scheduled callback; filter existing IDs before append-only writes and keep connector credentials and the spreadsheet ID out of source. Why: manual and daily backups must behave identically without duplicating trips or exposing credentials.
- Keep sidebar ordering in a browser-safe helper and persist the normalized order locally after explicit reordering; this preserves every tab without changing shared data.
- Define shared contrast palettes and glass gradients as semantic CSS tokens; theme-specific surface overrides must reuse those tokens to keep controls legible without changing behavior.
