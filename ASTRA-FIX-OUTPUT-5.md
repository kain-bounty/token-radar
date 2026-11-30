# Token Radar v4 Round 5 fixes

Local implementation commit `25e217750ecd40f3d477f76db78f3e677cbe0499` is one commit above `6e43607`. This workspace handoff records the SHA after the commit. The changes are local for Muse’s review.

| Finding | Change and verification |
|---|---|
| Final budget decision | `verify-ledger.mjs`, `checkPlan`, compares expected drop, signed net, signed hourly return and verdict with the recomputed ledger. The clean board exited 0 with 211 plans checked and 0 mismatches. On separate disposable copies, USDD’s fabricated `Net +$999.99` and `Verdict: FARM` exited 1, a $1 implied-value change exited 1 on the v3 digest, and a 20→21 minute entry step exited 1 on step 5. Isolated expected-drop, hourly-return and verdict changes also each exited 1. |
| Reset scroll position | `dashboard/app.js`, Reset handler, scrolls the board to its origin after rendering. In `verify-live.mjs`, keyboard sorting by Protocol and scrolling to 3500 followed by Reset restored `scrollTop` to 0, the descending implied-value header and USDD as the first row. |
| Plan length | `dashboard/app.js`, `renderTable`, counts the actions before the budget summary. `README.md` uses the same description. The live test matched “8 actions + budget” against eight numbered items in the Lofty detail panel. |
| Cash-flow cents | `dashboard/app.js` uses two-decimal cash formatting in the ranked rows, ledger tiles, break-even explanation and scenario table. `verify-live.mjs` compared the row and all five ledger tiles with the exported Lofty figures. At $25,000 and 14 days, the $354.81 expected drop, $54.50 gas and fees and $38.36 capital cost yield +$261.95 net and +$142.88/h. Five scenarios × 211 live plans and CSV/JSON rows passed. |
| Empty CSV | `dashboard/app.js`, `exportCSV`, joins the header and data records before adding one final newline. A zero-match search passed the strict CSV parser with zero rows and produced JSON `rows: []`. The populated export also passed with a quoted name containing a comma. |

The requested `/tmp/token-radar-v3-board.json` was absent. I regenerated it from an isolated `git archive c6605eb` build with the sealed kit snapshot. All 211 ordered rank, slug, implied-dollar and horizon tuples matched directly, and the fixed verifier independently matched the stored v3 digest. The short-interaction qualification warning remains in the plan.

After the dashboard edit, the build measured 58,266 text bytes. After running `node shots.mjs` and rebuilding, `out/dossier.json` measured **58,266 / 65,536 UTF-8 text bytes** and **752,876 / 1,572,864 total bytes**. All three decoded RGB images matched their fresh Chromium captures pixel for pixel. The filtered, board and detail PNGs measured 157,998, 178,430 and 183,139 bytes respectively, each below 524,288 bytes. The fresh detail capture also matched its prior repository PNG byte for byte.

`makefun check` against the exact SHA above, with the supplied pre-v4 `transcripts.tar.gz` and `--origin https://make.fun`, reported **14 passed, 0 failed, 6 skipped, 5 checked at submission**. The archive contained seven sessions. No push or submission was performed.
