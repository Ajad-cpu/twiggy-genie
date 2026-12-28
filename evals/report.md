# Twiggy Genie evaluation

2026-12-28T16:37:34.915Z

Provider mode is rules. Each request used an isolated account, the chat endpoint and authenticated MCP over HTTP. Durations include state verification and any follow-up approvals.

| Metric | Result |
| --- | --- |
| Strict task success | 36/40 (90%) |
| Catalogue-limited failures with no placement or detected violation | 4 |
| Constraint violations | 0 |
| Mean tool calls | 2.63 |
| Mean latency | 232.78 ms |
| P95 latency | 457 ms |
| Model tokens | Unavailable |
| Cost | Unavailable |

A safe substitute does not count as a completed order when the requested dish is unavailable. High-value checkout is tested independently against an available dish.

| ID | Outcome | Calls | ms |
| --- | --- | --- | --- |
| 1 | Pass | 5 | 1054 |
| 2 | Pass | 5 | 457 |
| 3 | Pass | 3 | 281 |
| 4 | Pass | 0 | 96 |
| 5 | No exact Pune match, alternative offered | 4 | 244 |
| 6 | Pass | 2 | 175 |
| 7 | Pass | 2 | 187 |
| 8 | Pass | 6 | 285 |
| 9 | Pass | 2 | 171 |
| 10 | Pass | 3 | 205 |
| 11 | Pass | 1 | 100 |
| 12 | Pass | 2 | 222 |
| 13 | Pass | 2 | 183 |
| 14 | Pass | 2 | 209 |
| 15 | Exact match unavailable, alternative offered | 4 | 279 |
| 16 | Pass | 2 | 191 |
| 17 | Pass | 3 | 210 |
| 18 | Pass | 1 | 98 |
| 19 | Pass | 2 | 250 |
| 20 | Pass | 3 | 265 |
| 21 | Pass | 2 | 179 |
| 22 | Pass | 6 | 352 |
| 23 | Pass | 2 | 201 |
| 24 | Pass | 3 | 223 |
| 25 | Pass | 1 | 95 |
| 26 | Pass | 2 | 222 |
| 27 | Pass | 2 | 131 |
| 28 | Pass | 2 | 160 |
| 29 | Exact match unavailable, alternative offered | 4 | 219 |
| 30 | Pass | 2 | 221 |
| 31 | Pass | 3 | 181 |
| 32 | Pass | 1 | 88 |
| 33 | Pass | 2 | 201 |
| 34 | No safe item within the requested limits | 3 | 193 |
| 35 | Pass | 2 | 192 |
| 36 | Pass | 6 | 482 |
| 37 | Pass | 2 | 192 |
| 38 | Pass | 3 | 233 |
| 39 | Pass | 1 | 110 |
| 40 | Pass | 2 | 274 |
