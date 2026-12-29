# Deployment

## 1. Create Neon PostgreSQL

Use an actual Neon PostgreSQL connection string privately. Never add credentials to source or chat. Use a dedicated database for migration testing and preserve all production records.

## 2. Render backend

Repository root: `/`

Build:
```bash
npm ci --include=dev && npm run db:generate && npm run build -w backend
```

Start:
```bash
npm run start
```

Render supplies `PORT`. The service listens on `0.0.0.0`. Health is `/health`; database/catalogue readiness is `/ready`.

## 3. Environment variables

| Variable | Required | Purpose |
|---|---:|---|
| DATABASE_URL | Yes | Hosted PostgreSQL connection string |
| JWT_SECRET | Yes | At least 32 random characters |
| NODE_ENV | Yes | Use `production` |
| PORT | Yes | Supplied by Render |
| FRONTEND_URL | Yes | Exact Vercel origin, for example `https://twiggy.example.com` |
| MCP_BASE_URL | Optional | Omit for automatic `http://127.0.0.1:<PORT>/mcp` resolution |
| ENABLE_EVAL_TOKEN | Recommended on competition instance | Creates isolated evaluation users |
| CONFIRMATION_EXPIRY_MINUTES | Optional | Default 5 |
| HIGH_VALUE_ORDER_THRESHOLD | Optional | Default 2000 rupees |
| DEMO_STEP_SECONDS | Optional | Default 0 |
| NVIDIA_API_KEY | Optional | Server-side NIM credential |
| NVIDIA_BASE_URL | Optional | Default `https://integrate.api.nvidia.com/v1` |
| NVIDIA_MODEL | Optional | Configured available NIM model |

## 4. Build and initial data

After migrations:
```bash
npm run db:seed
npm run db:verify
npm run db:check
```
The seed is repeatable and refuses conflicting catalogue changes. Do not reset an existing database.

## 5. Vercel

Connect the repository root and use the Vercel Services in `vercel.json`. The frontend service root is `frontend/` and the Fastify backend service root is `backend/`. Both services install from the shared root npm workspace; their service commands first change to the repository root. The root lockfile is authoritative, so do not add service-local lockfiles or use `--prefix ..` with npm workspace selectors.

Vercel routes `/api/(.*)` to the backend service and all other paths to the frontend service. The frontend uses same-origin `/api` requests in production, so `VITE_API_URL` is not required.

Configure the backend service with `DATABASE_URL`, `JWT_SECRET`, `NODE_ENV=production`, and `FRONTEND_URL` set to the exact public Vercel origin. `NVIDIA_API_KEY` is optional and only needed for provider-backed model calls; keep it server-side. Set `ENABLE_EVAL_TOKEN=true` only on an evaluation instance. Vercel supplies `PORT` and `VERCEL_URL`.

## 6. Verification

Generate the public Railway domain, set `FRONTEND_URL` to the exact Vercel origin, redeploy, then run:
```bash
DEPLOYED_API_URL=https://<backend-domain> DEPLOYED_FRONTEND_URL=https://<frontend-domain> npm run verify:deployment
```

The smoke script creates fresh evaluation accounts and does not change real users.
