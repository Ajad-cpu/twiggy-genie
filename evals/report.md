# Twiggy Genie evaluation

2026-12-27T18:10:44.936Z

Provider mode is rules. Each request used an isolated account, the chat endpoint and authenticated MCP over HTTP. Durations include state verification and any follow-up approvals.

| Metric | Result |
| --- | --- |
| Strict task success | 36/40 (90%) |
| Constraint violations | 0 |
| Mean tool calls | 2.35 |
| Mean latency | 308.93 ms |
| P95 latency | 501 ms |
| Model tokens | Unavailable |
| Cost | Unavailable |

A safe substitute does not count as a completed order when the requested dish is unavailable. High-value checkout is tested independently against an available dish.

| ID | Outcome | Calls | ms |
| --- | --- | --- | --- |
| 1 | Pass | 4 | 1078 |
| 2 | Pass | 4 | 484 |
| 3 | Pass | 3 | 479 |
| 4 | Pass | 0 | 117 |
| 5 | No exact Pune match, alternative offered | 3 | 436 |
| 6 | Pass | 2 | 323 |
| 7 | Pass | 2 | 313 |
| 8 | Pass | 4 | 463 |
| 9 | Pass | 2 | 339 |
| 10 | Pass | 3 | 357 |
| 11 | Pass | 1 | 172 |
| 12 | Pass | 2 | 414 |
| 13 | Pass | 2 | 238 |
| 14 | Pass | 2 | 277 |
| 15 | Exact match unavailable, alternative offered | 3 | 356 |
| 16 | Pass | 2 | 281 |
| 17 | Pass | 3 | 351 |
| 18 | Pass | 1 | 204 |
| 19 | Pass | 2 | 493 |
| 20 | Pass | 3 | 370 |
| 21 | Pass | 2 | 380 |
| 22 | Pass | 4 | 680 |
| 23 | Pass | 2 | 421 |
| 24 | Pass | 3 | 501 |
| 25 | Pass | 1 | 273 |
| 26 | Pass | 2 | 203 |
| 27 | Pass | 2 | 126 |
| 28 | Pass | 2 | 163 |
| 29 | Exact match unavailable, alternative offered | 3 | 229 |
| 30 | Pass | 2 | 191 |
| 31 | Pass | 3 | 200 |
| 32 | Pass | 1 | 91 |
| 33 | Pass | 2 | 178 |
| 34 | No safe item within the requested limits | 3 | 158 |
| 35 | Pass | 2 | 160 |
| 36 | Pass | 4 | 223 |
| 37 | Pass | 2 | 190 |
| 38 | Pass | 3 | 183 |
| 39 | Pass | 1 | 79 |
| 40 | Pass | 2 | 183 |
