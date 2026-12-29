# Project structure: where shared code lives

The frontend lives in the `clients/` Bun workspace (`apps/*`, `packages/*`),
while `backend/` hosts the API Gateway, shared backend modules, and independent
microservices (`api-gateway/`, `services/*`, `shared/`). Before writing a
component, hook, or utility, check whether it already exists in the locations
below, and never duplicate it inside a feature.

## Frontend (`clients/apps/main-frontend/`)

| Location | Import | Contents |
| --- | --- | --- |
| `src/core/components/ui/` | `@/core/components/ui/...` | Design system: shadcn/Radix UI components (`Button`, `IconButton`, `Dialog`, `AlertDialog`, `Input`, `PasswordInput`, `SearchInput`, `Select`, `Sheet`, `Avatar`, `Card`, `Popover`, `HoverCard`, `DropdownMenu`, `Skeleton`, `Toaster`, …), `BaseAlertDialog`, `EmptyBlock`, `ExceptionBlock`, `FullPageLoader`, `MainContainer`, `AppHeader`, `EmojiPicker`, `MediaPreviewModal`, NiceModal (`nice-modal.tsx`) |
| `src/core/components/partials/` | `@/core/components/partials/...` | App chrome: `Header`, `Footer`, `Sidebar`, `Logo`, `LanguageSwitcher`, `ThemeSwitcher` |
| `src/core/hooks/` | `@/core/hooks/...` | Generic React hooks with no feature knowledge: `useDebounceValue`, `useIntersectionObserver`, `useMediaQuery`, `useSelectFiles`, `useTheme` |
| `src/core/http-clients/` | `@/core/http-clients/...` | `baseHttpClient` (public, translates `exception_*` codes) and `httpClient` (attaches `Authorization: Session …`, clears credentials on `401`) |
| `src/core/configs/`, `constants/`, `lib/`, `utils/` | `@/core/...` | `ApiConfig`, authorization header constants, `cn`, session storage helpers, text-selection helpers |
| `messages/<domain>/{en,fr}.json` | `@/paraglide/messages.js` | Paraglide translation catalogs (compiled into generated `src/paraglide/`) |
| `src/features/<entity>/` | `@/features/<entity>/...` | Domain business features (types, query keys, hooks, modals, dialogs, forms, cards — see [feature-structure.md](feature-structure.md)) |
| `src/routes/` | — | File-based TanStack Router routes generating `src/routeTree.gen.ts` |

## Backend (`backend/`)

| Location | Import | Contents |
| --- | --- | --- |
| `api-gateway/` | — | Centralized Elysia API Gateway (`@elysiajs/cors`, session verification, blocks `/internal/*`, routes `/<service>/*` via `services.json`, 200 MiB body limit) |
| `shared/` | relative (`../../shared/...`) | Cross-service shared backend constants and builders (`notification.constants.ts`, `notification-group-key.builder.ts`) |
| `services/<name>/src/core/` | `@/core/...` | Service infrastructure: configurations, Prisma/Redis client, `Exception`, `ExceptionCodes`, `exceptionHandler`, `RouteSpecs`, `AuthenticatedUser`, `internalHttpClient`, `service-clients/*`, storage/mail services, constants |
| `services/<name>/src/features/` | `@/features/...` | Service business features: Elysia routes (`/<service>/*`, `/internal/<service>/*`), auth plugins (`requireUserAuthentication`, `setAuthenticatedUser`), services, Zod v4 validation schemas |

## Theming

Themes (`light`, `dark`, `system` via `useTheme`) switch CSS custom properties
defined in `clients/apps/main-frontend/src/styles.css` (class `.dark` on
`<html>`). Components must use semantic Tailwind tokens (`bg-background`,
`bg-card`, `bg-muted`, `bg-popover`, `text-foreground`, `text-muted-foreground`,
`bg-accent`, `border-border`, `bg-sidebar`, `bg-primary`, `bg-destructive`, …),
never raw neutral colors (`bg-white`, `bg-gray-100`, `text-gray-900`,
`text-black`, …), which break dark mode. Explicit white/black remain allowed
only for overlays rendered directly on top of photos/videos.
