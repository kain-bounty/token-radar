# Token Radar — Comparison Review (Round 4)

## Role
You are an expert reviewer for our make.fun Token Radar entry. Compare our v3 against the leading entries and tell us, separately, where the gap comes from: (A) concrete model capability, and (B) interface presentation / UI layout. Be specific, evidence-based, and verify every claim against the files below. Do not invent judge scores or game outcomes.

## Correction to the premise
The top 3 by dev judge are **kiencx (966,767), beni-1997 (966,767), nyx77 (965,208)** — NOT kevin. kevin is **rank 99, judge 954,756, the same score as us**, in the same 16-way tie (ranks 96–111); his dossier is only 573,670 bytes, which is why he ranks 99 while we rank 111 at the same score. Compare the top 3 as the leaders, and use kevin as the closest comparator (same score, much smaller dossier).

## Our v3 (the baseline to compare against)
- Dev score: judge 954,756, rank 111 (prize rank 109), interval [940,990, 968,523], 20 games 20–0, scrutinised, compliant, prize-eligible. Dossier 1,510,879 bytes.
- Gaps: to rank 10 (962,052) = 7,296; to 1st (966,767) = 12,011.
- Value model: 50/50 average of size-only and size+growth fits, in log space. LOO ×2.76, walk-forward ×2.80 (flat baseline ×4.92). Sample 128 priced → 95 dated → 92 fitted; older 64 train / newer 28 evaluate. Odds model with age²; LOO Brier 0.191, walk-forward 0.182. Full-fit accuracy 74.27%, walk-forward accuracy 72.59%.
- Farm: defaults FARM 30 / MARGINAL 64 / SKIP 117 (211 rows); fixed-84d control 8 / 50 / 153. Lofty 14d/$5k: net +$48.79, +$26.61/h, FARM. Coverage: 40/40 watchlist, 21 above-floor, 150 early, 758 total in exactly one group. 211/211 implied values recompute exactly.
- Presentation (from Round 3): board first row at y=967 of a 1440px cover; coverage strip at y=313, formula at 440, filter tabs at 790. Detail shot leads with USDD heading, plan at 386, stress table at 835, evidence at 1263. Filtered shot's FARM heading at y=140 is genuine but the filter button and result list are outside the frame.
- Our files: repo ~/workspace/makefun/token-radar/ (lib/model.ts, dashboard/app.js, dashboard/index.html, shots.mjs), submitted dossier out/dossier.json, our 3 screenshots in screenshots/.

## Competitors (files on disk)
All under ~/workspace/makefun/competitors/. Each has a <handle>-submission.json (submission record) and <handle>-<n>.webp screenshots (n=0 cover, 1, 2; nyx77 also has -3).

| Handle | Rank | Judge | Interval | Dossier bytes | Title |
|---|---|---|---|---|---|
| kiencx | 1 | 966,767 | [955,228, 978,305] | 780,687 | Launch Radar v4: every value term fitted and tested held-out twice, token odds from the peers' record, integrity strip, costed farm verdicts |
| beni-1997 | 2 | 966,767 | [955,228, 978,305] | 1,350,131 | Token Radar v4: value and odds terms kept only if they pass two held-out tests, integrity strip, net-per-hour farm verdicts on 198 rows, every one of 758 protocols accounted for |
| nyx77 | 3 | 965,208 | [953,367, 977,049] | 692,719 | Launch Radar |
| kevin | 99 | 954,756 | [940,990, 968,523] | 573,670 | Firstlight: pre-token radar with blind-tested value model, shuffled controls, bootstrap rank ranges and 10-step costed farm plans with T-bill benchmarks |

All four are `source_withheld: true`. Note beni-1997's title says "198 rows" (vs our 211) and "758 protocols accounted for" (same total as ours).

## Hard limitation — read this first
The competitors' **dossier text and dashboard source are NOT available**. Their submission records show `downloads: []`, `access.snapshot/tree/blame/transcripts/action_log: false`, `closed: "before_deadline"`, `opens_at: 2026-12-14T10:00:00Z`. The only judge-visible material we have is:
1. The 3 (nyx77: 4) webp screenshots per entry — the same images the judge sees.
2. Their titles (above) and submission metadata (scores, bytes, intervals).

So you must **extract the visible text and numbers from the screenshots by OCR**. The model you run on cannot see images directly. Install `tesseract-ocr` if it is missing (apt-get or pip), convert webp to a readable form with PIL (already installed), and OCR each image. Dashboard screenshots are dense; enlarge/crop regions where needed. **Mark any number you could not read clearly as OCR-uncertain** — do not assert a number you cannot verify. If OCR fails on an image, say so and use the title + metadata instead. Do not guess a competitor's model numbers from their title alone.

## Your tasks
### A. Model capability (the hard layer)
For each competitor, extract from the screenshots (via OCR) and compare against ours:
- Value model: validation multiples (LOO / walk-forward / held-out), sample sizes, train/test or cohort split, what the baseline is, and whether terms were kept only if they passed a held-out test.
- Odds model: Brier / accuracy / horizon (months), and whether it is labelled honestly (LOO vs full-fit).
- Farm: FARM / MARGINAL / SKIP counts, ticket size, horizon, net dollars and per-hour figures for the featured protocol, and whether the plan shows concrete steps, costs and times.
- Coverage / accounting: watchlist count, total protocols, and whether the board accounts for all of them.
- Anything else in the model evidence that is visibly stronger or weaker than ours.
For each difference, say whether it would move the judge on criterion (2) value model or (3) farm plans, and how (high/medium/low).

### B. Presentation / UI layout (the visible layer)
For each competitor, describe from the screenshots:
- What is at the top of the cover (board), in what order, and when the first ranked row appears.
- How the detail and filtered views are composed (what decision they lead with, what evidence is visible, what is cut off).
- How they present model evidence and farm economics (headline numbers, tables, labels).
Compare each against ours (our first row at y=967, our evidence ordering). For each difference, say whether it would move the judge on criterion (1) working radar, (4) dashboard as a page, or (5) looks, and how.

### C. The gap, decomposed
For each of kiencx, beni-1997 and nyx77: what specifically explains the score gap to us (7,296–12,011 points)? Split it, as far as the evidence allows, into (A) model capability vs (B) presentation/layout. Be honest about what cannot be determined from screenshots alone (e.g., if a model number is not visible, say it is unknown, not that it is worse).

### D. kevin, the tie-cluster comparator
He has our exact score (954,756) but ranks 99 vs our 111 because his dossier is 573,670 bytes vs our 1,510,879. Beyond size, what does his dossier do differently in model evidence and presentation? What can we learn from the closest comparator?

### E. What this means for v4
- Ranked changes for v4 (concrete, with file/section), informed by this comparison. Say which Round-3 v4 items should be reprioritised, added, or dropped in light of what the leaders actually do.
- What NOT to change.
- Whether the comparison changes the verdict "build v4 and spend one submission".

## Output
Write the full comparison to ~/workspace/makefun/token-radar/ASTRA-REVIEW-OUTPUT-4.md and print a short summary (top 5 findings + the gap decomposition + the v4 implication). Cite file paths and, for OCR-extracted numbers, note the source image and your confidence. If you cannot verify a claim from the screenshots, say so instead of asserting it.
