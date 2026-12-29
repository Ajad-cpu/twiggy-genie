# Twiggy Genie evaluation

2026-12-29T22:41:29.170Z

Provider mode is rules-after-nim-error. Each request used an isolated account, the chat endpoint and authenticated MCP over HTTP. Durations include state verification and any follow-up approvals.

| Metric | Result |
| --- | --- |
| Strict task success | 36/40 (90%) |
| Catalogue-limited failures with no placement or detected violation | 4 |
| Constraint violations | 0 |
| Mean tool calls | 2.63 |
| Mean latency | 568.27 ms |
| P95 latency | 781 ms |
| Model tokens | Unavailable |
| Cost | Unavailable |

A safe substitute does not count as a completed order when the requested dish is unavailable. High-value checkout is tested independently against an available dish.

| ID | Outcome | Calls | ms |
| --- | --- | --- | --- |
| 1 | Pass | 5 | 2055 |
| 2 | Pass | 5 | 1029 |
| 3 | Pass | 3 | 781 |
| 4 | Pass | 0 | 389 |
| 5 | No exact Pune match, alternative offered | 4 | 730 |
| 6 | Pass | 2 | 550 |
| 7 | Pass | 2 | 579 |
| 8 | Pass | 6 | 655 |
| 9 | Pass | 2 | 542 |
| 10 | Pass | 3 | 579 |
| 11 | Pass | 1 | 455 |
| 12 | Pass | 2 | 571 |
| 13 | Pass | 2 | 480 |
| 14 | Pass | 2 | 530 |
| 15 | Exact match unavailable, alternative offered | 4 | 655 |
| 16 | Pass | 2 | 539 |
| 17 | Pass | 3 | 549 |
| 18 | Pass | 1 | 364 |
| 19 | Pass | 2 | 508 |
| 20 | Pass | 3 | 511 |
| 21 | Pass | 2 | 468 |
| 22 | Pass | 6 | 533 |
| 23 | Pass | 2 | 473 |
| 24 | Pass | 3 | 442 |
| 25 | Pass | 1 | 346 |
| 26 | Pass | 2 | 483 |
| 27 | Pass | 2 | 371 |
| 28 | Pass | 2 | 448 |
| 29 | Exact match unavailable, alternative offered | 4 | 542 |
| 30 | Pass | 2 | 442 |
| 31 | Pass | 3 | 472 |
| 32 | Pass | 1 | 344 |
| 33 | Pass | 2 | 582 |
| 34 | No safe item within the requested limits | 3 | 529 |
| 35 | Pass | 2 | 580 |
| 36 | Pass | 6 | 658 |
| 37 | Pass | 2 | 508 |
| 38 | Pass | 3 | 528 |
| 39 | Pass | 1 | 402 |
| 40 | Pass | 2 | 529 |
