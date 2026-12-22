# Project notes

Approvelt monorepo: `client/` (React 19 + Vite 8 + TanStack Router/Query + Tailwind 4 + Radix),
`server/` (Express 5 + Mongoose 9), `packages/shared/` (zod schemas, types, constants).

Design spec lives in `../html/` (62 pages) — treat it as the requirement source. Build order in `../PLAN.md`.

## Commands

```bash
npm install                 # from approveit/
npm run dev                 # server :4000 + client :5173
npm run typecheck
npm run lint
npm run test
npm run build
npm run verify              # all of the above
```

## Conventions

- All request/response shapes come from `@approveit/shared` zod schemas; never redeclare DTOs.
- Server errors always use the envelope `{ success: false, error: { code, message, details? } }`.
- Client API calls go through `src/lib/api.ts` (`apiFetch`); it attaches the bearer token and signs out on 401.
- UI primitives live in `src/components/ui` (shadcn-style, tokenised). Prefer a Radix/shadcn primitive over hand-rolling.
- Tailwind colour tokens are defined in `src/styles/tokens.css`; use `bg-pending-soft`, `text-approved`, etc.
- Every form field uses `Field` (label + error wiring) so `aria-describedby` / `aria-invalid` are consistent.
- Route files: TanStack Router file conventions — `route.tsx` for pathless layouts, `index.tsx` for `/`, `_app/` = authenticated shell, `_auth/` = signed-out pages.
- Tests: server uses supertest + mongodb-memory-server (`server/tests`); client uses RTL (`*.test.tsx` next to the component).

## Environment

Node 26.15 (`.nvmrc`). Server env in `server/.env` (copy `.env.example`), client env in `client/.env`.

## Screen states — one pattern everywhere

Every data screen renders the same three states through `@/components/ui/async-state`:

```tsx
<AsyncState
  isPending={query.isPending}
  isError={query.isError}
  error={query.error}
  isEmpty={items.length === 0}
  onRetry={() => void query.refetch()}
  empty={<EmptyState variant="no-results" action={{ label: 'Clear filters', onClick: clearFilters }} />}
>
  …content…
</AsyncState>
```

- **Loading** — `SkeletonList` / skeletons that mirror the final layout, never a bare spinner for page content.
- **Error** — `ErrorState` (role="alert") with a title, a plain-language message and **Try again**; 404/403/offline/5xx each get their own copy.
- **Empty** — `EmptyState` with a `variant`: `no-data`, `no-results`, `nothing-waiting`, `all-caught-up`, `not-found`. Always offers the next step.
- **Mutations** — `toastSuccess(title, whatChanged)` / `toastError(error, fallback)` / `toastWarning` from `@/hooks/useAsyncToast`. 409 always says “This request was just updated · Someone else acted first. Nothing was changed.”
- Do not add new one-off loading/empty/error markup; extend `async-state.tsx` instead.
