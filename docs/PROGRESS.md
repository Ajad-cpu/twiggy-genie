# Submission checklist

Local verification on 28 December 2026 IST used Node 22.24.0, PostgreSQL 18 and Chrome. The project remains a simulation. No deployment, commit, push, reset or catalogue replacement was performed.

## Completed locally

- [x] Inspect the existing npm workspaces, source, schema, SQL, data, tests and prior results. Resolve the README conflict while preserving the full guide and incoming summary. Stage the resolved README. The merge still awaits a commit.
- [x] Install locked dependencies with npm ci. The system Node 22.12.0 was below the minimum for one lint dependency. Use an isolated current Node 22 runtime without changing the machine default or dependency versions.
- [x] Apply both reviewed migrations to a new isolated local database. Seed twice and verify 120 restaurants, 3,000 dishes, six cities, 3,133 allergen links and 40 original intents. Preserve the dataset and schema files.
- [x] Complete missing responsive styles, typography, navigation, form controls, loading states, cards, drawers and checkout. Bound the welcome image and crop the 1122 × 1402 cuisine sheet as two columns by four rows. The original cuisine images illustrate categories.
- [x] Exercise demo clipboard, separate manual and one-click demo sessions, regular registration and sign-in, logout, menu, quantities, replacement, removal, clearing, address changes, diet and allergy conflicts, repair and versioned checkout.
- [x] Exercise authenticated chat streaming, tool timelines, conversation history, recommendation selection, preview, contextual yes, high-value approval, tracking and cancellation. Verify checkout returns the authoritative cart version. Check all seven requested Hinglish examples and seven allergen categories.
- [x] Test browser voice events for editable drafts, no automatic sending, Hindi and English selection, permission failure and unsupported-browser fallback.
- [x] Exercise delivery-based memory, usual-order preview, clearing and disabling memory. Verify group joining across two independent contexts, member changes and host checkout without altering personal carts.
- [x] Check scoped credential issuance and revocation, SDK authorization and measured evaluation summaries. Keep credentials out of reports.
- [x] Verify local production builds and cross-origin requests. Exercise a non-default PORT, exact frontend origin, internal MCP, public endpoint display, event streaming, all six cities, search filters, and competition switches enabled and disabled.
- [x] Verify responsive screens at 375 × 812, 390 × 844, 768 × 1024, 1366 × 768, 1440 × 900 and 1920 × 1080. Inspect the 90 PNGs in the local screenshots directory by viewport. The local gallery is screenshots/index.html. Invitation fields are masked.
- [x] Update setup, deployment, security, API, architecture, MCP, evaluation and walkthrough documentation.

## Checks

| Command | Result |
| --- | --- |
| npm run db:generate | Prisma Client generated |
| npm run build | Backend and production frontend built |
| npm run lint | Passed |
| npm run typecheck | Root and both workspaces passed |
| npm run test | 42 passed in six files |
| npm run test:mcp | Three passed, also included in Vitest |
| npm run test:e2e | Eight passed, including a two-context group checkout and visual matrix |
| npm run eval | 36/40 strict passes, four catalogue-limited failures, zero detected violations, rules fallback |
| npm run check:private | Public example, ignored files, source and browser bundle checked |

See the [measured report](../evals/report.md) for individual outcomes, duration and provider information.

## Remaining external checks

- [ ] The private environment contains no NVIDIA API key or model. Supply the server key privately, run the structured probe, then verify live chat usage and rerun evaluation. The fallback run cannot measure NIM accuracy, tokens or cost.
- [ ] The configured database is local. Supply the intended private Neon connection before reviewing and applying the migrations and seeding that project.
- [ ] Test physical microphone capture and audible replies in a supported browser with permission. Browser callback tests do not measure recognition quality. Live weather was disabled.
- [ ] Review and authorize any merge commit, push, Railway or Vercel deployment independently. Verify the real hosted origin and streaming after deployment.

## Files changed in the submission pass

- `.github/workflows/ci.yml`
- `.gitignore`
- `ARCHITECTURE.md`
- `backend/src/agent/conversation-state.ts`
- `backend/src/agent/language.ts`
- `backend/src/agent/orchestrator.ts`
- `backend/src/routes/commerce.ts`
- `backend/src/routes/groups.ts`
- `backend/src/routes/integrations.ts`
- `backend/src/services/catalogue.ts`
- `backend/src/services/evaluation.ts`
- `backend/src/services/group.ts`
- `backend/src/services/profile.ts`
- `docs/API.md`
- `docs/EVALUATION.md`
- `docs/MCP.md`
- `docs/PROGRESS.md`
- `docs/SECURITY.md`
- `evals/report.md`
- `evals/results.json`
- `evals/run.ts`
- `frontend/src/App.tsx`
- `frontend/src/components/Cart.tsx`
- `frontend/src/components/Common.tsx`
- `frontend/src/components/Voice.tsx`
- `frontend/src/index.css`
- `frontend/src/pages/Chat.tsx`
- `frontend/src/pages/Discover.tsx`
- `frontend/src/pages/Engineering.tsx`
- `frontend/src/pages/Groups.tsx`
- `frontend/src/pages/Orders.tsx`
- `frontend/src/pages/Profile.tsx`
- `frontend/src/pages/Welcome.tsx`
- `frontend/src/services/api.ts`
- `frontend/src/store/session.ts`
- `frontend/src/types/index.ts`
- `frontend/vite.config.ts`
- `playwright.config.ts`
- `README.md`
- `tests/e2e/flows.spec.ts`
- `tests/e2e/visual.spec.ts`
- `tests/e2e/voice.spec.ts`
- `tests/integration/features.test.ts`
- `tests/integration/mcp.test.ts`
