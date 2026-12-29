# AGENTS.md — Entry Point for AI Agents

This file is the entry point for repository-wide coding rules, read automatically
by AI coding agents (ZCode, Claude Code, Cursor, Codex, …).

**Mandatory:** before starting any task that writes or modifies code, read **all**
the rule files listed below. Rules are mandatory, override default habits, and
apply to new code and refactors alike.

## Repository Structure

The repository is split into two top-level domains:

- `clients/` — Bun workspace (`workspaces: ["packages/*", "apps/*"]`):
  - `clients/apps/main-frontend/` — Social media web application (TanStack Start +
    file-based `@tanstack/react-router` in `src/routes/` generating
    `src/routeTree.gen.ts`, React 19, Tailwind CSS v4, shadcn/Radix UI,
    TanStack Query, TanStack Form, Jotai, Paraglide i18n `en`/`fr`, port `3000`).
    - `src/core/` — App infrastructure: `components/ui/` (design system,
      `BaseAlertDialog`, `EmptyBlock`, `ExceptionBlock`, `FullPageLoader`,
      `NiceModal`, …), `components/partials/`, `hooks/` (`useDebounceValue`,
      `useIntersectionObserver`, `useMediaQuery`, `useSelectFiles`, `useTheme`),
      `http-clients/` (`baseHttpClient`, `httpClient`), `configs/`, `constants/`,
      `integrations/`, `lib/`, `utils/`.
    - `src/features/` — Domain features (`authentication`, `bookmark`, `chat`,
      `comment`, `notification`, `post`, `report`, `report-reason`, `search`,
      `session`, `setting`, `user`).
    - `messages/<domain>/{en,fr}.json` — Paraglide translation catalogs across
      `authentication`, `bookmarks`, `comments`, `common`, `discussions`, `home`,
      `legal`, `notifications`, `posts`, `profile`, `reports`, `search`, `settings`.
- `backend/` — Microservices architecture (each service is a standalone Bun +
  Elysia + Zod v4 project; PostgreSQL services use Prisma 7 + `@prisma/adapter-pg`,
  `session` uses Redis):
  - `backend/api-gateway/` (Port `8000`) — Centralized API Gateway: CORS
    (`@elysiajs/cors`), public route proxying via `services.json`, blocks all
    `/internal/*` paths (404, including `OPTIONS`), verifies user sessions
    (`Authorization: Session <sessionId>.<sessionToken>` via
    `POST /internal/session/verify-session` → `X-Authenticated-User-Id`,
    `X-Authenticated-Session-Id`), strips spoofed `X-Authenticated-*` headers.
  - `backend/services/`:
    - `user` (Port `8001`, DB `social_media_project_user`, prefix `/user/*`,
      internal `/internal/user/*`) — User authentication (signup, login, logout,
      verification, password reset), profiles, follows, blocks, search history.
    - `content` (Port `8002`, DB `social_media_project_content`, prefix `/content/*`) —
      Posts, post/comment likes, comments, bookmarks & collections, S3 media
      serving (images and HTTP Range video streaming).
    - `report` (Port `8003`, DB `social_media_report`, prefix `/report/*`) —
      Report reasons and user/post/comment/discussion reports.
    - `notification` (Port `8004`, DB `social_media_project_notification`,
      prefix `/notification/*`, internal `/internal/notification/*`) —
      Grouped social notifications and seen state.
    - `chat` (Port `8005`, DB `social_media_project_chat`, prefix `/chat/*`) —
      Private and group discussions, members, messages, read markers, and
      protected message images stored in a private S3/RustFS bucket.
    - `session` (Port `8006`, Redis `REDIS_URL`, no PostgreSQL, prefix
      `/session/*`, internal `/internal/session/*`) — User sessions persisted in
      Redis with SHA-256 hashed tokens.
  - `backend/shared/` — Shared backend constants and builders
    (`notification.constants.ts`, `notification-group-key.builder.ts`).
  - Inter-service communication uses `src/core/http-clients/internal.http-client.ts`
    (`ky`) and typed `src/core/service-clients/<service>-service.client.ts` calling
    `/internal/<service>/*` endpoints directly over internal service URLs.
  - Every microservice exposes Scalar OpenAPI docs at `/scalar` in development
    (`@elysiajs/openapi`), with `/health` and `/internal/*` hidden.

Use `./start-dev.sh` from the repository root to start RustFS, `main-frontend`,
all backend microservices, and `api-gateway` together.

## Rules

1. [`.agents/rules/react-handlers.md`](.agents/rules/react-handlers.md) — Named event handlers: no inline logic in JSX.
2. [`.agents/rules/react-buttons.md`](.agents/rules/react-buttons.md) — One button per action: no state-dependent toggle buttons.
3. [`.agents/rules/shadcn-classname-override.md`](.agents/rules/shadcn-classname-override.md) — No `className` overrides on design system components, except minimal layout utilities when truly necessary.
4. [`.agents/rules/empty-exception-blocks.md`](.agents/rules/empty-exception-blocks.md) — Use `EmptyBlock` for empty data, `ExceptionBlock` for error states, and `Skeleton` / `FullPageLoader` for loading; never hand-roll raw state markup.
5. [`.agents/rules/alert-dialogs.md`](.agents/rules/alert-dialogs.md) — Alert dialogs via `BaseAlertDialog` + `create()`, opened with `NiceModal.show` from named handlers; one dialog per action, one file per dialog, no custom hooks.
6. [`.agents/rules/arrow-functions.md`](.agents/rules/arrow-functions.md) — Arrow functions only: no `function` declarations or expressions.
7. [`.agents/rules/feature-structure.md`](.agents/rules/feature-structure.md) — Feature folder organization (`common/` + one folder per operation), file-based TanStack Router routes in `src/routes/`, grouped exports at the end of files.
8. [`.agents/rules/react-query-data-layer.md`](.agents/rules/react-query-data-layer.md) — Query keys (`root`/`build`), typed response shapes with `Pick`, query/infinite-query/mutation hooks built on `httpClient` / `baseHttpClient`.
9. [`.agents/rules/list-pages.md`](.agents/rules/list-pages.md) — Cursor-paginated feeds and lists (`useInfiniteQuery` + `useIntersectionObserver`), debounced search (`useDebounceValue`), TanStack Router search params.
10. [`.agents/rules/backend-routes.md`](.agents/rules/backend-routes.md) — Elysia route naming (`/<service>/<verb>-<entity>`, `/internal/<service>/*`), `RouteSpecs`, scoped auth plugins, `{ error: { message, code } }` via `Exception`, typed Prisma inputs mutated with `if`, inline `select`.
11. [`.agents/rules/code-simplicity.md`](.agents/rules/code-simplicity.md) — Delete dead code, prefer built-ins, one representation per value, required params over defaults, named constants.
12. [`.agents/rules/shared-packages.md`](.agents/rules/shared-packages.md) — Where shared frontend and backend code lives (`src/core/`, `backend/shared/`), semantic theme tokens only.
13. [`.agents/rules/shared-types-and-schemas.md`](.agents/rules/shared-types-and-schemas.md) — Frontend entity types and translated Zod v4 schemas mirrored with aligned rules in each backend microservice.
14. [`.agents/rules/i18n.md`](.agents/rules/i18n.md) — Every user-facing text comes from `@/paraglide/messages.js` (`m.<key>()`), including Zod validation messages and backend `exception_*` codes.

## Workflow

- Run `bun run --cwd clients/apps/main-frontend i18n:validate` after editing
  translation catalogs in `clients/apps/main-frontend/messages/`.
- Run `bun run --cwd clients/apps/main-frontend check` (Biome), `test`, and
  `build` after frontend changes.
- Run `bun run typecheck` (and `bun test` where present) in each modified
  `backend/api-gateway` or `backend/services/<service>` directory after backend
  changes.
- Commits follow Conventional Commits with a lowercase imperative subject
  (`feat: …`, `refactor: …`, `fix: …`); add a bullet-list body when the change
  has several intents.
- A backend contract change (route path, query/path params, selected fields,
  validation rules, exception codes) and its frontend counterpart (hook, types,
  validation schema, translation key) ship in the same commit.
