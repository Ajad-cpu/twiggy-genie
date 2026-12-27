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

The Prisma schema models 22 entities. The additive migration creates foreign keys, uniqueness constraints, status indexes, one default address per user, bounded spice and quantity checks and an order-item immutability trigger. Amounts are integer paise. Request and response amounts use rupees. Use `prisma migrate deploy` following review. Avoid reset, force push and automatic destructive migrations.

The seed checks the exact ID sequences, six city names, 25 dishes per restaurant, all 40 intent IDs, enums, values and foreign keys. A transaction bulk-inserts missing records and compares every source attribute and allergen set. Conflicting rows abort the seed. Source descriptions are stored verbatim but omitted from projections, tool traces and model input.

The delivery point is the owner's selected address. Evaluation users get deterministic coordinates per city. ETA is preparation minutes plus the ceiling of Haversine kilometres × 1.3 × 60 / 20. The slowest dish sets cart ETA. Catalogue is_open is authoritative. Search filters by city first, checks policy, then orders by exact name match, combined ratings, ETA and ID. At this dataset size ranking candidates for one city in memory keeps the implementation simple.

## Agent

The OpenAI-compatible NIM client requests JSON with a fixed extraction prompt, validates the output with Zod and merges constraints with local extraction. Only the user's current utterance is submitted. Catalogue descriptions and authentication headers never go to NIM. An external model can propose search fields. Deterministic code selects actions and renders validated results. Missing configuration or inference failure uses the local grammar and emits provider information. Inference has a 12-second timeout and one SDK retry. MCP calls have individual timeouts and a 12-call turn limit. Mutating tools are never retried blindly.

A conversation stores its owner, state, active dish, suggestions, restrictions and pending preview. A conditional database lease prevents overlapping turns. Every turn starts at UNDERSTANDING_INTENT. Unclear requests enter NEEDS_CLARIFICATION. SEARCHING can lead to RECOMMENDING or UPDATING_CART. PREVIEW_READY obtains a real MCP preview. HIGH_VALUE_APPROVAL requires a matching amount before WAITING_FOR_CONFIRMATION. Only an exact approval in the correct state enters PLACING_ORDER. A successful order ends in COMPLETED. TRACKING_ORDER handles recent orders and cancellation. IDLE is the initial state. Per-state tool lists restrict execution. A stale or unrelated turn clears the pending approval.

Genie sends the caller's access token to the configured MCP URL through the official SDK. The two user-only approval actions use authenticated internal REST injection after matching exact phrases. All food selection, cart operations, previews, placements, tracking and cancellation go through real HTTP MCP calls. Cart and checkout protections are shared with REST. No database transaction is held open while waiting for a model.

## Lifecycle and memory

Checkout persists the next due time and step interval. Each tick selects overdue orders, compares the stored status and schedule, and appends the next event in the same transaction as the update. The worker continues after a restart. Concurrent workers cannot both advance an identical snapshot. Valid progress is PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED. Cancellation is terminal and allowed through PREPARING. SSE replays the event history and polls for new committed changes. Reconnects can deduplicate by event ID.

Preference summaries derive from delivered orders after the user's clearing cutoff. Counts include frequent dishes, cuisines, restaurants, typical local hour, spice and mean spend. “Order my usual” rechecks the selected dish through the cart tool. GroupOrder and GroupMember, plus interfaces in types/extensions.ts, reserve future group, voice and ranking work.
