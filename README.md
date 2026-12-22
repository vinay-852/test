# Approvelt

Approval workflow engine. Design spec: [`../html`](../html) · build plan: [`../PLAN.md`](../PLAN.md).

## Prerequisites

- Node **26.15+** (`nvm use` reads `.nvmrc`)
- MongoDB 8 (local or Atlas)

## Setup

```bash
npm install
cp server/.env.example server/.env     # set MONGO_URI and JWT_SECRET
cp client/.env.example client/.env     # VITE_API_URL
```

## Run

```bash
npm run dev        # server :4000 + client :5173
npm run verify     # typecheck, lint, test, build
```

API docs: http://localhost:4000/api-docs · Health: http://localhost:4000/api/v1/health
