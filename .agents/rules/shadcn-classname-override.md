# Design system: no `className` overrides on shadcn components

When using a design system component (the shadcn/Radix UI components in
`clients/apps/main-frontend/src/core/components/ui/`, imported from
`@/core/components/ui/...` — `Button`, `IconButton`, `Input`, `Dialog`,
`Select`, `Avatar`, `Card`, …), do not pass a `className` prop to restyle or
resize it. Use the component's built-in API (`variant`, `size`, `colorScheme`,
dedicated props) instead. If the built-in API doesn't cover the need, extend
the component itself (add a variant or prop in its definition under
`src/core/components/ui/`) — don't patch it at the call site.

`className` is allowed **only when truly necessary**: minimal, layout-only
adjustments tied to the component's position in the page (grid/flex placement,
container-relative sizing such as `w-full`, `max-w-*`, `col-span-*`, `shrink-0`).
Never override visual design tokens (colors, borders, radii, typography,
padding) through `className` — that always belongs in the component's variants.

## ❌ Don't

```tsx
<Button
	variant="default"
	className="rounded-full bg-purple-600 px-8 py-3 text-lg font-bold"
>
	{m.action_confirm()}
</Button>
```

## ✅ Do

```tsx
<Button size="lg">{m.action_confirm()}</Button>
```

If no size/variant fits, add one to the component:

```tsx
// src/core/components/ui/button.tsx — extend the design system instead of overriding at call sites
const buttonVariants = cva(base, {
	variants: {
		size: {
			"icon-sm": "size-7",
			// …
		},
	},
});
```

## Conventions

- Default: no `className` on design system components. Check the component's
  exported props first (`variant`, `size`, `colorScheme`, …) and use them.
- Missing style? Add a variant/prop to the component in
  `clients/apps/main-frontend/src/core/components/ui/` and reuse it everywhere.
- Acceptable exception: layout-only utilities (`w-full`, `max-w-md`,
  `col-span-2`, `self-start`, …) when the context requires it and no prop
  covers it. Keep it to one or two utility classes.
- Never acceptable: restyling colors, borders, radii, typography, or padding
  via `className` on a design system component.
