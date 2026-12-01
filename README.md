[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/kain-bounty/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/kain-bounty/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Launch Radar

A radar that finds protocols whose token does not exist yet, ranks them by an
implied value, and shows a reader how to farm each one. Built for the
[make.fun token-radar-01 bounty](https://make.fun/bounty/token-radar-01).

## The model

Implied value = launch value × launch odds.

- **Launch value**: an ensemble, the average of two fits in log space — a
  size-only curve, log(mcap) = 16.538 + 0.558·ln(TVL/$100M), and a size +
  7-day growth fit. Leave-one-out miss ×2.76, walk-forward miss ×2.80
  (flat baseline ×4.96 / ×4.92).
- **Launch odds**: logistic regression on 447 dated peers in categories that
  can launch a token, with age, age², the category's token share, size and
  growth. Leave-one-out Brier 0.191, walk-forward 0.182.
- **Ranges** use signed leave-one-out log residuals. Calibrating on the older
  64 covers 13/28 newer caps (46.4%) at P25–P75 and 22/28 (78.6%) at
  P10–P90. The board uses all 92 for its published ranges.

The board ranks 211 pre-token protocols (40/40 watchlist), total implied
$961.1M. Farm verdicts: 30 FARM / 64 MARGINAL / 117 SKIP, each with an
eight-action plan, a budget line and a net/hour figure. The page refits both models
in the browser, recomputes every row live, and exports the live board as CSV
or JSON; a fixed 84-day horizon control is shown next to the per-protocol one.

## Run it

```sh
rm -rf out && mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22, standard library only. The program runs twice in a fresh
no-network container and both runs write identical bytes.

## Layout

- `main.ts` — entrypoint: reads the snapshot, writes `board.json`,
  the dashboard data and `dossier.json`.
- `lib/model.ts` — the value model, the odds model, the rankable rule and
  the farm verdict.
- `dashboard/` — the page (`index.html`, `app.css`, `app.js`). The app
  refits both models in the browser and recomputes every row.
- `screenshots/` — the board, a detail view and a filtered view.
- `vendor/makefun-board.ts` — the dossier builder from the kit.
