# Frontend: feature folder structure, routing, and naming

Every frontend feature lives in
`clients/apps/main-frontend/src/features/<entity>/` and is organized into:

- `common/` — shared entity types, shared query keys, shared cards/pickers/UI
  blocks used across multiple operations of the same feature;
- **one folder per operation** (`create-post/`, `delete-post/`, `like-post/`,
  `unlike-post/`, `disable-session/`, `list-active-sessions/`, `edit-profile/`,
  …). Everything an operation needs (hook, query key, modal/alert dialog,
  validation schema, operation-specific components) is co-located in its folder.

**File-based TanStack Router (`src/routes/`):**
`clients/apps/main-frontend` uses TanStack Start with file-based
`@tanstack/react-router`:

- Route files live in `clients/apps/main-frontend/src/routes/` (`__root.tsx`,
  `_base/`, `_main/_with-right-aside/`, `_main/discussions/`, `_main/settings/`).
- `src/routeTree.gen.ts` is generated automatically — **never edit it by hand**.
- Keep route files thin: route configuration (`beforeLoad`, `validateSearch`,
  `loader`, `head`) and page composition live in `src/routes/`, while reusable
  domain components, forms, dialogs, hooks, types, and schemas live in
  `src/features/<entity>/`.

## Layout

```text
clients/apps/main-frontend/src/features/session/
├── common/
│   ├── session.ts
│   ├── session.query-key.ts
│   ├── session.utils.ts
│   └── session.utils.test.ts
├── list-active-sessions/
│   ├── use-active-sessions.ts
│   └── session-row.tsx
├── disable-session/
│   ├── use-disable-session.ts
│   └── disable-session-alert-dialog.tsx
└── logout-other-sessions/
    ├── use-logout-other-sessions.ts
    └── logout-other-sessions-alert-dialog.tsx
```

## Naming

| Thing | Pattern | Example |
| --- | --- | --- |
| Operation folder | `<verb>-<entity>` | `delete-post/`, `disable-session/` |
| Query key | `<entity>QueryKey` / `<entities>QueryKeys` | `activeSessionsQueryKey` |
| Query hook | `use<Entity>` / `use<Entities>` | `useActiveSessions` |
| Mutation hook | `use<Action><Entity>` | `useDeletePost`, `useDisableSession` |
| Alert dialog | `<Action><Entity>AlertDialog` in `<action>-<entity>-alert-dialog.tsx` | `DeletePostAlertDialog` |
| Hook params type | `Use<HookName>Params` | `UseUserPostsParams` |

## Conventions

- Group exports at the end of the file: `export { Foo };` and
  `export type { FooProps };`.
- Import siblings within the same feature using relative paths
  (`../common/session.ts`), and shared app modules using `@/core/…` or
  `@/features/…`.
- When renaming or deleting a route or operation folder, update every importer
  in the same change; never leave orphaned files around.
