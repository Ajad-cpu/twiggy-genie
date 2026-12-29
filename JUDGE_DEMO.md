# Judge Demo

1. Open the deployed frontend and choose **Create account**. Complete manual signup, profile city, diet, allergen and budget fields, then sign in normally.
2. Open **Genie** and try: `A vegetarian dinner without dairy under 350`.
3. Try a simultaneous restriction: `Something spicy under 300, vegetarian, no peanuts`.
4. Use a visible suggestion: `Doosra wala`.
5. Add an allergy during an active cart flow: `Make it two, no peanuts`.
6. Ask for an order preview and inspect the complete item, total and ETA summary.
7. Reply `confirm order` only after the preview. A total above ₹2000 requires a separate high-value approval before normal confirmation.
8. Open **Orders** and watch the simulated status progress; cancellation is available before dispatch.
9. Open **MCP integrations** or MCP Inspector at `/mcp`, use a bearer evaluation token or a scoped credential, run `tools/list`, then call `search_restaurants`, `preview_order` and `place_order`.
10. For Hinglish, try `Doosra wala` or `Pehla wala`.

## Confirmation enforcement

The backend creates a random, expiring confirmation associated with the user, cart version, profile version and exact snapshot. Every `place_order` call revalidates ownership, expiry, cart contents, total and constraints in a locked database transaction. A confirmation is consumed once. Cart or profile changes invalidate it.

## Clarification vs action

The parser separates preference updates, discovery, direct ordering, cart edits and confirmations. Restriction-bearing food requests continue into search. It asks only when the dish or cart target is ambiguous, and selection is limited to recommendations actually shown in the conversation.

## Genuine evaluation failure and fix

A prior run incorrectly accepted unrelated recommendations. The current original evaluation validates dataset dishes and constraints. The latest measured run is 36/40, zero detected constraint violations, with four catalogue-limited cases. The extended run is 19/22 with zero detected constraint violations and real MCP tool execution. All measured results are rules fallback: NVIDIA verification returned 403 Forbidden for the configured model and tested accessible candidates, so provider inference is not reported as verified.
