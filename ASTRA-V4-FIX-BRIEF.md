# Token Radar v4 — Fix Brief (Round 5 findings)

## Role
You are the implementer fixing the code problems Astra found in the Round 5 review of v4 (commit `6e43607b3b154208cde68de609765a652cefb3e5`). Fix all 5 items below, rebuild, re-verify, and commit locally. **Muse will independently verify your fixes afterwards — do not submit, do not push.** Your job is fixes + local verification only.

## The problems (from ASTRA-REVIEW-OUTPUT-5.md)
Read the full Round 5 review before you start. Fix these 5 items:

### 1. verify-ledger blind spot (the main one — MUST FIX)
- **Problem**: `verify-ledger.mjs` checks step costs and times but omits the final net and verdict. Astra changed only USDD's final budget text from `Net −$9.53` / `Verdict: SKIP` to `Net +$999.99` / `Verdict: FARM` and the verifier still printed "211 emitted plans checked; 0 mismatches" and exited 0. The digest covers rank, slug, implied dollars and horizon, but not the decision fields.
- **Fix**: Compare ALL decision fields in the final budget sentence with the recomputed ledger — expected drop, net, hourly return, and verdict. (Round 5: "Compare all decision fields in the final sentence with the recomputed ledger in a future release check." The relevant code is `verify-ledger.mjs#L34` and the emitted budget is `lib/model.ts#L1134`.)
- **Test**: On a disposable copy, change USDD's budget text to `Net +$999.99` / `Verdict: FARM` — the verifier must now FAIL with a non-zero exit. Also confirm the existing tests still work: a $1 change to an implied dollar and a 20→21 minute step change must still fail with exit 1, and the clean board must pass with exit 0.

### 2. Reset leaves the reader midway down the board (MUST FIX)
- **Problem**: Sort by Protocol, scroll the board to `scrollTop = 3500`, then press Reset. The implied-value descending header returns and the backing list starts with USDD, but the scroll position remains 3500 — Noon and Firelight are visible near the top instead of USDD. (Round 5: `dashboard/app.js#L620`, scroll container `dashboard/app.css#L106`, test `verify-live.mjs#L77`.)
- **Fix**: On Reset, restore the scroll origin (scroll the board container back to the top) in addition to restoring the sort.
- **Test**: Update the test in `verify-live.mjs` to check the scroll position after Reset, not just the header. The existing keyboard test checks the header only — extend it to assert the scroll origin is restored.

### 3. "9 steps" label disagrees with the visible plan
- **Problem**: Each board row promises "9 steps." Opening it shows an eight-item numbered plan because the ninth exported item is the budget summary. (Round 5: `dashboard/app.js#L440`.)
- **Fix**: Describe the plan accurately — "eight actions plus budget" (or equivalent accurate wording). Update the table label and any other place that says "9 steps."

### 4. Cents inconsistency in operating cash flows
- **Problem**: At $25,000 Lofty, the table says `+$262 net · +$143/h`, but the detail and JSON give `+$261.95` and `+$142.88/h`, and the expected-drop tile rounds to `$355`. The verdict agrees, but a reader cannot reproduce the cent-level net from those tiles. (Round 5: `dashboard/app.js#L16` money format, `dashboard/app.js#L518` detail.)
- **Fix**: Use cents consistently for operating cash flows — the table, the detail panel, and the JSON must all show the same values to the cent (e.g., `+$261.95` / `+$142.88/h`). Do not round the table to whole dollars while the detail shows cents.

### 5. Empty search CSV has a blank record
- **Problem**: Empty search produces JSON `rows: []` but a CSV header followed by a blank record (`\n\n`), which a strict reader can treat as a one-field data row. (Round 5: `dashboard/app.js#L574`.)
- **Fix**: Do not emit the blank record. When there are no rows, the CSV should end cleanly after the header (no trailing blank line that reads as a data row).

## Frozen — do NOT change
- **The fitted model**: the 50/50 log-space ensemble, its coefficients, the sample (128 priced → 95 dated → 92 fitted), the odds model with age². Do NOT change the selected fit, the sample, or the 211 implied dollar values.
- **The 211-row order and the 211 implied dollar values**: they must still match v3 exactly. Verify this with the (fixed) verify-ledger.
- **The v4 dossier's substance**: these are correctness/display fixes, not a redesign. Do not change the filtered-first screenshot order, the board layout, or the USDD route content. Only change what the 5 items require.
- Keep stating that a short qualifying interaction may fail to secure the assumed payout.

## Hard budget
- Dossier text is currently **58,385 / 65,536 UTF-8 bytes — 7,151 bytes of headroom**. The fixes touch `dashboard/app.js` (which is packed into the dossier text), so measure the built text after each change and stay within the cap. The `verify-ledger.mjs` / `verify-live.mjs` / `shots.mjs` changes do NOT affect the dossier text (they are verification scripts, not dashboard source).
- Dossier total cap 1,572,864 bytes; each screenshot ≤512 KiB.

## Repo and references
- Repo: ~/workspace/makefun/token-radar/ (commit 6e43607 = v4, the baseline). Read ASTRA-REVIEW-OUTPUT-5.md (the full Round 5 review) and ASTRA-IMPLEMENT-OUTPUT-4.md before you start.
- Build: `rm -rf out && mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ~/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json` (Node 24, stdlib only). Screenshots: `node shots.mjs`. Rebuild once more after re-shooting so the dossier picks up any new images. **Re-shoot the screenshots if any fix changes visible UI text or values** (items 3 and 4 change visible text/numbers — re-shoot and re-encode losslessly; verify decoded pixels match).
- Check: the kit CLI at ~/workspace/makefun/token-radar-kit/token-radar-01-kit/cli/makefun.mjs, `makefun check` (14 items, needs `--transcripts transcripts.tar.gz` and `--origin https://make.fun`). Note: the supplied transcripts archive predates v4 — the check will still use it; do not try to rebuild the transcript bundle in this task.

## Deliverables — what "done" means
1. All 5 items fixed in the repo.
2. `verify-ledger.mjs` now FAILS (non-zero exit) on the fabricated USDD verdict (`+$999.99` / FARM) and on the $1 implied-value change and the 20→21 minute step change; it PASSES (exit 0, 0 mismatches) on the clean board. `verify-live.mjs` passes, including the new Reset scroll-position assertion.
3. The 211 ranked dollars still match v3 exactly (verify with the fixed verifier and a direct comparison against the saved v3 board at `/tmp/token-radar-v3-board.json`).
4. Screenshots re-shot (if items 3/4 changed visible text/values), losslessly re-encoded, decoded pixels verified identical to the captures; dossier rebuilt; text and total caps measured and within limits.
5. `makefun check` on the intended commit: 14 passed, 0 failed (the 5 submission-time items and 6 skips are expected, as before).
6. **Commit the changes locally** (a single clear commit on top of 6e43607, e.g. "Token Radar v4: fix Round 5 findings"). **Do NOT push to GitHub and do NOT submit to make.fun** — Muse verifies first, and the user authorises push/submit separately.
7. Write a fix summary to ~/workspace/makefun/token-radar/ASTRA-FIX-OUTPUT-5.md: for each of the 5 items, what changed (file + section), the verification result (including the fabricated-verdict test), and anything you could not complete or had to interpret. Include the new commit SHA and the measured dossier text/total bytes.

## Output
Print a short summary (the 5 items' status, verification results, commit SHA, dossier bytes). Be specific and cite file paths. If a checklist item cannot be fixed as written, say so and explain what you did instead — do not silently substitute.
