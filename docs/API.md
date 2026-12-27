# HTTP API

Development origin is `http://localhost:4000`. Send JSON bodies and an `Authorization: Bearer <token>` header except for health, login, signup, refresh and evaluation-token issuance. Prices and budgets are INR, quantities are integers from 1 to 99, and delivery times are simulated minutes. Errors use `{ "code": "...", "message": "..." }`.

## Accounts and profiles

| Method and path | Request or result |
| --- | --- |
| GET /health | Service liveness and simulation flag |
| GET /ready | PostgreSQL connectivity, HTTP 503 on failure |
| POST /api/auth/signup | email, password of 10–128 characters, optional city, diet, allergens and budget |
| POST /api/auth/login | email and password. Both login and signup return token and refresh_token. |
| POST /api/auth/refresh | refresh_token. Replaces both credentials and revokes the previous session. |
| POST /api/auth/logout | Revokes the current access and refresh session |
| POST /api/eval/token | Fresh evaluation identity. See [MCP](MCP.md). |
| GET, PATCH /api/profile | Read or change diet, allergens, budget and simulated city. A null budget clears the default. |
| GET, POST /api/addresses | List or create with label, city, lat, lng and optional isDefault |
| PATCH, DELETE /api/addresses/:id | Edit owned fields or remove a non-default address |
| GET, DELETE /api/preferences | Summarize completed orders or clear preference memory |

Cities are Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune. Diet values are veg, nonveg, eggetarian and jain. Supported allergen categories are peanut, tree_nut, dairy, soy, gluten, shellfish and egg. Use an array for JSON and comma-separated values in search URLs.

## Catalogue and cart

| Method and path | Behavior |
| --- | --- |
| GET /api/restaurants | Search restaurants and matching dishes |
| GET /api/restaurants/:id | Read delivery-city restaurant metadata |
| GET /api/restaurants/:id/menu | Read the open restaurant's compatible dishes |
| GET /api/dishes/search | Search by name, rating, ETA and more |
| GET /api/cart | Validated line items and totals |
| POST /api/cart/items | dish_id, quantity and optional stricter rules. Set replace_cart only after explicit consent to replace all current items. |
| PATCH /api/cart/items/:id | Supply quantity. The path accepts the dish ID or owned line ID. |
| DELETE /api/cart/items/:id | Remove one line |
| POST /api/cart/replace | dish_id, new_dish_id, optional quantity and constraints |
| DELETE /api/cart | Clear items, constraints and the one-order budget increase |

Search query keys include q, dish_id, dish_name, restaurant_name, cuisine, city, min_rating, min_price, max_price, spice_level, is_open, page and limit. Page starts at 1 and limit defaults to 25 with maximum 100. Shared order restrictions are diet, allergens, budget, max_eta, min_spice, max_spice and jain_friendly. Spice ranges from 0 to 5. Closed restaurant searches return metadata only. Search never changes the delivery city.

## Orders and streaming

| Method and path | Behavior |
| --- | --- |
| POST /api/orders/preview | Validate the complete cart. Returns confirmation_id, expiry, items, delivery, total, ETA and any high-value challenge. |
| POST /api/orders/approve-budget | Supply amount and approve set to true. A one-order increase expires in 15 minutes. Retry the rejected cart change. |
| POST /api/orders/approve-high-value | Supply confirmation_id, matching challenge and approve set to true. Separate from placement. |
| POST /api/orders | Supply only confirmation_id, after explicit acceptance. |
| GET /api/orders | Most recent 50 orders |
| GET /api/orders/:id | Snapshot and event history |
| POST /api/orders/:id/cancel | Cancel before dispatch |
| GET /api/orders/:id/events | Authenticated SSE history and live updates until terminal |
| POST /api/chat | message and optional conversation_id, streaming SSE |
| POST /mcp | Authenticated MCP Streamable HTTP |

Read the chat stream with fetch to include the bearer header. The first `conversation` event supplies conversation_id for subsequent turns. Events include `usage`, `tool.started`, `tool.completed`, `tool.error`, `cart.updated`, `confirmation.required`, `order.placed`, `order.status.changed`, `message.delta`, `assistant.error` and `done`. Concatenate message.delta text fields. An intervening turn invalidates the pending chat approval. Use “preview order” to obtain a new one. For large totals, enter “approve high value 2058” with the actual amount followed by “confirm order” in another turn. For a saved budget, an explicit “approve budget 2100” authorizes the specified temporary limit.
