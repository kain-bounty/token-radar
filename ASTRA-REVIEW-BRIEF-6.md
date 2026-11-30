# Token Radar v4 — Round 6 Final Review Brief (pre-submission check)

## Role
You are the final reviewer before submission. This is the last check. Review the fixed v4 commit and give a clear go / no-go for submitting it. **You implemented the fixes — review them as if someone else wrote them.** Be harsh. The user will submit on your verdict, so do not rubber-stamp. Muse already independently verified the 5 fixes (summary below); your job is a fresh, independent final audit, not a repeat of Muse's checks.

## What to review
- The fixed commit: `25e217750ecd40f3d477f76db78f3e677cbe0499` (on top of v4 `6e43607`, baseline v3 `c6605eb`).
- Repo: ~/workspace/makefun/token-radar/. The built dossier is at `out/dossier.json` (text 58,266 / 65,536 bytes, total 752,876 / 1,572,864 bytes). Screenshots: `screenshots/1-filtered.png` (157,998 bytes), `screenshots/2-board.png` (178,430 bytes), `screenshots/3-detail.png` (183,139 bytes, unchanged from v4).

## The 5 fixes (from ASTRA-REVIEW-OUTPUT-5.md, implemented in 25e21775)
Read ASTRA-FIX-OUTPUT-5.md for the implementation summary. Verify each fix independently:
1. **verify-ledger blind spot**: the verifier must now compare expected drop, signed net, signed hourly return and verdict with the recomputed ledger. Test: the fabricated USDD `+$999.99 / FARM` verdict must FAIL with a non-zero exit (it passed with exit 0 before the fix). The $1 implied-value change and the 20→21 minute step change must still fail with exit 1. The clean board must pass with exit 0.
2. **Reset scroll**: on Reset, the board container must scroll back to origin (`scrollTop` 0) in addition to restoring the sort. Test: sort by Protocol, scroll to 3500, press Reset — assert `scrollTop` is 0 and USDD is first.
3. **Plan length**: the board must say "8 actions + budget" (computed as `farm_steps.length - 1`), not "9 steps."
4. **Cash-flow cents**: at $25,000, Lofty's row, detail panel and JSON must agree to the cent (+$261.95 net, +$142.88/h; expected-drop tile $354.81). No whole-dollar rounding in the table while the detail shows cents.
5. **Empty CSV**: a zero-match search must export a header and one terminating newline only (no blank record). A strict CSV parser must return zero records, matching JSON `rows: []`.

## Muse's independent verification of the fixes (for reference — do your own checks)
Muse verified (2026-12-01 ~06:00 Shanghai) and reported to the user:
- Fabricated USDD `+$999.99 / FARM` verdict: verify-ledger now reports "1 mismatches" and exits 1 (Muse tested this directly on a disposable copy). Clean board: 0 mismatches, exit 0. The blind spot is fixed.
- 211 rows match v3 exactly (0 mismatches on slug+implied+fitted+horizon+odds; totals $961,067,797 both). Model frozen.
- verify-live passes (exit 0): "5 scenarios × 211 live plans and CSV/JSON rows passed; keyboard, Reset and missing age passed."
- Reset scroll fix confirmed in code (`dashboard/app.js:626` `scrollTo(0, 0)`) and in the new verify-live assertion (`verify-live.mjs:86-90`, scrollTop 3500 → Reset → 0).
- "8 actions + budget" confirmed as a computed label (`dashboard/app.js:440`, `farm_steps.length - 1`).
- Cents formatting confirmed (`dashboard/app.js:21,23`, two-decimal `fmtUsd`/`cash`).
- Dossier: 58,266/65,536 text bytes, 752,876 total. Images filtered-first. makefun check: 14 passed, 0 failed.
- The fix session WAS saved (Pi ran without `--no-session`): `~/.pi/agent/sessions/--home-hatch-workspace-makefun-token-radar--/2026-11-30T21-53-52-026Z_01a22e73-3598-7067-8ae9-f2e9dc1c1e86.jsonl`. The v4 implementation session is still missing (it used `--no-session` and was never saved).

## What to check (your own final audit)
- Re-verify each of the 5 fixes against the actual code, the built dossier, and the screenshots. For each: fixed as agreed, partially, or not — with file/line evidence.
- Re-check the frozen constraints (model, 211 rows, 211 dollars) independently — do not take Muse's word for it.
- **Hunt for ANY remaining problem** that could lose points or block submission: live-state regressions, export mismatches, label errors, presentation issues in the three screenshots (OCR them — you cannot see images directly), and anything the judge could penalise under the 5 criteria. Pay special attention to whether the fixes introduced any regression (e.g., the cents change breaking a displayed value, the Reset scroll change breaking the capture, the CSV change breaking a populated export).
- Assess submission readiness: the dossier text/total caps, the screenshots (each ≤512 KiB), the makefun check result, and whether the fixed commit is in a submittable state. Note: the transcript bundle is a SEPARATE step the user will handle after this review — do not try to rebuild the bundle; just assess whether the CODE and DOSSIER are ready.

## Deliverables
1. Write the full review to ~/workspace/makefun/token-radar/ASTRA-REVIEW-OUTPUT-6.md. Structure it like the Round 5 output: findings per fix, any remaining problems, and a clear verdict.
2. **Verdict (state it plainly at the top)**: GO (submit this commit) or NO-GO (problems found — list them, ranked, and say which are must-fix before submitting). If GO, say explicitly that you found no remaining problem. If NO-GO, be specific about what must change.
3. Print a short summary (the verdict, the most important findings, and any must-fix items). Be specific and cite file paths.

## Rules
- Do NOT push to GitHub. Do NOT submit to make.fun. Do NOT modify the commit or the built dossier — this is a review, not another implementation round. If you find a problem, report it; do not fix it.
- Do NOT change the model, the sample, or the 211 rows.
