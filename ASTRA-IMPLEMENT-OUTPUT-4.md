# Token Radar v4 implementation

Local implementation and kit-checked commit `6e43607b3b154208cde68de609765a652cefb3e5`, based on `c6605eb`. This report is a separate workspace handoff for Muse.

| Checklist item | Implementation and local verification |
|---|---|
| 1. Filtered decision | `dashboard/app.js` in `renderTable`, `dashboard/index.html` in `#decision`, and `shots.mjs` place the FARM results on the dossier cover. At $5,000, 10% and 14 days, Lofty nets +$48.79 and +$26.61/h. Half share gives +$7.26/h and 84 days gives +$1.55/h. Capture assertions exercised FARM → SKIP, a search yielding zero matches and a drop-share change that removes the selected row. The selected row, three more names, count, active tab and sort header fit in the frame. |
| 2. Board proof | `lib/model.ts` emits the sealed official list and bucket memberships. `dashboard/app.js` recomputes integer values, total, ordered checksum, distinct slug sets, ranks and kept coefficient vectors. The board shows 40/40 official and 211/211 exact, the 64 → 28 comparison, and the USDD multiplication. `verify-live.mjs` added $1 in a disposable fixture and observed failures for exact dollars, total and checksum. Substituting an official slug failed membership, checksum and bucket agreement. The original page passed every indicator. |
| 3. Execution | `lib/model.ts` and `dashboard/app.js` price one entry and one exit with conditional extra transactions. USDD’s plan requires verification of collateral, maximum mint, debt repayment and redemption. The route assumes the operations can be batched. Any debt interest needs a separate quote. The `dashboard/app.css` detail grid puts nearest priced peers by absolute log-TVL distance beside the budget. At $5,000 / 30 days USDD shows $18.01 drop, $11.10 gas and fees, $16.44 capital cost and −$9.53 net. Net zero requires 15.29% drop share. The capture includes the final redemption step. |
| 4. Validation | `lib/model.ts` computes constant rates from training folds and exposes existing held-out residuals. `dashboard/index.html` and `dashboard/app.js` label selection, Brier, accuracy and band provenance. The deployed 50/50 log ensemble has LOO ×2.76 and walk-forward ×2.80 against flat ×4.92 in walk-forward. From 128 priced, 95 are dated and 92 fitted. Category improves LOO but worsens walk-forward versus size alone. Concrete’s observed cap is 0.35× its held-out prediction. Constant-rate LOO Brier is 0.249583. Full-fit accuracy is 74.27%, walk-forward accuracy 72.59% on 135. The newer 28 use older-fit centers with widths calibrated on all 92 LOO residuals. |
| 5. Release | `dashboard/app.js` fixes share formatting, horizon comparisons, unknown ages, sort/reset, keyboard controls and the TVL state. `verify-ledger.mjs` checks the emitted board, including each step’s cash and minutes, budget subtotal and v3 tuple digest. All 211 passed. A direct comparison with the saved v3 board also matched every rank, slug, implied dollar and horizon. `verify-live.mjs` checked 5 × 211 exports against the ledger, CSV quoting with an embedded comma and quote, the selected Lofty display, decimal share, missing age and Reset after keyboard sorting. A one-cent emitted step error and a corrupted live export each made their verifier exit 1. `main.ts` checks source completeness and filtered cover order. |

## Dossier and kit results

`out/dossier.json` has **58,385 / 65,536 text bytes** and **741,015 / 1,572,864 total bytes**. SHA-256 `435d374ae26999fd01771252604f4fd5f35f434f3ec9bf28a58cc1c44cd3e254`. The same vendor builder packed the raw v4 captures into 933,999 bytes. Lossless re-encoding saved **192,984 dossier bytes**.

| Screenshot | Chromium PNG bytes | RGB filter 0, zlib 9 bytes |
|---|---:|---:|
| `screenshots/1-filtered.png` | 194,209 | 154,150 |
| `screenshots/2-board.png` | 223,637 | 173,291 |
| `screenshots/3-detail.png` | 237,472 | 183,139 |

All three 1440 × 960 images matched their raw captures pixel for pixel. Packed payloads and SHA-256 digests matched repository PNGs. At reduced 1080 × 720 preview size, automated checks covered 34 text regions for frame bounds, glyph height and ink contrast. Browser checks also tested visibility and occlusion. This was a programmatic preview check. Human visual review remains with Muse.

On the commit above, `makefun check` with the supplied `transcripts.tar.gz` (7 sessions) and `--origin https://make.fun` returned **14 passed, 0 failed, 6 skipped, 5 checked at submission**. The supplied archive predates this implementation session. The CLI measured 60.7% authored-line coverage with that archive. No remote push or submission was performed.
