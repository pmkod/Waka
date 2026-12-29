# Frontend: React Query data layer (types, query keys, queries, mutations)

Data access goes through small, single-purpose hooks built on
`@tanstack/react-query` and the app's HTTP clients in
`clients/apps/main-frontend/src/core/http-clients/`:

- `httpClient` (`@/core/http-clients/http-client.ts`) — attaches
  `Authorization: Session <sessionId>.<sessionToken>` when session credentials
  exist, clears credentials on `401`, and translates backend error codes via
  `baseHttpClient`.
- `baseHttpClient` (`@/core/http-clients/base.http-client.ts`) — unauthenticated
  requests (signup, login, password reset) with automatic `exception_*` error
  translation.

Never call `httpClient` / `baseHttpClient` or `fetch` directly inside components
or pages — always go through a feature hook.

## Response types

- Define the shared entity type once in `features/<entity>/common/`
  (e.g. `features/post/common/post.ts`, `features/session/common/session.ts`).
- When an endpoint returns a subset of an entity's fields, narrow with
  `Pick<Entity, …>` to match exactly what the backend `select` returns.
- Dialog and row component props narrow to only the fields they need
  (`Pick<User, "id" | "username">`).

## Query keys

Declare query keys as a structured object with a `root` tuple and a `build(...)`
helper so invalidations and optimistic cache updates stay consistent:

```ts
const activeSessionsRootQueryKey = ["sessions"] as const;

const activeSessionsQueryKey = {
	root: activeSessionsRootQueryKey,
	build: () => [...activeSessionsRootQueryKey, "active"] as const,
};

export { activeSessionsQueryKey };
```

Do not add extra query-key builders or variants that no hook consumes.

## Query & Infinite Query hooks

- Use `useQuery` for single-item reads and bounded lists; use `useInfiniteQuery`
  for cursor-paginated feeds, comments, notifications, discussions, messages,
  followers/following, bookmarks, and search results.
- Single-item reads: `queryKey: <entity>QueryKey.build(id)`, `enabled: !!id`.
- Return the `useQuery` / `useInfiniteQuery` result directly so callers can
  destructure `data`, `isLoading`, `isError`, `isRefetching`, `fetchNextPage`,
  `hasNextPage`, `isFetchingNextPage`, `refetch`.

## Mutation hooks

- `use<Action><Entity>` returns `useMutation(...)` directly.
- Keep cache updates (`setQueryData` / `setQueriesData` / `removeQueries` /
  `invalidateQueries`) inside `onSuccess` so every affected list, detail view,
  and counter stays consistent across the app.
- Keep navigation and dialog dismissal in the caller (`handleConfirm`, form
  `onSubmit`), not inside the mutation hook.

## ❌ Don't

- Call `httpClient` or `fetch` directly from a component or route handler.
- Duplicate query key arrays as inline string literals across files.
- Leave unused response types, dead query-key variants, or obsolete options
  (`keepPreviousData`, …) after refactors.
