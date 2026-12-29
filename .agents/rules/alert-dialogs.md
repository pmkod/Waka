# UI: alert dialogs via BaseAlertDialog and `create()`

Every confirmation dialog (delete post, delete comment, delete discussion,
disable session, logout other sessions, block user, …) in `main-frontend`
follows the NiceModal-based pattern below. Never build a confirm dialog from
custom hooks, and never hand-roll `<AlertDialog>` markup in a page or component.

1. **`BaseAlertDialog`** — the single shared implementation lives in
   `clients/apps/main-frontend/src/core/components/ui/base-alert-dialog.tsx`
   (never re-create a local copy). It is a plain component (not wrapped in
   `create()`) driven by `useModal()`, with props `title`, `description`,
   `confirmText`, `confirmColorScheme?` (`"primary" | "destructive"`) and
   `onConfirm: () => void | Promise<void>`. It owns the whole confirm lifecycle:
   an `isConfirming` pending state (both buttons disabled, confirm label
   switches to `m.action_please_wait()`), closing via `modal.remove()` only
   after `onConfirm` resolves, and staying open (no inline error) when it
   rejects, so the user can retry. Do not re-implement any of this elsewhere.

2. **Specific dialogs** — **one dialog per file, one file per dialog**, in the
   feature's operation folder next to its mutation hook. The dialog is created
   with `create<Props>()` from `@/core/components/ui/nice-modal.tsx`, renders
   `BaseAlertDialog`, and performs its react-query mutation inside a named async
   `handleConfirm`. **One dialog per action**: `BlockUserAlertDialog` and
   `UnblockUserAlertDialog`, `DeletePostAlertDialog` and
   `DeleteCommentAlertDialog` are separate dialogs, each in its own file — never
   a single dialog whose title/description/confirm text switches on entity state
   (same philosophy as [react-buttons.md](react-buttons.md)), and never several
   dialogs bundled in one file.

3. **Opening** — the dialog file exports **only the dialog component** (no
   `open*` wrapper functions, no custom hooks such as `useAlertDialog`,
   `useOpen…AlertDialog`, `useConfirm`, …). Call sites open the dialog with
   `NiceModal.show(<Entity><Action>AlertDialog, props)` directly from a named
   handler (see [react-handlers.md](react-handlers.md)) — exactly like any other
   NiceModal in the app. Never call `NiceModal.show` directly in JSX.

This works because the root layout mounts `<NiceModal.Provider>`; alert dialogs
are never rendered inline and never use `AlertDialogTrigger`.

## ❌ Don't

```tsx
// ❌ Custom hook wrapper for alert dialogs or inline <AlertDialog> markup
const useOpenDeletePostAlertDialog = () => { /* … */ };

// ❌ Calling NiceModal.show inline in JSX
<Button onClick={() => NiceModal.show(DeletePostAlertDialog, { post })}>
	{m.post_delete()}
</Button>
```

Also don't:

- export `open*AlertDialog` wrapper functions from dialog files;
- render `<AlertDialog>` / `<AlertDialogContent>` directly in a page or card;
- build one dialog whose copy switches on state (`isBlocked ? "Unblock" : "Block"`);
- bundle several dialogs in one file (no `*-alert-dialogs.tsx` plural files);
- disable page action buttons from a dialog/mutation `isPending` — the dialog
  owns its pending state.

## ✅ Do

```tsx
// clients/apps/main-frontend/src/features/post/delete-post/delete-post-alert-dialog.tsx
import { useLocation, useNavigate } from "@tanstack/react-router";
import { BaseAlertDialog } from "@/core/components/ui/base-alert-dialog.tsx";
import { create } from "@/core/components/ui/nice-modal.tsx";
import * as m from "@/paraglide/messages.js";
import type { Post } from "../common/post.ts";
import { useDeletePost } from "./use-delete-post.ts";

type DeletePostAlertDialogProps = {
	post: Post;
};

const DeletePostAlertDialog = create<DeletePostAlertDialogProps>(({ post }) => {
	const deletePost = useDeletePost();
	const location = useLocation();
	const navigate = useNavigate();

	const handleConfirm = async () => {
		await deletePost.mutateAsync(post);
		if (location.pathname === `/posts/${post.id}`) {
			await navigate({ to: "/home" });
		}
	};

	return (
		<BaseAlertDialog
			title={m.post_delete_title()}
			description={m.post_delete_description()}
			confirmText={m.post_delete()}
			confirmColorScheme="destructive"
			onConfirm={handleConfirm}
		/>
	);
});

export { DeletePostAlertDialog };
```

```tsx
// Call site — named handler calling NiceModal.show directly
const handleDeletePost = () => {
	NiceModal.show(DeletePostAlertDialog, { post });
};
```

## Conventions

- File naming: one file per dialog, named `<action>-alert-dialog.tsx` (e.g.
  `delete-post-alert-dialog.tsx`, `disable-session-alert-dialog.tsx`,
  `logout-other-sessions-alert-dialog.tsx`); the file exports its dialog
  component only.
- Naming: dialog `<Entity><Action>AlertDialog`, props typed
  `<Entity><Action>AlertDialogProps` declared above the dialog.
- Pass the entity as one object prop (`{ post }`, `{ session }` — narrowed with
  `Pick<…>` when appropriate), not flattened fields; forward follow-up callbacks
  (`onDeleted`, …) as optional props.
- Destructive confirmations pass `confirmColorScheme="destructive"`.
- The dialog must stay open when `onConfirm` rejects — no retry button and no
  inline error message inside alert dialogs.
