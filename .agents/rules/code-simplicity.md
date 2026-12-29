# Code style: simple, explicit, no dead code

Refactors in this repository consistently go in the same direction: fewer
types, fewer branches, fewer conversions. Apply these habits to every change.

1. **Delete what is unused.** After a change, remove the types, params,
   query-key builders, routes, imports and options (`keepPreviousData`, …)
   that no longer have a consumer. Do not leave compatibility aliases or
   commented-out code.
2. **Prefer the library's built-in over custom code.** Use `findFirstOrThrow` /
   `findUniqueOrThrow` where appropriate, `where: { id, exists: true }` on
   `update` over redundant pre-checks, and native Zod / Elysia validators over
   hand-written request parsing.
3. **Keep one representation per value.** A boolean stays a boolean, "absent"
   is `null` or `undefined` consistently from URL to hook. No unnecessary
   string ↔ boolean round trips — convert only at the UI or FormData boundary
   that needs it.
4. **Type exactly what callers pass.** If a value is always provided, make the
   param required (`limit: number`), not optional with a default (`limit = 20`).
   Nullable is explicit (`string | null`), not `?:`.
5. **Name magic values.** Module-level `SCREAMING_SNAKE_CASE` constants for
   delays, page sizes, limits (`SEARCH_DEBOUNCE_DELAY = 500`,
   `MAX_REQUEST_BODY_SIZE`).
6. **Short-circuit the common case** (`if (!search) return empty;`) instead of
   running the general path with neutral values.
7. **Shorthand and no redundancy**: `{ post }`, not `{ post: post }`; no
   `?? null` / `as const` noise when the target type already accepts the value.
8. **New hooks take a single object parameter** typed `Use<Hook>Params`
   (`useUserPosts({ userId })`), rather than long positional argument lists.

## ❌ Don't

```ts
type UseSearchPostsParams = {
	query?: string | null;
	limit?: number;
};

const normalized = query ?? undefined;
const [debounced] = useDebounceValue(query ?? "", 500);
```

## ✅ Do

```ts
const SEARCH_DEBOUNCE_DELAY = 500;

type UseSearchPostsParams = {
	query: string;
	limit: number;
};

const [debouncedQuery] = useDebounceValue(query, SEARCH_DEBOUNCE_DELAY);
```
