# UI: EmptyBlock, ExceptionBlock, and loaders for empty, error and loading states

Every screen or section that renders fetched data must use the dedicated state
components instead of hand-rolling empty/error/loading markup:

- **Loading** — use `FullPageLoader` (`@/core/components/ui/full-page-loader.tsx`)
  for full-screen guards/hydration, or `Skeleton` (`@/core/components/ui/skeleton.tsx`)
  for section/feed placeholders while `isLoading` is true. Avoid hand-rolled
  placeholder text divs.
- **`ExceptionBlock`** — the request failed (`isError`). Pass `onRefresh`, and
  `isRefetching` when the query exposes it, so the block renders the retry
  button itself.
- **`EmptyBlock`** — the request succeeded but there is nothing to show (empty
  feed, no notifications, resource that does not exist as a normal state).

Do not compose these states from the raw `Empty` or `Exception` primitives
(`Empty`/`EmptyHeader`/`EmptyContent`, `Exception`/`ExceptionHeader`/…), do not
switch a single block's title/description on `isError`, and do not render custom
Retry buttons — `onRefresh` covers it.

`EmptyBlock` and `ExceptionBlock` live in
`clients/apps/main-frontend/src/core/components/ui/` (`empty-block.tsx` and
`exception-block.tsx`). Never duplicate their markup inline.

## ❌ Don't

```tsx
{isLoading ? (
	<div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">
		Loading posts…
	</div>
) : (
	<Empty>
		<EmptyHeader>
			<EmptyTitle>{isError ? "Loading error" : "No posts"}</EmptyTitle>
		</EmptyHeader>
		<EmptyContent>
			{isError && (
				<Button variant="outline" onClick={handleRetry}>
					Retry
				</Button>
			)}
		</EmptyContent>
	</Empty>
)}
```

## ✅ Do

```tsx
{isLoading ? (
	<PostListSkeleton />
) : isError ? (
	<ExceptionBlock
		title={m.posts_load_error_title()}
		description={m.posts_load_error_description()}
		onRefresh={handleRetry}
		isRefetching={isRefetching}
	/>
) : posts.length > 0 ? (
	<PostList posts={posts} />
) : (
	<EmptyBlock
		title={m.posts_empty_title()}
		description={m.posts_empty_description()}
	/>
)}
```

## Conventions

- All `title` and `description` copy comes from `@/paraglide/messages.js`
  (see [i18n.md](i18n.md)).
- Branch order is always `isLoading` → `isError` → success with data →
  `EmptyBlock`.
- `onRefresh` receives a named handler (`handleRetry` / `handleRefresh`), never
  an inline arrow calling `refetch()` directly — see
  [react-handlers.md](react-handlers.md).
- Pass `bordered={false}` when rendering inside an already-bordered card or
  panel.
