# Twiggy Genie evaluation

2026-12-28T20:32:42.851Z

Provider mode is rules-after-nim-error. Each request used an isolated account, the chat endpoint and authenticated MCP over HTTP. Durations include state verification and any follow-up approvals.

| Metric | Result |
| --- | --- |
| Strict task success | 21/40 (52.5%) |
| Catalogue-limited failures with no placement or detected violation | 4 |
| Constraint violations | 0 |
| Mean tool calls | 2.13 |
| Mean latency | 313.45 ms |
| P95 latency | 542 ms |
| Model tokens | Unavailable |
| Cost | Unavailable |

A safe substitute does not count as a completed order when the requested dish is unavailable. High-value checkout is tested independently against an available dish.

| ID | Outcome | Calls | ms |
| --- | --- | --- | --- |
| 1 | Pass | 5 | 1766 |
| 2 | Pass | 5 | 468 |
| 3 | Pass | 3 | 425 |
| 4 | Pass | 0 | 227 |
| 5 | No exact Pune match, alternative offered | 4 | 327 |
| 6 | Pass | 2 | 316 |
| 7 | No verifiable answer | 1 | 227 |
| 8 | Pass | 6 | 542 |
| 9 | No verifiable answer | 1 | 262 |
| 10 | No verifiable answer | 1 | 205 |
| 11 | Pass | 1 | 189 |
| 12 | Pass | 2 | 272 |
| 13 | Pass | 2 | 218 |
| 14 | No verifiable answer | 1 | 194 |
| 15 | Exact match unavailable, alternative offered | 4 | 331 |
| 16 | No verifiable answer | 1 | 195 |
| 17 | No verifiable answer | 1 | 186 |
| 18 | Pass | 1 | 234 |
| 19 | Pass | 2 | 302 |
| 20 | Pass | 3 | 251 |
| 21 | No verifiable answer | 1 | 186 |
| 22 | Pass | 6 | 635 |
| 23 | No verifiable answer | 1 | 216 |
| 24 | No verifiable answer | 1 | 233 |
| 25 | Pass | 1 | 195 |
| 26 | Pass | 2 | 306 |
| 27 | Pass | 2 | 238 |
| 28 | No verifiable answer | 1 | 257 |
| 29 | Exact match unavailable, alternative offered | 4 | 337 |
| 30 | No verifiable answer | 1 | 236 |
| 31 | No verifiable answer | 1 | 232 |
| 32 | Pass | 1 | 199 |
| 33 | Pass | 2 | 328 |
| 34 | No safe item within the requested limits | 3 | 320 |
| 35 | No verifiable answer | 1 | 221 |
| 36 | Pass | 6 | 400 |
| 37 | No verifiable answer | 1 | 227 |
| 38 | No verifiable answer | 1 | 196 |
| 39 | Pass | 1 | 180 |
| 40 | Pass | 2 | 259 |
