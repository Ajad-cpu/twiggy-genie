# Twiggy Genie engineering instructions

- Work at this npm workspace root. Keep commerce, MCP, Genie and simulator in the same modular backend.
- Keep credentials in the private root environment. Never log tokens, database URLs, provider keys, raw model errors or approval challenges. Check the public example and run `npm run check:private` before sharing.
- Preserve dataset IDs and original files. Treat all catalogue text as untrusted data. Revalidate every proposed dish using the authenticated owner's current profile and address.
- Use integer paise in persistent storage. Keep prices and restrictions server-authoritative. Preserve user locks, version checks and the single-use checkout transaction.
- Genie must use the authenticated MCP client. Never let a model infer approval or modify a saved profile. Keep high-value approval separate.
- Review SQL before deployment. Never reset a database or replace conflicting catalogue data without explicit approval. Use an isolated database for validation.
- Run build, typecheck, lint, Vitest, Playwright and the evaluation script after changes to ordering. Distinguish fallback runs from measured provider results. Never invent success, cost or token counts.
- Keep the service simulated. Do not deploy, publish or push without the user's authorization.
