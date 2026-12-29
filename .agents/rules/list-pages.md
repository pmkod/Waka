# Frontend: feeds, lists, cursor pagination, and search

Waka lists and feeds (posts, comments, notifications, bookmarks, collections,
discussions, messages, followers/following, blocked users, follow suggestions,
search results) are **server-paginated with composite cursors**
(`createdAt` + `id`, or `activityAt` + `id` for discussions) and consumed with
`useInfiniteQuery`.

## 1. Cursor pagination with `useInfiniteQuery`

- Backend list routes return:
  - items array (`posts`, `notifications`, `discussions`, `messages`, `users`, …),
  - `pagination: { limit, hasNextPage, nextCursor }` where `nextCursor` is
    `{ id, createdAt }` (or `{ id, activityAt }`) or `null`.
- Send `cursorId` and `cursorCreatedAt` (or `cursorActivityAt`) **together** —
  never one without the other.
- Flatten pages cleanly with `useMemo` (`data?.pages.flatMap(...) ?? []`) and
  trigger `fetchNextPage()` when the sentinel enters view via
  `useIntersectionObserver` (`@/core/hooks/use-intersection-observer.ts`) only
  when `hasNextPage && !isFetchingNextPage && !isError`.

## 2. Search and URL state

- Debounce live search inputs with `useDebounceValue`
  (`@/core/hooks/use-debounce-value.ts`) using a module-level
  `SCREAMING_SNAKE_CASE` delay constant (e.g. `SEARCH_DEBOUNCE_DELAY = 300`).
- Validate URL search parameters in TanStack Router route files using
  `validateSearch` with Zod schemas, keeping URL state minimal and typed.
- Short-circuit empty search queries (`enabled: query.trim().length > 0`)
  instead of firing useless requests.

## 3. Rendering states

- Follow [empty-exception-blocks.md](empty-exception-blocks.md):
  `isLoading` (skeleton) → `isError` (`ExceptionBlock` with `onRefresh` and
  `isRefetching`) → items present → `EmptyBlock`.
- When rendering a filtered or searched list, adapt the `EmptyBlock` message
  based on whether an active query/filter is set.
- Keep `onRefresh` bound to a named handler (`handleRetry` / `handleRefresh`),
  never an inline arrow in JSX.

## ❌ Don't

```tsx
// ❌ Inline magic debounce delay, firing search on empty query, hand-rolled empty div
const [debounced] = useDebounceValue(q, 500);
const { data } = useSearchUsers(debounced); // runs even when ""

if (!items.length) return <div>No results</div>;
```

## ✅ Do

```tsx
const SEARCH_DEBOUNCE_DELAY = 300;

const [debouncedQuery] = useDebounceValue(query, SEARCH_DEBOUNCE_DELAY);
const trimmedQuery = debouncedQuery.trim();
const { data, isLoading, isError, isRefetching, refetch } = useSearchUsers({
	query: trimmedQuery,
	enabled: trimmedQuery.length > 0,
});
```
