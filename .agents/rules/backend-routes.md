# Backend: Elysia routes and Prisma queries

Backend microservices (`backend/services/<service>/`) use **Bun + Elysia + Zod v4**
and expose one Elysia route per file in `src/features/<feature>/routes/`,
composed in that folder's `index.ts` via `new Elysia().use(...)`.

## Naming and route structure

- File `<verb>-<entity>.route.ts`, exported const `<verb><Entity>Route`,
  specs object `<verb><Entity>RouteSpecs` declared with `satisfies RouteSpecs`
  (`@/core/types/route-specs`).
- Public path: `/<service>/<verb>-<entity>` (prefixed with the service name,
  e.g. `/user/get-me`, `/content/get-post-by-id/:id`, `/chat/create-message/:discussionId`).
- Internal inter-service path: `/internal/<service>/<verb>-<entity>` — blocked
  at `backend/api-gateway` (returns 404, including on `OPTIONS`) and hidden from
  Scalar OpenAPI docs with `detail: { hide: true }`.
- **Path parameters use Elysia colon syntax** (`:postId`, `:discussionId`,
  `:userId`), never OpenAPI braces (`{postId}`).
- **Authentication middleware**:
  - Protected routes attach `.use(requireUserAuthentication)` — provides
    non-null `authenticatedUser: { id, sessionId }` from
    `X-Authenticated-User-Id` and `X-Authenticated-Session-Id` headers injected
    by `api-gateway` (throws `401` with `ExceptionCodes.unauthorized` if missing).
  - Public routes that personalize output when logged in attach
    `.use(setAuthenticatedUser)` — provides `authenticatedUser?: AuthenticatedUser`.
  - Elysia `headers` keys are always **lowercase** (`headers["x-forwarded-for"]`,
    `headers["user-agent"]`, `headers.range`).
- **Multipart / FormData routes** (`create-post`, `create-comment`,
  `create-message`, `update-profile`) declare `parse: "formdata"` in `routeSpecs`.
  For multi-file fields where FormData sends a single `File` or `File[]`,
  normalize with `z.preprocess((value) => (value instanceof File ? [value] : value), z.array(...))`.
- **Binary / streaming routes** (`get-image`, `get-video`, `get-message-image`)
  return a Web `new Response(stream, { status, headers })`.
- Delete routes that no longer have a consumer, and remove them from `index.ts`
  in the same change.

```ts
const GetPostByIdRequestParams = z.object({
	id: z.string(),
});

const getPostByIdRouteSpecs = {
	detail: {
		summary: "Get single post by ID",
		tags: [PostsRoutesTag],
	},
	params: GetPostByIdRequestParams,
} satisfies RouteSpecs;

const getPostByIdRoute = new Elysia()
	.use(setAuthenticatedUser)
	.get(
		"/content/get-post-by-id/:id",
		async ({ authenticatedUser, params }) => {
			// ...
			return { post };
		},
		getPostByIdRouteSpecs,
	);

export { getPostByIdRoute };
```

## Errors and status codes

- Throw domain errors with `new Exception({ code, message, status })` using
  `ExceptionCodes` (`@/core/exceptions/exception.codes`) and `HttpStatus`
  (`@/core/constants/http-status`).
- Every service mounts `.onError({ as: "global" }, exceptionHandler)` returning
  the consistent `{ error: { message, code } }` envelope expected by
  `main-frontend`.
- For `201 Created` or other non-200 success codes, set
  `set.status = HttpStatus.CREATED.code` before returning the payload object.
- Return objects with shorthand properties: `return { post };`.

## Prisma

- Build dynamic `where` and `update` inputs as **typed objects mutated with `if`
  blocks**, never conditional object spreads:

  ```ts
  // ❌
  const where = {
  	exists: true,
  	...(search ? { text: { contains: search, mode: "insensitive" as const } } : {}),
  };

  // ✅
  const where: Prisma.PostWhereInput = { exists: true };

  if (search) {
  	where.text = { contains: search, mode: "insensitive" };
  }
  ```

  Test optional fields with `!== undefined` so that `null` and falsy values are
  not silently dropped.
- Import Prisma types with `import type { Prisma } from "@/generated/prisma/client";`.
- Respect soft-delete / active flags (`exists: true` on posts/comments,
  `active: true` on users/report reasons, `deletedAt: null` on discussions/messages)
  on every read and write.
- Use explicit `select` clauses (only what the consumer needs) and deterministic
  cursor ordering: `orderBy: [{ createdAt: "desc" }, { id: "desc" }]`.
- Every backend contract change (route path, params, query, response fields,
  validation rules, exception codes) is mirrored in `clients/apps/main-frontend`
  in the same commit.
