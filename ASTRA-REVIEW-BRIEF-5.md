# Token Radar v4 — Round 5 Review Brief (Astra re-reviews v4)

## Role
You are the reviewer for Token Radar v4. **You implemented v4 — review it as if someone else wrote it.** Be harsh. Look for what you missed, what does not match the checklist, and what could still lose points. Do not rubber-stamp your own work. Muse already did an independent verification (summary below); your job is a fresh, independent audit, not a repeat of Muse's checks.

## What to review
- The v4 commit: `6e43607b3b154208cde68de609765a652cefb3e5` (baseline v3: `c6605eb`).
- Repo: ~/workspace/makefun/token-radar/. The built dossier is at `out/dossier.json` (text 58,385 / 65,536 bytes, total 741,015 / 1,572,864 bytes). Screenshots: `screenshots/1-filtered.png`, `screenshots/2-board.png`, `screenshots/3-detail.png` (1440×960 each).

## The agreement (what v4 was supposed to do)
The Round 4 checklist (ASTRA-REVIEW-OUTPUT-4.md §E, 5 items) — read it before you start:
1. Filtered view first (active FARM button, result count, sort label, Lofty row + other names, $26.61/h → $7.26/h → $1.55/h in one frame; clear selections that leave the filtered set).
2. Board + exact integrity proof (40/40, 211 ranked, integrity result beside first rows; compact WF panel; USDD worked multiplication; proof from recomputed integers, distinct slug sets, recomputed sums; $1 and slug-swap fixtures must fail).
3. USDD route specificity ("#1 by implied value · SKIP at $5,000 / 30 days", −$9.53 breakdown, collateral/max-mint/repayment/redemption prerequisites, valuation + nearest priced peers, required share for net zero).
4. Validation corrections + a rejected-term example (Brier = mean squared probability error; 74.27% full-fit vs 72.59% WF accuracy; constant-rate LOO Brier 0.249583; band provenance; do NOT change the fitted model or copy beni's sign-stability gate).
5. Compression + release checks (fix 3.5%→4% export text, duplicate 84-day comparison, missing-age step text, sort-then-Reset, TVL row; verify-ledger must read the emitted board and exit non-zero on mismatch; verify-live must assert exported plan fields; shots.mjs oversize check must fail the job; lossless re-encode; 211 ranked dollars match v3 exactly).

Frozen constraints (must still hold): the fitted model (ensemble, coefficients, sample 128→95→92, odds age²), the 211-row order, the 211 implied dollar values (must match v3 exactly), snapshot-day wording, 758-protocol reconciliation, live controls/exports, capital-adjusted net, fixed-horizon sensitivity.

## Muse's independent verification (for reference — do your own checks)
Muse verified (2026-12-01 ~01:00 Shanghai) and reported to the user:
- 211 rows match v3 exactly (0 mismatches, identical totals; USDD row identical: implied $38,026,492, fitted $59,314,831, odds 0.6411, horizon 30).
- verify-ledger: Muse corrupted USDD by $1, it exited 1 (digest mismatch vs v3); restored, exit 0. The Round 3 exit-code bug is fixed.
- verify-live passes (exit 0); its fixture test correctly flags the $1 mutation and slug swap.
- makefun check: 14 passed, 0 failed, 6 skipped, 5 checked at submission.
- Brier label fixed; constant-rate LOO Brier 0.249583 confirmed in out/data.js; break-even 15.29% computed (app.js:527); FARM→SKIP selection clearing confirmed (app.js:422 + shots.mjs:46-49); decimal percent formatter (toFixed(1)) present.
- Dossier: 58,385/65,536 text bytes, 741,015 total. Images ordered 1-filtered, 2-board, 3-detail.
- USDD farm steps rewritten with prerequisites; budget/net −$9.53 unchanged.

## Two caveats to examine (do not skip these)
1. The `makefun check` used the supplied `transcripts.tar.gz` (7 sessions), which predates this implementation session. Assess whether the thinking/authored-line coverage (60.7%) and the transcript record are still adequate for submission, or whether a fresh transcript archive is needed.
2. The screenshot preview check was programmatic (34 text regions, bounds, contrast, occlusion). **You cannot see images directly — OCR the three screenshots with tesseract and check the frames yourself**: are the named rows, units, controls and verdicts legible at 1440×960 and at a reduced preview size? Is anything clipped, overlapped, or unreadable? Is the filtered view actually first and does it show what item 1 requires?

## What to check (your own audit)
- Re-verify each of the 5 checklist items against the actual code, the built dossier, and the screenshots. For each item: implemented as agreed, partially, or not — with file/line evidence.
- Re-check the frozen constraints (model, 211 rows, 211 dollars) independently — do not take Muse's word for it.
- Hunt for remaining bugs: live-state regressions (filter/selection/sort/Reset/scenario changes), export mismatches (page vs CSV vs JSON), label errors, and anything the judge could penalise under the 5 criteria (working radar, value model, farm plans, dashboard as a page, looks).
- Compare v4 against v3: is v4 strictly better on every criterion the judge reads? Anything v4 lost relative to v3?
- Assess the two caveats above and say what, if anything, must be done about them before submitting.

## Deliverables
1. Write the full review to ~/workspace/makefun/token-radar/ASTRA-REVIEW-OUTPUT-5.md. Structure it like the Round 3/4 outputs: findings per checklist item, bugs, presentation, the caveats, and a clear verdict.
2. **Verdict (state it plainly at the top)**: is v4 ready to submit as-is, ready after specific fixes (list them), or not ready (and why)? If fixes are needed, rank them and say which are must-fix before submitting.
3. Print a short summary (the verdict, the most important findings, and any must-fix items). Be specific and cite file paths. If you find nothing wrong, say so explicitly and explain what you checked — do not just say "looks good".

## Rules
- Do NOT push to GitHub. Do NOT submit to make.fun. Do NOT modify the v4 commit or the built dossier — this is a review, not another implementation round. If you find a bug, report it; do not fix it.
- Do NOT change the model, the sample, or the 211 rows.
