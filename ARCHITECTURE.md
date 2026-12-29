# Architecture

One API process serves Fastify routes, a stateless authenticated MCP transport, the assistant and the lifecycle worker. PostgreSQL is the durable source of truth. React renders SSE progress, cart changes and explicit approval actions.

```mermaid
flowchart LR
    Browser --> Chat
    Browser --> REST
    Chat --> Parser[NIM or deterministic parser]
    Parser --> State[Conversation state and approval checks]
    State --> Client[Authenticated MCP client]
    Client --> MCP
    External[External assistant] --> MCP
    MCP --> Commerce
    REST --> Commerce
    Commerce --> Guards[Guardrails and transaction]
    Guards --> PostgreSQL
    Simulator --> PostgreSQL
    PostgreSQL --> Events[Order event stream]
    Events --> Browser
```

## Storage and invariants

The Prisma schema models 24 entities. Two additive migrations create foreign keys, uniqueness constraints, status indexes, one default address per user, bounded spice and quantity checks and an order-item immutability trigger. Amounts are integer paise. Request and response amounts use rupees. Use `prisma migrate deploy` following review. Avoid reset, force push and automatic destructive migrations.

The seed checks the exact ID sequences, six city names, 25 dishes per restaurant, all 40 intent IDs, enums, values and foreign keys. A transaction bulk-inserts missing records and compares every source attribute and allergen set. Conflicting rows abort the seed. Source descriptions are stored verbatim but omitted from projections, tool traces and model input.

The delivery point is the owner's selected address. Evaluation users get deterministic coordinates per city. ETA is preparation minutes plus the ceiling of Haversine kilometres × 1.3 × 60 / 20. The slowest dish sets cart ETA. Catalogue is_open is authoritative. Search filters by city first, checks policy, then orders by exact name match, combined ratings, ETA and ID. At this dataset size ranking candidates for one city in memory keeps the implementation simple.

## Agent

The OpenAI-compatible NIM client requests JSON with a fixed extraction prompt, validates the output with Zod and merges constraints with local extraction. The request includes the current utterance plus bounded context about active choices, clarifications and request limits. Catalogue descriptions and authentication headers never go to NIM. An external model can propose search fields. Deterministic code selects actions and renders validated results. Missing configuration or inference failure uses the local grammar and emits provider information. Inference has a 12-second timeout and one SDK retry. MCP calls have individual timeouts and a 12-call turn limit. Mutating tools are never retried blindly.

A conversation stores its owner, state, active dish, suggestions, restrictions and pending preview. A conditional database lease prevents overlapping turns. Every turn starts at UNDERSTANDING_INTENT. Unclear requests enter NEEDS_CLARIFICATION. SEARCHING can lead to RECOMMENDING or UPDATING_CART. PREVIEW_READY obtains a real MCP preview. HIGH_VALUE_APPROVAL requires a matching amount before WAITING_FOR_CONFIRMATION. Only an exact approval in the correct state enters PLACING_ORDER. A successful order ends in COMPLETED. TRACKING_ORDER handles recent orders and cancellation. IDLE is the initial state. Per-state tool lists restrict execution. A stale or unrelated turn clears the pending approval.

Genie sends the caller's access token to the resolved MCP URL through the official SDK. It prefers an explicitly configured `MCP_BASE_URL`; otherwise it derives the loopback MCP endpoint from the Fastify runtime port. The two user-only approval actions use authenticated internal REST injection after matching exact phrases. All food selection, cart operations, previews, placements, tracking and cancellation go through real HTTP MCP calls. Cart and checkout protections are shared with REST. No database transaction is held open while waiting for a model.

## Lifecycle and memory

Checkout persists the next due time and step interval. Each tick selects overdue orders, compares the stored status and schedule, and appends the next event in the same transaction as the update. The worker continues after a restart. Concurrent workers cannot both advance an identical snapshot. Valid progress is PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED. Cancellation is terminal and allowed through PREPARING. SSE replays the event history and polls for new committed changes. Reconnects can deduplicate by event ID.

Preference summaries derive from delivered orders after the user's clearing cutoff. Counts include frequent dishes, cuisines, restaurants, typical local hour, spice and mean spend. “Order my usual” rechecks the selected dish through the cart tool. Turning memory off or on moves the cutoff. Ranking uses the current meal period in IST, explicit preferences, remembered favourites, and optional city temperature. Weather failure falls back to the other signals.

## Group checkout

The group row is locked before participant profile rows in a stable order. The group menu uses the host’s selected location and separate constraints. Items are attributed to members. Every item must fit the host and its contributor, and shared lines must fit every participant. The validator checks each contributor's budget, then quotes the combined quantities under the host's budget. The preview binds the group version and participant profile versions as well as the host snapshot. Placement closes the group and preserves personal carts. Members poll every four seconds.

## Browser state

Vite serves React Router, Tailwind utilities, custom responsive CSS and packaged DM Sans and Fraunces fonts. The authenticated client reads SSE with fetch. Tool and recommendation events are persisted alongside the assistant turn. Stored events omit the private approval context. The chat UI restores the thread, displays safe status fields, and sends edited voice drafts through the same text endpoint. A post-placement MCP read provides a full cart version. Zustand rejects older versions, and a session generation prevents cross-account retries or updates.

The report endpoint reads the measured JSON at runtime and projects a bounded response. Individual labels come from the original public evaluation requests. The dashboard never receives full evaluation traces or order lines.
