# Code style: arrow functions only

Every function in the repository — components, hooks, handlers, helpers,
backend services, scripts — is written as an arrow function assigned to a
`const`. Never use the `function` keyword (declarations or expressions).

Only exception: vendored third-party files (`src/core/components/ui/nice-modal.tsx`,
`src/core/hooks/use-debounce-value.ts`, …) and generated files
(`**/generated/**`, `**/paraglide/**`, `routeTree.gen.ts`), which are not edited
by hand. Class and object methods (`method() {}`) are not affected by this rule.

## ❌ Don't

```tsx
export function PostCard({ post }: PostCardProps) {
	function handleOpenPost() {
		navigate({ to: "/posts/$postId", params: { postId: post.id } });
	}

	return <Card onClick={handleOpenPost}>{post.text}</Card>;
}

export default function usePost() { /* … */ }

items.map(function (item) {
	return item.id;
});
```

## ✅ Do

```tsx
const PostCard = ({ post }: PostCardProps) => {
	const handleOpenPost = () => {
		navigate({ to: "/posts/$postId", params: { postId: post.id } });
	};

	return <Card onClick={handleOpenPost}>{post.text}</Card>;
};

export { PostCard };

const usePost = () => { /* … */ };

export { usePost };

items.map((item) => item.id);
```

## Conventions

- Arrow functions are not hoisted: declare a `const` function **before** any
  code that calls it at evaluation time (e.g. handlers passed to a hook call
  must be declared above that hook call).
- Group exports at the end of the file (`export { PostCard };`,
  `export type { PostCardProps };`).
- Generic arrows in `.tsx` files take a trailing comma when the single type
  parameter has no constraint: `const identity = <T,>(value: T) => value;`.
- Overloaded functions become a `const` typed with a call-signature type:

  ```ts
  type ShowModal = {
  	<T>(modal: string, args?: Record<string, unknown>): Promise<T>;
  	<T, C>(modal: React.FC<C>, args?: Partial<C>): Promise<T>;
  };

  const show: ShowModal = (modal, args) => { /* … */ };
  ```
