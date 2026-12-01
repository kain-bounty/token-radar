# Phase 2 · Comparison on the 14 November 2026 snapshot

**Retain v10.** The current blend’s median cap error is ×2.721 across the five frozen outer folds, ×2.853 leaving one peer out, ×2.985 on newer listings, ×3.009 holding out categories and ×2.910 holding out name families. Its nominal 80% band covers 77/95, 77/95, 21/29, 75/95 and 70/95 respectively. Transfer to the 33 undated priced peers is harder at ×5.866 and 22/33. Size alone wins ordinary five-fold validation at ×2.608 but loses on newer listings at ×3.372. The comparisons support keeping the deployed rule without claiming that growth improves accuracy consistently.

The retained board has **211 rows, 30 FARM, 64 MARGINAL, 117 SKIP and $961,067,797 in implied value**. The experimental status encoding materially changes rankings even with the original five features. Its stability frequencies describe a refit under the frozen protocol. The published dollar values and verdicts still come from v10.

## Frozen protocol

- Value estimates circulating cap on the snapshot date conditional on being priced. The primary population comprises all 95 dated priced peers. Status estimates the snapshot-day token-record indicator for the 447 dated protocols outside v10's excluded categories. Neither target supplies a future launch date or realized wallet outcome. The 33 undated priced and 71 undated status rows form separate transfer tests with dated-only training.
- Sort by listing date, retaining snapshot order for ties. Assign dated price rows by index modulo five. Shared status rows inherit that fold and the remaining dated status rows cycle over the five folds in date order. The newer split is the oldest 66 → newest 29 for price and 312 → 135 for status. Category holdout removes one whole category at a time. Family holdout assigns each slug's first hyphen-delimited token to `FNV-1a(token) mod 5`, keeping the entire token group together. This groups versions with a shared prefix. Generic prefixes can merge unrelated projects and unrelated names can hide a common issuer. There is no parent-protocol field. Each candidate uses identical test slugs within each comparison. Overlapping splits provide complementary internal checks on a previously explored snapshot.
- Price training trims at 2.5 RMS deviations about the training median log(cap/TVL). Every validation peer is scored regardless of cap. The blend averages the size OLS and size-plus-growth OLS in log space. Growth uses v10's fixed missing value of zero and clip of [−0.6, 1.2]. The ridge challenger averages a ridge-16 size/growth prediction with the mean of size OLS and size/growth/Base OLS. The category candidate adds mean training log residuals shrunk by `n/(n+16)` to the blend, with zero adjustment in unseen categories. The untrimmed candidate admits extremes on the training side only.
- Status training uses v10 logistic fitting and feature definitions. For each training row, subtract **all copies of its slug** from its category counts and from the global prior before encoding. Use the training prevalence for unseen categories, with prior weight 10 unless testing 32. At board scoring time also remove a candidate's own copies from its encoding. Dated candidates' labels still participate in estimating the logistic coefficients, as they do in v10. Held-out validation labels never participate. Missing age defaults to zero. The age-average alternative integrates predictions over the training ages. The masked-newer test hides every test date from the predictor.
- Candidate feature sets are fixed. The separate nested policy fits blend vs ridge or five vs seven using inner date-index-modulo-five folds and admits the challenger only if both median **and** mean inner row loss fall. Outer newer rows never select terms. For each price model and outer training set, pool signed log residuals from five fresh inner folds and take the 25/75 and 10/90 percentiles. Fit the center on the outer training set. For the nested policy rerun selection inside each calibration fit. Every trim, fitted coefficient, donor pool, residual offset, age distribution and interval comes exclusively from its training side. The Phase 1 historical interval replay used inner LOO, so its endpoints need separate labels.
- Twenty fixed negative controls replace growth in the blend with a growth value drawn from the trimmed training pool, indexed by `FNV-1a(control ID / slug) mod pool size`. Refits rebuild that pool. These are repeated noise benchmarks, not independent statistical tests. The decision rule requires a stable advantage over baselines across the dated and transfer/group checks. The retained board is the starting decision when gains reverse.

## Paired price errors and conditional-cap coverage

Each row reports the median of `exp(abs(log(actual/predicted)))`. Δ is the **mean within-slug difference in absolute log error** against the indicated baseline. Negative favors the candidate. Wins count strict row improvements, so identical predictions yield zero wins. Coverage counts actual caps inside the training-calibrated bands. Secondary split rows serve separate questions and should not be pooled across splits.

| Holdout | Price model | Median × | Δ vs blend / size | Wins vs blend / size | 50% hits | 80% hits |
| --- | --- | --- | --- | --- | --- | --- |
| five | blend | 2.721 | +0.0000 / +0.0128 | 0/95 · 43/95 | 51/95 | 77/95 |
| five | size | 2.608 | -0.0128 / +0.0000 | 52/95 · 0/95 | 53/95 | 78/95 |
| five | ridge | 2.788 | -0.0044 / +0.0084 | 50/95 · 40/95 | 51/95 | 76/95 |
| five | untrimmed | 3.114 | +0.0153 / +0.0282 | 42/95 · 45/95 | 46/95 | 74/95 |
| five | category | 2.835 | +0.0055 / +0.0184 | 41/95 · 41/95 | 50/95 | 76/95 |
| five | nested | 2.721 | -0.0018 / +0.0110 | 12/95 · 42/95 | 52/95 | 77/95 |
| category | blend | 3.009 | +0.0000 / +0.0113 | 0/95 · 49/95 | 44/95 | 75/95 |
| category | size | 3.050 | -0.0113 / +0.0000 | 46/95 · 0/95 | 45/95 | 75/95 |
| category | ridge | 2.960 | -0.0020 / +0.0093 | 41/95 · 48/95 | 44/95 | 75/95 |
| category | untrimmed | 3.248 | +0.0128 / +0.0241 | 44/95 · 45/95 | 44/95 | 73/95 |
| category | category | 3.009 | +0.0000 / +0.0113 | 0/95 · 49/95 | 44/95 | 73/95 |
| category | nested | 3.072 | +0.0007 / +0.0121 | 16/95 · 47/95 | 45/95 | 75/95 |
| family | blend | 2.910 | +0.0000 / +0.0142 | 0/95 · 44/95 | 43/95 | 70/95 |
| family | size | 2.985 | -0.0142 / +0.0000 | 51/95 · 0/95 | 43/95 | 70/95 |
| family | ridge | 3.053 | -0.0073 / +0.0070 | 49/95 · 43/95 | 45/95 | 70/95 |
| family | untrimmed | 3.212 | +0.0123 / +0.0265 | 41/95 · 45/95 | 44/95 | 73/95 |
| family | category | 2.929 | -0.0220 / -0.0078 | 40/95 · 43/95 | 46/95 | 69/95 |
| family | nested | 2.943 | -0.0008 / +0.0134 | 24/95 · 39/95 | 44/95 | 70/95 |
| newer | blend | 2.985 | +0.0000 / +0.0086 | 0/29 · 14/29 | 12/29 | 21/29 |
| newer | size | 3.372 | -0.0086 / +0.0000 | 15/29 · 0/29 | 11/29 | 21/29 |
| newer | ridge | 3.385 | -0.0116 / -0.0030 | 15/29 · 16/29 | 11/29 | 21/29 |
| newer | untrimmed | 3.283 | -0.0263 / -0.0177 | 16/29 · 14/29 | 11/29 | 21/29 |
| newer | category | 2.943 | -0.0122 / -0.0036 | 13/29 · 15/29 | 13/29 | 21/29 |
| newer | nested | 2.985 | +0.0000 / +0.0086 | 0/29 · 14/29 | 12/29 | 21/29 |
| undated | blend | 5.866 | +0.0000 / +0.0018 | 0/33 · 15/33 | 9/33 | 22/33 |
| undated | size | 5.819 | -0.0018 / +0.0000 | 18/33 · 0/33 | 9/33 | 22/33 |
| undated | ridge | 5.832 | -0.0010 / +0.0008 | 21/33 · 12/33 | 9/33 | 22/33 |
| undated | untrimmed | 4.666 | +0.0006 / +0.0024 | 17/33 · 16/33 | 9/33 | 23/33 |
| undated | category | 6.389 | +0.0121 / +0.0139 | 12/33 · 18/33 | 7/33 | 21/33 |
| undated | nested | 5.866 | +0.0000 / +0.0018 | 0/33 · 15/33 | 9/33 | 22/33 |
| loo | blend | 2.853 | +0.0000 / +0.0072 | 0/95 · 53/95 | 43/95 | 77/95 |
| loo | size | 2.881 | -0.0072 / +0.0000 | 42/95 · 0/95 | 43/95 | 77/95 |
| loo | ridge | 2.870 | -0.0015 / +0.0057 | 43/95 · 49/95 | 44/95 | 77/95 |
| loo | untrimmed | 3.163 | +0.0053 / +0.0124 | 42/95 · 47/95 | 46/95 | 74/95 |
| loo | category | 2.954 | -0.0173 / -0.0101 | 41/95 · 48/95 | 47/95 | 76/95 |
| loo | nested | 2.853 | +0.0020 / +0.0092 | 13/95 · 52/95 | 43/95 | 77/95 |

**Growth.** The fitted blend coefficient is 0.857. The historical 92-peer bootstrap SE is 1.038. In the joint bootstrap below its SE is 1.228, its central 90% range is −1.820 to 2.272 and it is positive in 348/500 draws. Although the blend beats all twenty controls on newer-group median error, its mean absolute log error there is 0.0086 worse than size alone and it wins only 14/29 pairs. There is some newer-cohort median signal, with little support for a stable effect size or sign.

| Holdout | Median × range | Wins vs blend / size | 50% hits | 80% hits | Controls ahead |
| --- | --- | --- | --- | --- | --- |
| five | 2.499–2.885 | 981/1900 · 917/1900 | 1043/1900 | 1548/1900 | 13/20 |
| category | 2.926–3.421 | 921/1900 · 892/1900 | 886/1900 | 1484/1900 | 2/20 |
| family | 2.765–3.210 | 978/1900 · 906/1900 | 881/1900 | 1416/1900 | 5/20 |
| newer | 3.109–3.700 | 298/580 · 288/580 | 238/580 | 421/580 | 0/20 |
| undated | 4.710–6.116 | 321/660 · 330/660 | 175/660 | 437/660 | 18/20 |
| loo | 2.737–2.972 | 916/1900 · 944/1900 | 877/1900 | 1513/1900 | 7/20 |

Control figures pool strict row wins and band hits over 20 runs of the same validation slugs. Median × range gives the smallest and largest run medians. The final column counts control runs whose median error beats the real blend. Individual control scores are available in the reproducible summary and every held-out loss is in the validation file.

**Extreme peers.** Nexo, Rain and Obol were the three exclusions from v10’s dated training set. Below are their individual five-fold validation errors when the training fit trims or admits extremes. All three contribute to the primary scores.

| Peer | Blend × | Untrimmed × |
| --- | --- | --- |
| nexo | 178.41 | 179.38 |
| rain | 847.55 | 830.31 |
| obol | 71.66 | 66.05 |

**Ridge reversal.** The historical screened 92 favored ridge by ×2.686 vs ×2.764 LOO and ×2.731 vs ×2.796 newer. With all 95 scored, ridge loses both at ×2.870 vs ×2.853 and ×3.385 vs ×2.985. It also loses family holdout at ×3.053 vs ×2.910. Its small category median improvement and 15/29 newer row wins do not resolve the reversal. Untrimmed training improves the median on undated peers, but raises it on all three dated five-fold, category and family checks.

## Paired status errors

Brier is mean squared probability error. Δ and wins pair each prediction with the five-term fit on the same validation slug. For the masked-age comparison on newer rows, the reference five-term fit has the observed age. Both masked policies have the same information as one another.

| Holdout | Status model | Brier | Δ vs five | Wins vs five |
| --- | --- | --- | --- | --- |
| five | five | 0.18980 | +0.00000 | 0/447 |
| five | seven | 0.18718 | -0.00263 | 259/447 |
| five | shrink32 | 0.18864 | -0.00116 | 262/447 |
| five | nested | 0.18718 | -0.00263 | 259/447 |
| category | five | 0.20573 | +0.00000 | 0/447 |
| category | seven | 0.20613 | +0.00039 | 267/447 |
| category | shrink32 | 0.20555 | -0.00019 | 204/447 |
| category | nested | 0.20657 | +0.00084 | 228/447 |
| family | five | 0.19149 | +0.00000 | 0/447 |
| family | seven | 0.18918 | -0.00232 | 248/447 |
| family | shrink32 | 0.19117 | -0.00032 | 265/447 |
| family | nested | 0.19044 | -0.00106 | 146/447 |
| newer | five | 0.19287 | +0.00000 | 0/135 |
| newer | seven | 0.18840 | -0.00447 | 69/135 |
| newer | shrink32 | 0.19433 | +0.00147 | 84/135 |
| newer | nested | 0.18840 | -0.00447 | 69/135 |
| newer | zeroAge | 0.19826 | +0.00539 | 71/135 |
| newer | averageAge | 0.23848 | +0.04561 | 46/135 |
| undated | five | 0.25027 | +0.00000 | 0/71 |
| undated | seven | 0.25667 | +0.00640 | 40/71 |
| undated | shrink32 | 0.24699 | -0.00328 | 49/71 |
| undated | nested | 0.25667 | +0.00640 | 40/71 |
| undated | zeroAge | 0.25027 | +0.00000 | 0/71 |
| undated | averageAge | 0.18683 | -0.06344 | 64/71 |

Seven terms improve ordinary five-fold Brier from 0.18980 to 0.18718 but worsen category holdout from 0.20573 to 0.20613 and undated transfer from 0.25027 to 0.25667. The category loss increases despite wins on 267/447 individual rows. Stronger shrinkage loses on newer listings. Averaging ages improves real undated Brier from 0.25027 to 0.18683 but worsens masked-newer Brier from 0.19826 to 0.23848. Date missingness changes the population on which a policy succeeds.

## Rank and FARM stability

Draw 474 protocol slugs with replacement from the union of both dated populations, 500 times with Mulberry32 seed 20261115. Filter the same draw into each fit. Each of the 68 shared slugs has exactly the same multiplicity in both. Retrim, refit both models and rescore all 211 candidates on every draw. Clamp status weights to [0.01, 0.99], multiply the unrounded cap by the weight, round to dollars, and break ties by slug. Recompute the weight-dependent horizon and default full-qualification FARM ledger. Counts are conditional on the snapshot, model form and wallet assumptions. Cap quantiles measure variation in the fitted center and exclude individual cap residuals.

[All 211 rows, with conditional cap, bootstrap cap quantiles, rank range and both event counts](ASTRA-PHASE2-STABILITY.csv)

| Protocol | Conditional cap P05–P95 | Rank min–max | Top ten | FARM |
|---|---:|---:|---:|---:|
| USDD | $27,225,305–$92,417,434 | 1–36 | 499/500 | 0/500 |
| Veda | $32,365,457–$111,601,436 | 1–24 | 498/500 | 0/500 |
| Lofty | $10,377,349–$22,415,210 | 2–27 | 18/500 | 256/500 |

Each perturbation below uses the **same bootstrap sample** as its reference blend + five terms. Lost top-ten slots and changed FARM memberships are summed across draws. For the control row the 20 donor seeds rotate in order, 25 draws each.

| Alternative | Leader changes | Top-ten slots lost | FARM memberships changed |
| --- | --- | --- | --- |
| size | 82/500 | 549/5000 | 2063/105500 |
| ridge | 72/500 | 417/5000 | 1344/105500 |
| untrimmed | 194/500 | 904/5000 | 4065/105500 |
| category | 201/500 | 756/5000 | 3505/105500 |
| rotating control | 169/500 | 768/5000 | 3191/105500 |
| seven | 103/500 | 440/5000 | 2851/105500 |
| shrink32 | 37/500 | 121/5000 | 977/105500 |
| missing age average | 0/500 | 152/5000 | 401/105500 |

**Historical regression checks.** Holding v10 status weights and the screened 92 fixed, USDD leads 92/92 single-price-peer deletions and the maximum move is 36. The rebuilt historical seven-term replay puts Veda first and USDD third, retains 8/10 top-ten names and flips FARM for Loopscale Lending, Templar Lending, Manta CeDeFi and Zoo Finance. The experiment asserts the expected rank and flip-count results. These checks isolate the exact assumptions of the audit.

**Same diagnostics under the frozen fits.** On deleting each of the 95 price peers, retrimming and holding the corrected five-term weights fixed, Veda leads 94/95 and Steakhouse Financial leads 1/95. The largest move from the full frozen ranking is 25 places. The full corrected five already puts Veda first ($41,815,882), Steakhouse Financial second and USDD third. Adding chains and Base puts Steakhouse Financial first ($44,967,749), Veda second ($44,387,796) and USDD third ($34,372,355). Apex Omni, Mystic Finance Lending and Nucleus flip FARM. Thus the historical flip to Veda reproduces under its original encoding but does not carry over to the corrected comparison.

## Dashboard claims to recheck under a later swap

- **Integrity and sample.** Update the `128 → 95 → 92` price sample, 33 no-date / 3 extreme exclusions and per-slug training labels if the fit population changes. Recompute 211/211 exact-dollar browser refits, $961,067,797 sum, checksum `f7eea8f8`, value/status coefficients, category shares, age sensitivity and training residuals. The accounting control is separately grounded in eligibility: 758 = 211 + 416 + 131, 40/40 official and 40/21/150 ranked cohorts.
- **Validation ladder.** Current dashboard ladder entries below are LOO/newer median × for price and ten-fold/newer Brier for status. Recheck every kept/rejected tag, control, ensemble label and the formulas that the browser actually refits.

| Target | Term | CV | Newer | Kept |
| --- | --- | --- | --- | --- |
| value | flat median multiple | 4.9589 | 4.9246 | false |
| value | size curve, ln TVL | 2.7717 | 2.9003 | true |
| value | category effect · ridge 16 | 2.7410 | 3.0016 | false |
| value | 7-day TVL growth | 2.8926 | 2.7469 | false |
| value | age, ln(1 + years listed) | 3.0054 | 4.7854 | false |
| value | chain count, ln | 2.8372 | 3.3210 | false |
| value | control: growth of another row | 2.8703 | 2.9035 | false |
| value | ensemble: average of the two fits | 2.7643 | 2.7956 | true |
| odds | base rate of peers | 0.2496 | 0.3054 | false |
| odds | age, ln(1 + years listed) | 0.2121 | 0.2608 | true |
| odds | age squared, ln(1 + years listed)^2 | 0.2075 | 0.2389 | true |
| odds | category token share, shrunk | 0.1999 | 0.2026 | true |
| odds | size, ln TVL | 0.1946 | 0.1899 | true |
| odds | 7-day TVL growth | 0.1914 | 0.1822 | true |
| odds | chain count, ln | 0.1924 | 0.1818 | false |
| odds | control: growth of another row | 0.1955 | 0.1899 | false |

- **Comparisons and intervals.** Recompute the screened and all-dated ridge/blend rows above, 64→28 and 66→29 splits, fixed/nested and selections (92 peers ×2.645/×2.571, 2/5 ridge choices; 95 peers ×2.721/×2.721, 1/5). Recompute 92-peer full-fit band hits 48/92 and 74/92, newer 13/28 and 22/28, the 95-peer wider-band 21/29, newer upper-quartile misses ×9.17 and ×10.24. Rebuild ranked range multipliers 0.3753/3.0542 and 0.0942/7.5891.
- **Status evidence.** Recompute LOO and newer baselines, shrinkage and fitted coefficients, five/seven ordinary, newer, category, primary-chain and nested Brier, entrants/exits and FARM flips. Refresh each missing-input row and held-out zero/averaged age pair. Current historical evidence values follow in display order.

| Historical comparison | Brier |
| --- | --- |
| ten | 0.19139 / 0.19019 |
| recent | 0.18225 / 0.17655 |
| category | 0.20019 / 0.20148 |
| primaryChain | 0.19466 / 0.19347 |
| Outer five nested / fixed | 0.19111 / 0.19276 |
| LOO model / baseline | 0.19133 / 0.24958 |
| Newer model / baseline | 0.18225 / 0.30544 |
| Masked ten-fold, zero / averaged | 0.22423 / 0.21508 |
| Masked newer, zero / averaged | 0.18376 / 0.22810 |
| Masked undated, zero / averaged | 0.24816 / 0.18679 |

- **Board and wallet.** Refresh every row’s conditional cap, weight, implied value, interval, horizon, ordering, family aggregate (Aera $9,490,367), detail arithmetic, transaction/week counts, allocated capital, budget, net, hourly rate, verdict, headroom, break-even qualification, quote response, filters, CSV/JSON and all screenshot examples. Default full 30/64/117 becomes 0/44/167 with linear accrual; 28/30 FARM drop to marginal and 2/30 to skip. Fixed 84 days gives 8/50/153. Default positive-net count is 94/211, best linear hourly rate is Granite’s $13.06.
- **USDD and Veda.** USDD #1, conditional $59,314,831 × 0.641096 gives $38,026,492, with $14,272,100–$116,142,029 implied band. At 30 days, 11 transactions, 130 minutes, $18.01 gross, $11.10 fees and $16.44 capital charge, it nets −$9.53 or −$4.40/h, SKIP. Veda #2 at $36,141,972 anchors the ranking comparison.
- **Lofty.** #20 at $16,468,653 × 0.871572 gives $14,353,614, band $5,387,197–$43,839,380. At 14 days and 110 minutes, $70.96 gross less $14.50 fees and $7.67 capital gives $48.79 net, $26.61/h and $2.96 FARM headroom. A $5 quote drops it to $23.89/h; linear accrual gives $11.83 gross and −$5.64/h. Recheck the FARM-only filter, export and quote-isolation fixture at those settings.

## Reproduction and Phase 3

Base `aa960b72826ca9612eded157a040f4cac6f232fa`, Node 24.22.1. Clean rebuild from the specified snapshot produced a 65,304-byte dossier body. Ledger verification exited 0 for 211/211 plans. Live verification exited 0 for five scenarios × 211 rows, exports, negative integrity fixtures, quotes and missing dates. SHA-256 values:

| Artifact | SHA-256 |
|---|---|
| Input snapshot | `42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393` |
| `out/board.json` | `2cb482555947f239a29128bc0e75358879c122183867af17e72d88dbb59c916e` |
| `out/data.js` | `0e798c634d9b2bee88c28203882c561db6a12e68648c3cdd134c7227e8e75ef1` |

```sh
snapshot=~/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json
rm -rf out && mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input "$snapshot"
node verify-ledger.mjs && node verify-live.mjs
node phase2.mjs "$snapshot" /tmp/phase2-radar
```

The experiment emits `summary.json`, `stability.csv` and `validation.csv`. The [compressed validation ledger](ASTRA-PHASE2-VALIDATION.csv.gz) records each test slug, model, split and paired loss, plus both cap-band indicators. Join on task, split and slug. The status rows have empty band columns.

**Phase 3 should first unify the execution plan used by `board.json`, the live detail view and exports.** Add a check of step text as well as costs and minutes. Check the 47 generic actions and 26 DEX entries first, including market, asset, receipt and exit conditions. Use Lofty's thin cost headroom to verify that revised steps, fees, minutes and eligibility assumptions propagate to the same verdict in all three outputs.
