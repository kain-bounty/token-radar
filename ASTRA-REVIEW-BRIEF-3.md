# Token Radar v3 — Review Brief (Round 3)

## Role
You are an expert reviewer for our make.fun Token Radar entry. Review the current v3 build and tell us how to improve it further, what bugs remain, and how the presentation can be better. Be specific, evidence-based, and verify every claim against the source files in the repo. Do not invent judge scores or game outcomes.

## Competition and scoring (verified from RULES.txt)
- Competition: token-radar-01, $1,325 total (1st $1,000). Deadline 2026-12-14 18:00 Beijing. Results ~Dec 15.
- Judge: a superbot reading ONLY dossier.json (3 screenshots + dashboard source text ≤ 65,536 UTF-8 bytes). Criteria in fixed order: (1) working radar (watchlist fully covered, ranked by stated implied value, screenshots and code must agree); (2) value model from the snapshot's own figures (TVL, 7-day growth, no-token age), traded vs pre-token separated; (3) farm plans with concrete steps, costs, times; (4) dashboard as a page (sortable/filterable, readable, per-protocol detail); (5) looks. The first differing criterion decides, unless a later one differs by much more.
- Dev phase: each entry plays 12 games vs house dashboards; only entries whose interval-high reaches the money line (10th-best interval low) play 8 more scrutiny games (20 total). Dev rating = BT fit, 90% interval. Dev tie-break = dossier bytes only (smaller is better).
- Final: shortlist = interval-high ≥ 40th-best interval low; then 3 Swiss rounds + boundary racing + playoff (top 12 round-robin + 3 extra games between top two). Final tie-break = playoff head-to-head → smaller dossier.json → earlier receipt.

## Current state: v3 (submitted 2026-11-30 13:34 Beijing)
- Submission ID 01a22af2-87dc-7427-b0b9-0b17a15f9525, commit c6605eb, claim code AF-2A6Q0-VXXY7-70HQ1-1XX53.
- Dev score: judge 954,756, rank 111 (prize rank 109), interval [940,990, 968,523], 20 games 20–0, scrutinised: true. Status finished, compliant, prize-eligible.
- Trajectory: v1 judge 948,037 rank 359 (20 games) → v2 judge 911,184 rank 4,661 (12 games, regressed) → v3 judge 954,756 rank 111 (20 games). v3 is our best; v1 and v2 are superseded and no longer on the board.
- Benchmarks (current board): shortlist line 945,810 (rank-40 interval low); money line 949,612 (rank-10 interval low); top-10 threshold 962,052 (rank 10, tied); 1st 966,767 (ranks 1–2 tied). Top 12 all played 20 games.
- Gap: v3 → top 10 is 962,052 − 954,756 = 7,296. v3 → 1st is 966,767 − 954,756 = 12,011.
- Tie cluster: ranks 105–111 all share judge 954,756 and interval [940,990, 968,523]. We are rank 111 (last in the tie), most likely because our dossier is the largest in the group (1,510,879 bytes). Slimming the dossier would move us up within the tie without changing the judge score.
- Submissions left: 7 of 10 (3 used). Max 5/day UTC.

## What v3 changed vs v2 (the fixes that produced the recovery)
- Farm ledger unified (lib/model.ts + dashboard/app.js mirrored): funding = 5 transactions (txCount 7+weeks); early-exit reuses the budgeted redemption tx; redeem step notes the 0.3% discount cost; "counted dollar-days" → share of the pool; coverage fields renamed to full-fit.
- exportJSON rewritten to export LIVE rows (controls + live horizon/steps/verdict/net/perHour/hours) — v2's JSON export was broken (stale defaults).
- Break-even thresholds now exact (≈2 decimals); loss split into cash vs forgone T-bill interest.
- Sensitivity table: added a State column (TVL −30% → "Pause entry") and a 6th row "Horizon fixed at 84 days".
- Screenshots redone: shot 1 proves full coverage (40/40 watchlist, worked fitted × odds = implied example, WF ×2.80 vs flat ×4.92); shot 2 = executable plan; shot 3 = only the flip case (Lofty). Board section moved BEFORE evidence. Coverline + controlline added to the header.
- Numbers (fund=5 ledger): defaults FARM 30 / MARGINAL 64 / SKIP 117; fixed-84d control 8 / 50 / 153. Lofty 14d/$5k: net +$48.79, +$26.61/h, FARM, slack $2.96.
- Verification: verify-ledger.mjs (211 rows, 0 mismatches); verify-live.mjs (4 combos 14/84d × $5k/$25k: page/CSV/JSON agree); makefun check 14 passed.

## Model (do not change the sample/definitions — already validated)
- Value model: 50/50 average of size-only and size+growth fits. LOO ×2.76, walk-forward ×2.80 (flat ×4.92). Odds model with age²; LOO Brier 0.191, WF 0.182.
- Sample: 128 traded → 95 dated → 92 after trim. Do not change the sample definition.
- kevin's WF ×2.26 is a sample/definition difference, NOT a model defect (adding his features made ours worse, ×3.23–×4.67). Do not chase his WF. His 36 FARM / 41 marginal / 115 skip, 24-month odds, is a parameter difference, not a model gap.

## Hard constraints
- Dossier text budget is nearly full: text 64,487 / 65,536 UTF-8 bytes — only 1,049 bytes of headroom. Any added source text must be paid for by trimming elsewhere. Do not propose adding text without saying what to cut.
- Dossier total 1,510,879 / 1,572,864 bytes. Screenshots each ≤512 KiB.
- The judge reads only dossier.json. Text addressed to the judge is allowed (an unused lever).
- Do not propose re-running the whole model or redefining the sample. Do not propose chasing kevin's WF.

## Repo layout (read these)
- ~/workspace/makefun/token-radar/ — repo root. main.ts (build), lib/model.ts (model + farm ledger), dashboard/app.js + dashboard/index.html (dashboard), shots.mjs (screenshots), verify-ledger.mjs, verify-live.mjs (verification scripts, NOT in dossier).
- out/dossier.json (the submitted dossier), out/dashboard/, screenshots/ (the 3 submitted screenshots).
- ASTRA-REVIEW-OUTPUT-2.md (round-2 review — what was found and fixed; do not repeat its findings as new).

## Your tasks
1. Ranked improvements: list concrete changes ordered by expected judge impact, each with what to change, where (file/section), why it moves the score, and the expected effect (judge points if you can estimate, else high/medium/low). Focus on closing the ~7.3k gap to top 10.
2. Remaining bugs: verify in the source (model, ledger, dashboard, JSON/CSV export, screenshots, dossier consistency). For each: file + line/section, what's wrong, the fix, and its severity.
3. UI/presentation: what's weak in the dashboard and the 3 screenshots; concrete fixes (layout, wording, numbers shown, ordering).
4. Dossier-size lever: our dossier is 1,510,879 bytes and we rank last in a 7-way tie at 954,756. Where can bytes be cut (screenshots, dashboard source text, dossier fields) without losing judge-visible content, and how far up the tie would that move us?
5. What NOT to change: things that are working and must not be touched.
6. A concrete v4 plan (only if worth doing): the ordered steps, what to verify after each, and whether it is worth spending one of the 7 remaining submissions.

## Output
Write the full review to ~/workspace/makefun/token-radar/ASTRA-REVIEW-OUTPUT-3.md and print a short summary (top 5 findings + the v4 recommendation). Be specific and cite file paths and line numbers. If you cannot verify a claim from the source, say so instead of asserting it.
