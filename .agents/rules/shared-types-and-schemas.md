# Types and Zod validation schemas (frontend & backend)

Because `clients/` and each `backend/services/<service>/` are standalone
projects, each owns its feature-colocated TypeScript types and Zod v4 validation
schemas while keeping validation rules strictly aligned.

## Frontend entity types (`src/features/<entity>/common/`)

- Keep the root entity type once in `features/<entity>/common/` (e.g.
  `post.ts`, `session.ts`, `user.ts`, `discussion.ts`).
- Represent serialized API dates as `string`.
- Narrow relation and operation-specific shapes with `Pick<Entity, …>` rather
  than re-declaring duplicate inline object types.
- Keep type files pure TypeScript: no Zod schemas, no React components, no UI
  labels.

## Frontend Zod schemas

- Validate forms (TanStack Form) and route search params (`validateSearch`) with
  Zod v4 schemas co-located in the operation or `common/` folder.
- Every user-facing validation error message must come from Paraglide
  (`{ error: () => m.validation_<rule>() }`), never a hard-coded English or
  French string (see [i18n.md](i18n.md)).
- Keep base entity schemas free of object-level `.refine()` / `.superRefine()`
  when fields need to be `.pick()`ed or `.extend()`ed; attach cross-field
  refinements on the specific request/form schema.

## Backend Zod schemas (`backend/services/<service>/src/features/<feature>/*.validation-schemas.ts`)

- Each backend service defines its own Zod v4 schemas with the **exact same
  constraints, lengths, MIME types, file size limits, and refinements** as the
  frontend schemas.
- Backend error responses are standardized via `ExceptionCodes` (and `400`
  validation errors in `exceptionHandler`), never localized Zod strings — keep
  backend schemas clean and free of translated UI copy.
- Route-specific `params`, `query`, and `body` schemas are passed directly into
  `routeSpecs` (`satisfies RouteSpecs`) for Elysia native validation and Scalar
  OpenAPI generation.
- Whenever you change a validation rule (min/max length, file limit, MIME list,
  optionality) on one side, mirror it on the other side in the same commit.

## ❌ Don't

```ts
// Frontend — ❌ hard-coded validation string
const createCommentSchema = z.object({
	content: z.string().trim().min(1, "Comment is required").max(2000),
});
```

## ✅ Do

```ts
// Frontend — ✅ translated Zod v4 error using Paraglide
const createCommentSchema = z.object({
	content: z
		.string()
		.trim()
		.min(1, { error: () => m.validation_comment_required() })
		.max(2000, { error: () => m.validation_comment_max_length() }),
});

// Backend — ✅ mirrored rules, no localized UI text
const CreateCommentRequestBody = z.object({
	postId: z.string(),
	parentCommentId: z.string().optional(),
	content: z.string().min(1).max(2000),
});
```
