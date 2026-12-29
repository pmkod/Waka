# React: named event handlers, no inline logic in JSX

Inside a component, never call business logic directly from a JSX element prop
(`onClick`, `onChange`, `onSubmit`, …). Declare named handler functions **above the
`return` statement** and call only those handlers from the JSX.

This applies to any call that does real work, including:

- `NiceModal.show(...)`, alerts and dialogs
- `navigate(...)` / router calls
- API, mutation, or query calls
- actions exposed by hooks (`mutation.mutate(...)`, `refetch()`, …)
- any logic with a guard/condition or more than one statement

## ❌ Don't

```tsx
return (
	<IconButton
		onClick={() => {
			NiceModal.show(DeletePostAlertDialog, { post });
		}}
	>
		<RiDeleteBinLine size={16} />
	</IconButton>
);
```

## ✅ Do

```tsx
const handleDeletePost = () => {
	NiceModal.show(DeletePostAlertDialog, { post });
};

return (
	<IconButton onClick={handleDeletePost}>
		<RiDeleteBinLine size={16} />
	</IconButton>
);
```

## Conventions

- Naming: `handle<Entity><Action>` — e.g. `handleDeletePost`, `handleBlockUser`,
  `handleOpenDiscussion`, `handleRetry`.
- Declare handlers as `const` arrow functions (see [arrow-functions.md](arrow-functions.md))
  between the hooks and the `return`, in the order they are used in the JSX.
- If the handler needs a row/item or DOM event, pass it through cleanly:
  `onClick={(event) => handlePostClick(event, post)}`.
- Wrapping single-line hook calls (e.g. `refetch()`, `mutate(...)`) is still
  required: JSX props only reference named handlers, never call hook APIs directly.
