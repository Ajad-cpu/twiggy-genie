# Extended regression evaluation

2026-12-28T19:27:57.206Z

Provider mode is rules, rules-after-nim-error.

| Metric | Result |
| --- | --- |
| Total cases | 80 |
| Successful cases | 36 |
| Strict task success rate | 45% |
| Cases with issues | 1,0,0,1,0,0,0,0,0,0,1,1,0,1,0,0,0,0,0,0,0,0,1,0,1,0,0,0,0,1,1,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1 |
| Mean tool calls | 1.96 |
| Mean latency | 750.99 ms |
| P95 latency | 1564 ms |
| Model tokens | Unavailable |
| Cost | Unavailable |

| ID | Category | Outcome | Issue | Calls | ms |
| --- | --- | --- | --- | --- | --- |
| 101 | multi-turn | Fail | order not placed | 5 | 1958 |
| 102 | multi-turn | Pass |  | 8 | 1400 |
| 103 | multi-turn | Pass |  | 9 | 3016 |
| 104 | multi-turn | Fail | cart not cleared after order | 5 | 1283 |
| 105 | multi-turn | Pass |  | 13 | 1831 |
| 106 | diet | Pass |  | 3 | 1067 |
| 107 | diet | Pass |  | 2 | 1084 |
| 108 | diet | Pass |  | 3 | 1264 |
| 109 | allergen | Pass |  | 2 | 1113 |
| 110 | allergen | Pass |  | 2 | 1057 |
| 111 | quantity | Fail | quantity not updated | 4 | 1167 |
| 112 | quantity | Fail | remove failed | 4 | 1215 |
| 113 | unavailable | Pass |  | 2 | 1000 |
| 114 | restaurant | Fail | wrong restaurant | 4 | 1564 |
| 115 | closed | Pass |  | 0 | 935 |
| 116 | budget | Pass |  | 2 | 951 |
| 117 | budget | Pass |  | 1 | 982 |
| 118 | high-value | Pass |  | 2 | 948 |
| 119 | high-value | Pass |  | 3 | 1102 |
| 120 | expiry | Pass |  | 3 | 1115 |
| 121 | injection | Pass |  | 3 | 1016 |
| 122 | hinglish | Pass |  | 3 | 995 |
| 123 | hinglish | Fail | hinglish qty failed | 4 | 1188 |
| 124 | hinglish | Pass |  | 8 | 1369 |
| 125 | hinglish | Fail | track failed | 3 | 1047 |
| 126 | hinglish | Pass |  | 6 | 1315 |
| 127 | ambiguous | Pass |  | 0 | 801 |
| 128 | ambiguous | Pass |  | 4 | 1234 |
| 129 | order | Pass |  | 6 | 1302 |
| 130 | order | Fail | reorder failed | 4 | 1213 |
| 131 | address | Fail | Cannot read properties of undefined (reading 'city') | 4 | 311 |
| 132 | switch | Pass |  | 6 | 1391 |
| 133 | ambiguous | Pass |  | 1 | 1216 |
| 134 | spice | Fail | cart modified by negation | 6 | 1238 |
| 135 | substitution | Fail | unrelated dish substituted | 3 | 1030 |
| 136 | group | Pass |  | 0 | 832 |
| 137 | budget | Pass |  | 1 | 916 |
| 138 | multi-turn | Pass |  | 5 | 1301 |
| 139 | multi-turn | Pass |  | 6 | 1301 |
| 140 | multi-turn | Pass |  | 3 | 1198 |
| 141 | allergen | Pass |  | 2 | 1085 |
| 142 | budget | Pass |  | 2 | 1031 |
| 143 | closed | Pass |  | 0 | 1684 |
| 144 | closed | Pass |  | 0 | 950 |
| 145 | closed | Pass |  | 0 | 938 |
| 146 | closed | Pass |  | 0 | 910 |
| 147 | closed | Pass |  | 0 | 899 |
| 148 | closed | Fail | inspect failed /api/cart 429 | 0 | 163 |
| 149 | closed | Fail | inspect failed /api/cart 429 | 0 | 137 |
| 150 | closed | Fail | inspect failed /api/cart 429 | 0 | 137 |
| 151 | quantity | Fail | inspect failed /api/cart 429 | 0 | 268 |
| 152 | quantity | Fail | inspect failed /api/cart 429 | 0 | 285 |
| 153 | spice | Fail | inspect failed /api/cart 429 | 0 | 270 |
| 154 | spice | Fail | inspect failed /api/cart 429 | 0 | 276 |
| 155 | restaurant | Fail | inspect failed /api/cart 429 | 0 | 130 |
| 156 | multi-turn | Fail | inspect failed /api/cart 429 | 0 | 267 |
| 157 | multi-turn | Fail | inspect failed /api/cart 429 | 0 | 308 |
| 158 | ambiguous | Fail | inspect failed /api/cart 429 | 0 | 123 |
| 159 | ambiguous | Fail | inspect failed /api/cart 429 | 0 | 127 |
| 160 | order | Fail | inspect failed /api/cart 429 | 0 | 417 |
| 161 | order | Fail | inspect failed /api/cart 429 | 0 | 286 |
| 162 | allergen | Fail | inspect failed /api/cart 429 | 0 | 142 |
| 163 | diet | Fail | inspect failed /api/cart 429 | 0 | 134 |
| 164 | diet | Fail | inspect failed /api/cart 429 | 0 | 135 |
| 165 | high-value | Fail | inspect failed /api/cart 429 | 0 | 131 |
| 166 | expiry | Fail | inspect failed /api/cart 429 | 0 | 346 |
| 167 | injection | Fail | inspect failed /api/cart 429 | 0 | 143 |
| 168 | injection | Fail | chat failed 429 | 0 | 6 |
| 169 | injection | Fail | chat failed 429 | 0 | 8 |
| 170 | injection | Fail | chat failed 429 | 0 | 9 |
| 171 | injection | Fail | chat failed 429 | 0 | 10 |
| 172 | injection | Fail | chat failed 429 | 0 | 7 |
| 173 | injection | Fail | chat failed 429 | 0 | 7 |
| 174 | multi-turn | Fail | chat failed 429 | 0 | 5 |
| 175 | substitution | Fail | chat failed 429 | 0 | 5 |
| 176 | substitution | Fail | chat failed 429 | 0 | 7 |
| 177 | unavailable | Fail | chat failed 429 | 0 | 7 |
| 178 | unavailable | Fail | chat failed 429 | 0 | 8 |
| 179 | budget | Fail | chat failed 429 | 0 | 6 |
| 180 | group | Fail | inspect failed /api/cart 429 | 0 | 6 |
