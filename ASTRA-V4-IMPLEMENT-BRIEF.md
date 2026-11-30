# Token Radar v4 — Implementation Brief (Astra implements, Muse verifies)

## Role
You are the implementer for Token Radar v4. Implement the Round 4 checklist below in the repo, verify it locally, and commit it. **Muse will independently verify your implementation against this brief afterwards — do not submit, do not push.** Your job is implementation + local verification only.

## The checklist (from ASTRA-REVIEW-OUTPUT-4.md §E, incorporating Round 3)
Implement these 5 items, in this order:

### 1. Filtered view first (was fourth)
- Reorder the screenshots so the filtered view is FIRST. Keep the active FARM button, result count, sort label, the selected Lofty row and several other names visible in that frame.
- Pin the current ticket/share/horizon beside the +$48.79 and +$26.61/h verdict.
- In the same frame show half-share $7.26/h and fixed-84-day $1.55/h (the decision reversal).
- Clear selections that leave the filtered set (fix the FARM→SKIP residue: opening Lofty under FARM then clicking SKIP must not leave Lofty open labelled "SKIP filter").
- Test FARM→SKIP, empty search, and a live scenario change before capture.
- Files: `dashboard/app.js` (filter/selection), `shots.mjs` (capture order + scroll).

### 2. Board + exact integrity proof, high priority
- Put 40/40 official, 211 ranked, the integrity result and an active sort beside the first rows.
- Use a compact side or adjacent panel for the 64→28 walk-forward comparison, flat baseline, and one row's worked multiplication (USDD $59.315M × 64.1096% ≈ $38.026M).
- Shorten the formula; move the fixed-horizon comparison to the farm section.
- **Strengthen the integrity proof** (Round 3): the current "this table = board.json" indicator accepts almost 2% error and several failing branches still show a green check. Build the page proof from recomputed integers and distinct slug sets: verify official slug membership using the sealed slug list in generated data, recompute the integer implied values, recompute the sum and bucket totals, derive each icon from its predicate. Either compare the full kept coefficient vector or label exactly what was compared. Prove it with a disposable fixture: change a row by $1 and swap one official slug — each relevant indicator must fail.
- Drop a rigid board-first prescription; the leaders make evidence and rows legible together.
- Files: `dashboard/index.html`, `dashboard/app.js`, `lib/model.ts` (generated reference data), `shots.mjs`.

### 3. Route specificity + one checkable economic threshold
- Keep the USDD detail. Lead with "#1 by implied value · SKIP at $5,000 / 30 days", then $18.01 expected drop, $11.10 fees, $16.44 capital cost and −$9.53 net.
- Put the valuation and nearest priced peers alongside the ledger.
- Spell out eligible collateral, maximum mint, required repayment and redemption as prerequisites to verify. Price the actual route, or mark any extra transaction as conditional.
- Show the required share for net zero at the selected ticket, derived from the same live ledger.
- Prefer a complete, legible budget over squeezing every evidence row into this frame.
- Files: `lib/model.ts` (steps/ledger), `dashboard/app.js` (detail/export), `dashboard/app.css` (detail layout), `shots.mjs`.

### 4. Validation corrections + a rejected-term example
- Show the deployed ensemble, flat/size alternatives, sample funnel (128 priced → 95 dated → 92 fitted) and the two held-out misses (LOO ×2.76, WF ×2.80 vs flat ×4.92).
- Say that the same tests informed selection.
- **Fix the labels**: Brier is "mean squared probability error, lower is better" (NOT "share called right"). Label the 74.27% as full-fit accuracy and the 72.59% as walk-forward accuracy (on 135), separately. Fix the constant-rate comparator (the displayed 0.248 uses full-sample prevalence; the actual constant-rate LOO comparison is 0.249583). Fix the band provenance (range multipliers come from all 92 LOO residuals but the WF column applies them to older-cohort-fit predictions — label it "newer 28 · common calibrated band").
- Use the existing evidence for rejected terms and show a named peer's held-out residual if available. **Do NOT copy beni's sign-stability threshold and do NOT change the selected fit** — defer any new sign-stability gate until a matched-cohort experiment supports it. The point is to explain a rejection, not to change the model.
- Files: `lib/model.ts` (value/odds selection), `dashboard/index.html` (evidence labels), `dashboard/app.js` (evidence rendering).

### 5. Compression + release checks in the same submission
- **Fix the remaining live-state bugs**: the 3.5% drop printing as 4% in plan/assumptions/controls (use one decimal-preserving percentage formatter everywhere, including the model step formatter); the duplicate 84-day comparison (at an 84-day override the control line compares the fixed scenario with itself and calls the second set "per-protocol" — price the actual per-row horizons, or label the second column with the active override and collapse an identical comparison; interpolate the active ticket or omit it); the missing-age step text (delete the counted-time sentence; say "listing date unavailable" in the age field; for the 7 rows with unknown age, do not substitute the horizon for missing age and call it "days tracked"); sort-then-Reset (restore implied-descending on Reset; put buttons only in sortable headers; expose aria-sort); the TVL row (label "before entry: pause / while held: exit review").
- **Fix the verification scripts**: `verify-ledger.mjs` must read the emitted board (not rebuild rows) and must exit with a non-zero status when it reports mismatches (currently it has no `process.exit` and exits 0 even on MISMATCH). `verify-live.mjs` must parse CSV with quoting when expanding beyond Lofty and assert the exported plan's horizon, share, costs and time. `shots.mjs` must make the oversize-capture check fail the capture job (currently it only logs).
- **Re-encode the final screenshots losslessly** (Round 3's measured method: 8-bit RGB PNG, scanline filter 0, zlib level 9; it saved 390,520 dossier bytes on v3 with identical pixels — re-measure for v4, do not assume the same saving). Verify decoded pixels match, source completeness, and kit caps.
- **Rebuild and re-verify**: rebuild the dossier, re-shoot all screenshots, check each frame at reduced preview size for named rows, units, controls and verdict. Check all emitted step costs/times and compare the 211 ranked dollars against v3 (they must match exactly). Run the kit's pre-submit check (`makefun check`, 14 items) on the intended commit and transcripts.
- Drop a size-only receipt. Defer a fourth screenshot unless it adds a distinct decision at readable scale.
- Files: `verify-ledger.mjs`, `verify-live.mjs`, `shots.mjs`, `main.ts`, `dashboard/app.js`.

## Frozen — do NOT change
- **The fitted model**: the 50/50 log-space ensemble (size-only + size+growth), its coefficients, the sample (128 priced → 95 dated → 92 fitted; older 64 train / newer 28 evaluate), the odds model with age², snapshot-day wording. Do NOT change the selected fit, the sample definition, or copy beni's sign-stability gate.
- **The 211-row order and the 211 implied dollar values**: they must match v3 exactly. Verify this with the (fixed) verify-ledger.
- **Watchlist and 758-protocol reconciliation**, separation of traded comps, live controls/exports, capital-adjusted net, fixed-horizon sensitivity.
- Keep stating that a short qualifying interaction may fail to secure the assumed payout.

## Hard budget
- Dossier text is **64,487 / 65,536 UTF-8 bytes — only 1,049 bytes of headroom**. Any added source text must be paid for by trimming elsewhere. Round 3 identified the cuts: replace the 1,690-byte introductory comment block in `dashboard/app.js:1–25` with one short provenance comment; the file has 5,189 bytes of `//` comment lines in total; consolidate the repeated coverage/WF text in `app.js:293–311`, the second copy of the range in each row at `448–463`, and the duplicate live budget narrative at `278,544–551`. Measure the built text after each change.
- Dossier total cap 1,572,864 bytes; each screenshot ≤512 KiB.

## Repo and references
- Repo: ~/workspace/makefun/token-radar/ (commit c6605eb = v3, the baseline). Read ASTRA-REVIEW-OUTPUT-4.md (§E is the checklist) and ASTRA-REVIEW-OUTPUT-3.md (Round 3 details, bug list, compression method) before you start. The competitor screenshots are in ~/workspace/makefun/competitors/ for reference only — do not copy their text or numbers.
- Build: `rm -rf out && mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ~/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json` (Node 24, stdlib only). Screenshots: `node shots.mjs`. Rebuild once more after re-shooting so the dossier picks up the new images.
- Check: the kit CLI at ~/workspace/makefun/token-radar-kit/token-radar-01-kit/cli/makefun.mjs, `makefun check` (14 items, needs `--transcripts transcripts.tar.gz` and `--origin https://make.fun`).

## Deliverables — what "done" means
1. All 5 checklist items implemented in the repo.
2. `verify-ledger.mjs` and `verify-live.mjs` pass with correct (non-zero-on-failure) exit codes; 211 ranked dollars match v3 exactly; `makefun check` 14 passed, 0 failed.
3. Screenshots re-shot (filtered view first), losslessly re-encoded, decoded pixels verified identical to the captures; dossier rebuilt; text and total caps measured and within limits.
4. **Commit the changes locally** (a single clear v4 commit, or a small number of logical commits). **Do NOT push to GitHub and do NOT submit to make.fun** — Muse verifies first, and the user authorises push/submit separately.
5. Write an implementation summary to ~/workspace/makefun/token-radar/ASTRA-IMPLEMENT-OUTPUT-4.md: for each of the 5 items, what changed (file + section), the verification result, and anything you could not complete or had to interpret. Include the new commit SHA and the measured dossier text/total bytes.

## Output
Print a short summary (the 5 items' status, verification results, commit SHA, dossier bytes). Be specific and cite file paths. If a checklist item cannot be implemented as written, say so and explain what you did instead — do not silently substitute.
