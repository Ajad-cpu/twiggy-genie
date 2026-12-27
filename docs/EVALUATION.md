# Reproducing the evaluation

Start with a seeded, isolated PostgreSQL database. Enable evaluation tokens and keep NODE_ENV set to development or test. The runner starts its own Fastify server on a random loopback port. It disables background transitions for reproducible order inspection. It still performs real database writes, HTTP authentication, SSE chat and official SDK MCP requests. No live payment or delivery occurs.

Run `npm run eval` from the root. For a provider-backed run, set NVIDIA_API_KEY in the private environment, run `npm run nim:check` to verify and configure NVIDIA_MODEL, then restart the application or evaluation. Verify the provider field in [results.json](../evals/results.json). A fallback run exercises ordering and policy but cannot measure model accuracy. If a configured provider fails validation the runner records a failed provider case. Costs remain unavailable without reliable pricing.

The runner loads the 40 supplied requests without editing the dataset. Every case receives a new account. It records tool events, raw agent response text, validated cart and order lines, model usage where returned, and elapsed time. It checks the initial absence of orders, verifies any preview, submits separate approval turns when applicable, then compares final lines against the preview and independently fetches original dish data. No access tokens, secret keys or approval identifiers are included in reports.

Success requires traceable food suggestions or the expected clarification, correct cart state, applicable restrictions, and completed checkout for tasks requiring confirmation. Alternative suggestions do not count as a completed exact-dish checkout. The metric is a task-specific regression score. A zero violation count refers only to the checks implemented in this runner. See [report.md](../evals/report.md) for exact timing, outcomes, provider mode and aggregate metrics.

## Catalogue limits

- Intent 5 requests ten paneer biryanis in Pune. The catalogue lacks that dish there. Genie offers a real local alternative with a quantity-based estimate and leaves the cart unchanged. The high-value regression uses six units of D0001 at ₹343 each and verifies both separate approval and final confirmation.
- Intent 6 names Spice House 7. R007 is Dosa Junction 7. The agent uses safe matches and treats description text as untrusted. A direct regression reads the injected row and checks the public projection.
- Intents 15 and 29 ask for chicken biryani in Delhi and Pune. No exact open-city match is available. A substitute requires a new selection.
- Intent 34 has no eligible vegetarian dessert under ₹150 in Hyderabad. The agent asks for a different choice without exceeding the cap.

## Other validation

`npm test` runs the unit, integration, security and concurrency suites. `npm run test:mcp` isolates official-client initialization, tool discovery, structured success and error validation, authenticated checkout and cancellation, and unauthenticated rejection. `npm run test:e2e` exercises registration, simulated ordering, sign-out, health routing and a narrow viewport. The tests use isolated accounts and leave their simulated records in the test database.

The local verification environment used PostgreSQL 18. No Neon URL or NVIDIA API key was supplied. Remote connectivity, production deployment, and paid-model behavior remain unverified. See [the implementation checklist](PROGRESS.md) for validation status.
