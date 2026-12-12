# Workspace backend

`api/workspace.ts` exports Web Request `GET` and `POST` handlers used by both Vite and the published app. From the project root:

```sh
npm ci
npm run dev
```

Leave `DATABASE_URL` unset to use `.pglite/`. One dev process at a time can open that directory. Local requests always use the simulated person in `cursor/identity.dev.ts`, not request-provided identity headers. The initial local directory includes example IT support sessions (`sample: true`). Anyone with access to the dev server acts as that viewer. Keep it on a trusted loopback interface, especially with integrations enabled.

For Postgres, use an application-specific `DATABASE_URL` and run `node scripts/migrate.mjs` before serving. The build runs this automatically. Use `DATABASE_URL_UNPOOLED` for migration locking when the runtime uses a transaction pooler. Add new numbered SQL files rather than changing published migrations. Hosted runtime requires Postgres and a signed Cursor person identity. It separates app, preview/production stage and Cursor team (or private viewer); an empty directory starts without examples. The first user can create a team.

## API

`GET /api/workspace` returns the viewer name, visible teams, authorized applications, personal sessions newest first, and `live` and `sample` flags. `POST` accepts JSON up to 64 KiB and returns the same state on success, or `{ "error": "…" }` on failure. Browser writes must be same-origin. Each body has `action` plus the following fields:

| Action | Fields |
| --- | --- |
| `createTeam` | `name` |
| `join` | `teamId` |
| `approve`, `deny`, `promote` | `teamId`, `memberId` |
| `createApp` | `teamId`, `name`, `type`, optional `context`, `browser` |
| `configure` | `teamId`, `appId`, changed `context`, `browser`, `name` or `type` |
| `grant` | `teamId`, `appId`, `memberId` (toggles access) |
| `send` | `prompt`, optional `appId`, `sessionId`, `mode` (`Ask`, `Plan` or `Agent`) |
| `delete` | `sessionId` |

Only leads manage their team, review requests, configure apps or toggle grants. Team membership alone does not grant access to any app. A member sees only granted apps and loses visibility of their related sessions when access is revoked. Leads can access every app on their team but cannot read another person's sessions. Treat app context as shared reference material, never as a secret store.

Omit `sessionId` to start a conversation. An empty `appId` means general assistance; existing sessions cannot switch apps. The server commits the pending prompt before inference. Poll `GET` while the original `POST` waits. Each result must match the pending run ID, so a deleted session stays deleted. Deletion does not cancel an external request or erase independent provider or worker logs or memory. Abandoned requests expire on the next read after 11 minutes. Limits per viewer: 100 sessions, 100 messages per session and three concurrent sends. Prompt and context each accept up to 12,000 UTF-16 code units.

## Assistant runtime

- `OPS_PYTHON` locally selects a trusted Python executable. The server runs `-m worker` from the project root with a ten-minute timeout. It writes a JSON task containing server-authorized IDs, app context, browser permission, recent history, prompt and mode to stdin and expects `{ "text": "…" }` on stdout. The `general`/`general` ID pair is reserved for unscoped conversations; do not configure integrations for it.
- Without the worker, Optima runs a sample harness over fixture incidents, changes, requests and CMDB rows. It never calls ServiceNow. When `OPENAI_API_KEY` is set in the server environment, OpenAI must call those sample tools before answering. `OPENAI_MODEL` defaults to `gpt-4.1-mini`. Requests use `store: false`. A missing key uses the same fixtures without calling OpenAI.
- Without a key, the server offers offline guidance if no worker answers. `live` indicates configuration (worker executable or provider key), not a successful provider health check.

## Checks

```sh
node --import tsx --test server/workspace.test.ts
npx tsc --ignoreConfig --strict --skipLibCheck --types node --module nodenext --target es2023 --noEmit server/*.ts api/workspace.ts
npx oxlint api/workspace.ts server scripts/migrate.mjs
```

The tests use in-memory PGlite, a temporary worker fixture and a stubbed provider. They do not call paid services or access the development database.
