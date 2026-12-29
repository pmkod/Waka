# React: one button per action, no state-dependent toggle buttons

Never build a single button whose meaning changes with row/component state
(title, icon, and handler all switching on a condition such as
`user.isFollowedByAuthenticatedUser` or `post.isLikedByAuthenticatedUser`).
Create one button per action — each with a **fixed** label/title, **fixed**
icon, and its **own** handler — and render the relevant one conditionally.

Apply the same to handlers: write `handleFollowUser` / `handleUnfollowUser` or
`handleBlockUser` / `handleUnblockUser`, not a single `handleToggleFollow`
whose behavior depends on the current state.

## ❌ Don't

```tsx
<Button
	variant={user.isFollowedByAuthenticatedUser ? "outline" : "default"}
	onClick={() => handleToggleFollow(user)}
>
	{user.isFollowedByAuthenticatedUser ? m.user_unfollow() : m.user_follow()}
</Button>
```

## ✅ Do

```tsx
{user.isFollowedByAuthenticatedUser ? (
	<Button variant="outline" onClick={handleUnfollowUser}>
		{m.user_unfollow()}
	</Button>
) : (
	<Button variant="default" onClick={handleFollowUser}>
		{m.user_follow()}
	</Button>
)}
```
