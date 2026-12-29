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

Connect the same repository root. Vercel uses `vercel.json`:
- Install: `npm ci`
- Build: `npm run build -w frontend`
- Output: `frontend/dist`

Set `VITE_API_URL=https://<your-backend-domain>`, using only the backend origin with no `/api` suffix.

## 6. Verification

Generate the public Railway domain, set `FRONTEND_URL` to the exact Vercel origin, redeploy, then run:
```bash
DEPLOYED_API_URL=https://<backend-domain> DEPLOYED_FRONTEND_URL=https://<frontend-domain> npm run verify:deployment
```

The smoke script creates fresh evaluation accounts and does not change real users.
