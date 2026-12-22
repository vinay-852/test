# Approvelt

An approval workflow engine. Employees raise **leave**, **work-from-home** and **expense**
requests; each one travels through an approval chain an Admin configures, with deadlines,
delegation and a complete audit trail.

- **Roles** — Employee, Manager, HR, Admin (enforced in the UI *and* on the server)
- **Workflows** — ordered steps, conditions (`days > 3`, `amount > ₹5,000`) and escalation timeouts
- **Requests** — raise, withdraw, cancel, send back and resubmit, with an immutable history
- **Approvals** — inbox, longest-waiting first, conflict detection when two people act at once
- **Delegation** — hand approvals to a colleague for a date range, with loop protection
- **Oversight** — every request, a system-wide audit log, and Admin tools for users and workflows

---

## Quick start

### Prerequisites

- **Node 26.15+** (Vite 8 and Mongoose 9 require it)
- **MongoDB 7** locally, or the Compose stack below
- Docker or Podman, if you want the one-command stack

### With the container stack (recommended)

Everything — database, API and web — in one command:

```bash
cd approveit
./run-stack.sh
```

The script starts MongoDB, builds and runs the API and the web server, waits for each
health check, then seeds demo data.

| Service | URL |
|---|---|
| Web app | http://localhost:8080 |
| API | http://localhost:4000/api/v1 |
| Swagger UI | http://localhost:4000/api-docs |
| MongoDB | `localhost:27017` (mongosh / Compass) |

```bash
./run-stack.sh stop     # stop the containers, keep the database
./run-stack.sh reset    # stop and wipe the database
```

If you have a Compose provider installed, `docker-compose.yaml` describes the same
three services: `podman-compose up -d --build` or `docker compose up -d --build`, then
`podman exec approveit_api npm run seed --workspace=@approveit/server`.

> **Kernel note.** MongoDB 8 and 9 refuse to start on Linux kernels 6.19.0–7.0.13
> (Fedora 43 is on 6.19), so the stack pins `mongo:7.0`. Bump the image once your kernel
> is outside that range.

### Without containers

```bash
cd approveit
npm install

cp server/.env.example server/.env     # set MONGO_URI and a JWT_SECRET (32+ chars)
cp client/.env.example client/.env     # VITE_API_URL=/api/v1

npm run seed --workspace=@approveit/server
npm run dev                            # API :4000 and web :5173
```

## Demo accounts

Seeded by `server/src/seed.ts`. Every account uses the password **`Welcome@12`**.

| Email | Role | What to look at |
|---|---|---|
| `dana.paul@approveit.test` | Admin | Workflows, Users, Manager Requests, All Requests |
| `isha.rao@approveit.test` | HR | Inbox, All Requests, Audit |
| `priya.nair@approveit.test` | Manager | Inbox (requests waiting on her), Delegations |
| `rahul.menon@approveit.test` | Manager | Holds Priya's delegation — "Delegated to me" |
| `alex.smith@approveit.test` | Employee | My Requests, New Request |
| `chris.jones@approveit.test` | Employee | A decided request in history |
| `mei.tan@approveit.test` | Employee | A pending manager change |

The seed is idempotent: it wipes and rebuilds every collection, covering each request
status, a delegation and a manager-change request.

## Scripts

Run from `approveit/`:

| Command | What it does |
|---|---|
| `npm run dev` | API on :4000, web on :5173 |
| `npm run seed --workspace=@approveit/server` | Rebuild the demo dataset |
| `npm run typecheck` | TypeScript across all three workspaces |
| `npm run lint` | ESLint, including accessibility rules |
| `npm run test` | Server (supertest + in-memory Mongo) and client (Testing Library) |
| `npm run build` | Compile the API and build the web bundle |
| `npm run verify` | All of the above, in order |

Current state: **80 server tests, 38 client tests, typecheck and lint clean.**

## Project layout

```
approveit/
├─ packages/shared/     zod schemas, DTOs and constants — one source of truth
│  └─ src/schemas/      auth, request, approval, delegation, workflow, admin, api
├─ server/              Express 5 + Mongoose 9
│  ├─ src/models/       User, LeaveBalance, Request, AuditEvent, Delegation,
│  │                    Notification, Workflow, ManagerRequest
│  ├─ src/services/     business logic (auth, request, approval, delegation, admin…)
│  ├─ src/middleware/   authenticate, authorize, validate, error, rateLimit
│  ├─ src/routes/       thin routers, mounted under /api/v1
│  ├─ src/config/       env, db, logger, OpenAPI document
│  └─ src/seed.ts       the demo dataset
├─ client/              React 19 + Vite 8 + TanStack Router/Query + Tailwind 4
│  └─ src/
│     ├─ routes/        file-based routes (_auth = signed out, _app = signed in)
│     ├─ features/      auth, requests, approvals, delegations, admin, dashboard
│     ├─ components/    ui (shadcn-style, Radix), molecules, organisms, templates
│     └─ styles/        design tokens: light and dark
├─ docker-compose.yaml  Mongo + API + web
├─ run-stack.sh         the same stack without a Compose provider
└─ AGENTS.md            conventions for working in this repo
```

## API

Every response uses one envelope:

```json
{ "success": true, "data": { } }
{ "success": false, "error": { "code": "CONFLICT", "message": "…", "details": { } } }
```

Sign in, then send the token as `Authorization: Bearer <token>`:

```bash
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"priya.nair@approveit.test","password":"Welcome@12"}'
```

**Swagger UI** — http://localhost:4000/api-docs. Click **Authorize**, paste the token,
and every endpoint sends it. Groups: Health, Auth, Requests, Approvals, Delegations,
Notifications, Audit, Admin, Oversight.

### Request lifecycle

```
Raised → Pending (step n of N) → Approved
              ├─ send back → Sent back → (edit) → Pending, restarts at step 1
              ├─ reject   → Rejected            (final)
              └─ withdraw → Withdrawn           (final)
Approved leave before it starts → Cancelled     (final)
```

The server computes the chain: the reporting manager first, plus HR when leave exceeds
3 working days or an expense exceeds ₹5,000. A saved workflow replaces those defaults.

## Accessibility and theming

- Semantic landmarks, labelled fields, `aria-invalid` and `aria-describedby` on every
  error, `aria-current` on steppers, and focus managed by Radix primitives.
- Status is never colour alone — every badge carries a word and a dot.
- Light and dark themes, both tuned by hand; the dark theme is a neutral grey ladder
  (`#0f1013` page → `#17181c` card) with the brand blue lifted for contrast.
- `prefers-reduced-motion` shortens every transition.

## Notes

- The repository was scaffolded from a written design specification; the tokens in
  `client/src/styles/tokens.css` carry those measurements (type scale, spacing, radii,
  status colours).
- `AGENTS.md` documents the conventions: shared schemas only, the single error envelope,
  one loading/empty/error pattern, and one toast vocabulary.
