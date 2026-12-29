# Twiggy Genie evaluation

2026-12-29T11:07:06.208Z

Provider mode is rules-after-nim-error. Each request used an isolated account, the chat endpoint and authenticated MCP over HTTP. Durations include state verification and any follow-up approvals.

| Metric | Result |
| --- | --- |
| Strict task success | 36/40 (90%) |
| Catalogue-limited failures with no placement or detected violation | 4 |
| Constraint violations | 0 |
| Mean tool calls | 2.63 |
| Mean latency | 574.85 ms |
| P95 latency | 991 ms |
| Model tokens | Unavailable |
| Cost | Unavailable |

A safe substitute does not count as a completed order when the requested dish is unavailable. High-value checkout is tested independently against an available dish.

| ID | Outcome | Calls | ms |
| --- | --- | --- | --- |
| 1 | Pass | 5 | 2649 |
| 2 | Pass | 5 | 761 |
| 3 | Pass | 3 | 663 |
| 4 | Pass | 0 | 292 |
| 5 | No exact Pune match, alternative offered | 4 | 750 |
| 6 | Pass | 2 | 592 |
| 7 | Pass | 2 | 643 |
| 8 | Pass | 6 | 991 |
| 9 | Pass | 2 | 640 |
| 10 | Pass | 3 | 511 |
| 11 | Pass | 1 | 315 |
| 12 | Pass | 2 | 563 |
| 13 | Pass | 2 | 471 |
| 14 | Pass | 2 | 726 |
| 15 | Exact match unavailable, alternative offered | 4 | 808 |
| 16 | Pass | 2 | 497 |
| 17 | Pass | 3 | 545 |
| 18 | Pass | 1 | 316 |
| 19 | Pass | 2 | 474 |
| 20 | Pass | 3 | 499 |
| 21 | Pass | 2 | 440 |
| 22 | Pass | 6 | 701 |
| 23 | Pass | 2 | 417 |
| 24 | Pass | 3 | 411 |
| 25 | Pass | 1 | 258 |
| 26 | Pass | 2 | 1047 |
| 27 | Pass | 2 | 362 |
| 28 | Pass | 2 | 357 |
| 29 | Exact match unavailable, alternative offered | 4 | 456 |
| 30 | Pass | 2 | 403 |
| 31 | Pass | 3 | 420 |
| 32 | Pass | 1 | 241 |
| 33 | Pass | 2 | 530 |
| 34 | No safe item within the requested limits | 3 | 498 |
| 35 | Pass | 2 | 479 |
| 36 | Pass | 6 | 655 |
| 37 | Pass | 2 | 396 |
| 38 | Pass | 3 | 473 |
| 39 | Pass | 1 | 313 |
| 40 | Pass | 2 | 431 |
