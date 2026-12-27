# Twiggy Genie

An AI-powered ordering assistant with MCP integration, explicit checkout approval, personalized recommendations, voice input and live order tracking.

Twiggy Genie is a simulated food-ordering service for human users and MCP assistants. The React client talks to one Fastify process that hosts commerce, authenticated Streamable HTTP MCP, a conversation agent and a persistent order simulator. There are no payments or real deliveries. Taxes and delivery fees are ₹0. Estimates use catalogue preparation times and simulated travel.

## Getting started

Use Node 22.13+ or 24 LTS, npm and an empty project database on Neon or local PostgreSQL. Run commands at the workspace root. The lockfile pins the installed packages.

```sh
npm ci
npm run setup
```

Edit the private root `.env`. Setup creates it from the example and generates a random JWT secret if missing. Set `DATABASE_URL` to a PostgreSQL connection string. On Neon use the project connection string with TLS, preferably a direct endpoint for schema deployment. Use a dedicated development database for automated tests and evaluations. The Windows helper `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/local-postgres.ps1` optionally initializes or restarts a separate loopback-only PostgreSQL 18 cluster under the current user's LocalAppData on port 55439. It leaves any populated DATABASE_URL alone.

```sh
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Open [Twiggy Genie](http://localhost:5173) and create an account. Try “order something spicy under 300 that arrives in 30 minutes” in Bengaluru. A preview needs a separate “confirm order” turn. “Make it two” changes the active dish, subject to the order limit. “Clear my cart” starts fresh. The demo starts at a simulated city location. Use Addresses for named locations and coordinates.

## Competition walkthrough

Select **Try Live Demo**, or use Sign in with the public account below. Each entry creates a separate simulated visitor, profile, cart, conversations and history. Sign out from Navigation. Register a regular account to retain history across logins and issue personal MCP credentials.

| Name | Email | Password |
| --- | --- | --- |
| Twiggy Demo | demo@twiggy.example | TwiggyDemo@2026 |

- Discover searches the supplied six-city catalogue. Ratings, diet, price, delivery time, allergies, availability and spice 0–5 use server data. Photos illustrate cuisines. Names can differ from the cuisine suggested by a restaurant’s branding.
- Genie supports English, common Hinglish and selected Hindi phrases. Try “300 rupaye ke andar spicy khana order karo.” Review the tool history, cart, price and ETA. “Yes” only confirms a current ordinary preview. Above the configured threshold, approve the exact amount separately before confirmation. “Mera order kahan hai?” tracks the order.
- Where Web Speech recognition is available, select English or Hindi and press Voice. Review and edit the transcript, then press Send. Read replies is optional. Use text if microphone access or recognition is unavailable. The browser may process speech remotely.
- Set diet, allergies, preferred cuisine, spice, budget and memory on Profile. Clear a budget by leaving it empty. Check incompatible items before using the repair action. Preferences summarizes delivered orders and offers meal suggestions. Order my usual opens an editable request in Genie.
- In Groups, create a table, copy its one-hour invitation and open it in a different browser context. Sign in there and join automatically. Pick personal or shared dishes. Members can change their own contributions. Only the host reviews, checks out, closes or rotates the invitation. The personal cart stays separate.
- Orders shows live simulated progress, cancellation before dispatch and reorder. Open MCP integrations for tools and scoped credentials, or Engineering report for measured outcomes.

### Why these checks matter

1. A confirmation ID ties checkout to the authenticated owner, price, items, location, expiry and versions. The database claims it once inside the order transaction, so a repeated click or stale preview cannot create another order.
2. Genie asks when the target is unclear, the exact dish is unavailable or a restaurant change would discard items. A specific selection or a sufficiently constrained order can reach a preview. The parser cannot grant approval.
3. Intent 5 asks for ten paneer biryanis in Pune. There is no matching catalogue entry. The agent quotes an alternative and awaits a selection. We kept this as a strict failure, added checks for streamed alternatives, and verified the two-step high-value path separately with six real D0001 portions.

The Vite development proxy connects to port 4000. The API has [liveness](http://localhost:4000/health) and [database readiness](http://localhost:4000/ready) routes. The authenticated MCP endpoint is `http://localhost:4000/mcp`.

## Environment

| Key | Meaning |
| --- | --- |
| DATABASE_URL | Required PostgreSQL URI. Never put this in the frontend. |
| JWT_SECRET | Private signing key, generated by setup. Supply a secret through the deployment environment in production. |
| NVIDIA_API_KEY | Server-side NIM credential for model-backed intent extraction. |
| NVIDIA_BASE_URL | OpenAI-compatible endpoint, defaults to https://integrate.api.nvidia.com/v1 |
| NVIDIA_MODEL | Configurable model ID. Run `npm run nim:check` after setting the API key to probe live structured output and save a passing model. |
| PORT, FRONTEND_URL | API port 4000 and exact CORS origin http://localhost:5173 by default. |
| MCP_BASE_URL | Full trusted MCP endpoint used by the internal SDK client. Use 127.0.0.1 and the deployed port for same-process traffic. |
| NODE_ENV | development, test or production |
| ENABLE_DEMO_LOGIN | Enable both public demo entry points. Defaults off in production. |
| ENABLE_WEATHER | Optional city-centre temperature for ranking. Off by default. |
| ENABLE_EVAL_TOKEN | Enable fresh isolated evaluation users only on a competition or development instance. Disable for normal public use. |
| CONFIRMATION_EXPIRY_MINUTES | Five by default. |
| HIGH_VALUE_ORDER_THRESHOLD | INR threshold for an extra challenge, at most 2000. |
| DEMO_STEP_SECONDS | 0 runs roughly on the ETA clock. Set to 3 for faster transitions. |
| VITE_API_URL | Public backend origin at frontend build time. Omit for local Vite proxy. |

Without a verified model Genie runs a bounded multilingual parser over the same MCP transport. Unsupported requests may need clarification. Never infer NIM quality from fallback results. The browser keeps the session in tab-scoped sessionStorage. Sign out on shared devices.

## Validation

```sh
npm run build
npm run typecheck
npm run lint
npm test
npm run test:mcp
npm run test:e2e
npm run check:private
npm run eval
```

The integration suite needs the migrated, seeded database and enabled evaluation tokens. It creates persistent simulated users and orders. The Playwright suite starts the compiled backend and Vite itself, so leave test ports 4100 and 5174 free. It uses Chrome on Windows and Chromium elsewhere. Use `npx playwright install chromium` on Linux. Set `TWIGGY_SCREENSHOTS=true` for local PNG evidence under `screenshots/<width>x<height>/`. Use `NODE_ENV=test`, `ENABLE_DEMO_LOGIN=true` and `ENABLE_EVAL_TOKEN=true` for automated tests. Use an isolated, migrated and seeded database. The report includes the strict score and catalogue-limited failures separately.

The [measured evaluation](evals/report.md) passed 36 of 40 strict cases on rules fallback, with four catalogue-limited failures and zero detected constraint violations. Provider token usage and cost were unavailable. See [verification and remaining work](docs/PROGRESS.md) for browser evidence and external checks.

## Deployment

Use the repository root for both deployments. Railway builds the backend, applies existing migrations and starts the simulator in the API process. Configure the environment above, set the correct internal port for MCP_BASE_URL, seed once, and allow the Vercel origin. Vercel builds only the frontend with VITE_API_URL set to the Railway HTTPS origin. Keep the database and model credentials exclusive to Railway. No deployment is performed by setup.

- On Railway, install workspace dev dependencies for the build and Prisma CLI. Use the project root, `railway.json`, the platform-provided `PORT`, `NODE_ENV=production` and the exact HTTPS Vercel origin without a trailing slash as `FRONTEND_URL`. Omit `MCP_BASE_URL` to use the runtime port on loopback or set the matching full internal URL. Avoid a stale development port. Set a strong private signing secret. Review both SQL migrations before enabling pre-deploy, then run `npm run db:seed` once in the backend environment. Verify `/ready` and the database counts. Conflicting data stops seeding.
- On Vercel, use the root and `vercel.json`. Build with only the public `VITE_API_URL` set to the backend origin. Rebuild after changing it. The remote Streamable HTTP endpoint is that backend origin followed by `/mcp`. Keep streaming responses unbuffered. Include `evals/results.json` and `data/intents.json` in the backend service for the authenticated dashboard.
- On the competition instance explicitly enable **both** `ENABLE_DEMO_LOGIN=true` and `ENABLE_EVAL_TOKEN=true`. On normal production set both to `false`. See [MCP](docs/MCP.md) for the isolated evaluator request and external connection examples. No hosted URL is assumed.

## Repository

| Path | Responsibility |
| --- | --- |
| frontend/ | React, Vite, Tailwind, routing, Zustand, authentication, SSE and cart |
| backend/src/ | config, controllers, services, routes, middleware, guardrails, simulator, MCP and agent |
| data/ | Original JSON, CSV and dataset notes |
| prisma/ | Schema, reviewed SQL migration and idempotent seed |
| tests/ | Unit, integration, security, concurrency and browser suites |
| evals/ | Runner and measured JSON and Markdown reports |
| scripts/ | Environment setup, optional local PostgreSQL, NIM and privacy checks |
| docs/, .github/workflows/ | Contracts, evaluation notes and CI |

See [architecture](ARCHITECTURE.md), [REST](docs/API.md), [MCP](docs/MCP.md), [security](docs/SECURITY.md), [evaluation](docs/EVALUATION.md) and [the latest report](evals/report.md).
