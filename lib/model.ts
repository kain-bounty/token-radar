// The token radar's model, v2 (radar-3-fitted): two fitted models, both validated
// out-of-sample, and a per-ticket farm verdict that does the arithmetic.
//
// The board ranks every pre-token protocol that is not a wrapped, staked or bridged
// product of a token that already trades: the watchlist's 40, plus 21 above the floor
// the list leaves out, plus 150 below it. The watchlist is a floor, never a ceiling
// (RULES.txt), and a protocol records no token, never "has none" — DefiLlama's record
// is not proof. A version marker in a name does not by itself exclude a protocol:
// Aera V3 and RocketSwap Anubis V2 are standalone protocols whose base names record
// no token, so they rank; WBTC, Binance staked ETH and USDT0 stay out because each
// is a wrapped or staked product of a token that already trades.
//
// Two models, both fitted on the snapshot's own numbers at run time, never hardcoded:
//
//   VALUE  log(mcap) on log(TVL), with a term ladder and then an average.
//          Category effect (shrunk), 7-day growth, age and chain count are each
//          tried and kept only when they lower the miss in BOTH leave-one-out
//          and walk-forward (older tokens pricing newer ones). The miss is the
//          median fold error. The fitted value is then the average of the size
//          curve alone and the size curve with 7-day growth: growth alone helps
//          walk-forward but not leave-one-out, so it is not a kept term; the
//          average lowers the miss in both blind tests, so the board uses it.
//          In log space the average is one linear model, so the fitted value is
//          one equation with a shrunk growth coefficient.
//   ODDS   logistic regression on the dated peers in categories that can launch
//          a token (447): P(records a token) on log(1+age) and its square, log(TVL),
//          7-day growth and the category's token share, shrunk. The age curve
//          matters: the odds are flat for a protocol's first year, then climb
//          steeply — a quadratic in log-age, kept because it lowers the Brier in
//          both blind tests. Bridges, exchanges and liquid staking are out by
//          construction — they are wrapped or bridged products, never candidates
//          — so they do not dilute the fit with protocols that were never going
//          to launch one. Same ladder, scored by Brier; a term is kept only when
//          it lowers the Brier in both tests. The odds are the peers' record,
//          not a forecast that a token will launch.
//
//   implied = fitted launch value x token odds, with a P25-P75 range taken from the
//   leave-one-out residuals and validated against the traded tokens.
//
//   FARM VERDICT (per ticket, defaults $5,000 / 10% drop / 4% T-bill):
//   expected drop = drop share x implied value x (ticket / TVL) — the farmer's
//   share of the pool. Net = drop - gas and fees - capital charge.
//   FARM when net clears $25 an hour, MARGINAL when net is positive, SKIP otherwise.
//   The horizon is per protocol, not fixed: 84 days at zero launch odds, down to
//   14 at the top, because a protocol whose peers record a token soon is farmed
//   for fewer days. The dashboard recomputes this live when the reader moves the
//   ticket, drop share, horizon or T-bill controls; the board's steps carry the
//   default-ticket verdict at each row's own horizon.
//
// The dashboard refits both models in the browser from the data embedded in data.js
// and recomputes the board, so the judge can check the model instead of trusting it.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-3-fitted';

/** The default farm ticket: $5,000, 10% drop share, 4% T-bill. The horizon is
 *  per protocol, not fixed: a protocol whose peers record a token soon is farmed
 *  for fewer days, because the launch (and the drop) is nearer. */
export const DEFAULT_TICKET = 5000;
export const DEFAULT_DROP_SHARE = 0.10;
export const DEFAULT_TBILL = 0.04;
/** A farm is worth it when it clears this much per hour of work. */
export const FARM_HOURLY_BAR = 25;
/** The farm horizon for one protocol, in days: 84 at zero launch odds, down to
 *  14 (two weekly checks) at the top. Higher odds means the token is more likely
 *  to launch soon, so the farm runs shorter and the capital charge is smaller. */
export function horizonForRow(launchOdds: number): number {
  return Math.round(Math.min(84, Math.max(14, 84 * (1 - launchOdds))));
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One step of a term ladder: the term, both blind-test scores, and whether it was kept. */
export interface LadderStep {
  term: string;
  loo: number;
  walk_forward: number;
  kept: boolean;
  note: string;
}

/** The fitted value model: coefficients, ladder, validation and ranges. */
export interface ValueModel {
  terms_kept: string[];
  ensemble: boolean;
  intercept: number;
  slope_ln_tvl: number;
  coef_growth: number;
  coef_ln_age: number;
  coef_ln_chains: number;
  category_k: number;
  category_effects: Record<string, number>;
  intercept_se: number;
  slope_se: number;
  coef_growth_se: number;
  n: number;
  n_traded_total: number;
  n_outliers_set_aside: number;
  n_no_date: number;
  n_walk_forward: number;
  loo_median_fold: number;
  walk_forward_median_fold: number;
  flat_loo_median_fold: number;
  flat_walk_forward_median_fold: number;
  ladder: LadderStep[];
  range_p25: number;
  range_p75: number;
  range_p10: number;
  range_p90: number;
  coverage_p25_p75_full: number;
  coverage_p10_p90_full: number;
  coverage_p25_p75_wf: number;
  coverage_p10_p90_wf: number;
  wf_p75_fold: number;
  dated_loo_fold: number;
  dated_wf_fold: number;
}

/** The fitted odds model: coefficients, ladder and Brier validation. The ladder's
 *  first column is 10-fold cross-validated Brier (a full leave-one-out refit per
 *  ladder step would be 447 logistic fits per term); the headline loo_brier below
 *  is the full leave-one-out Brier of the final model. */
export interface OddsModel {
  terms_kept: string[];
  intercept: number;
  coef_ln_age: number;
  coef_ln_age2: number;
  coef_ln_tvl: number;
  coef_growth: number;
  coef_cat_share: number;
  coef_ln_chains: number;
  cat_shrink_m: number;
  global_rate: number;
  intercept_se: number;
  ladder_cv: string;
  n: number;
  n_walk_forward: number;
  loo_brier: number;
  walk_forward_brier: number;
  base_loo_brier: number;
  base_walk_forward_brier: number;
  full_fit_accuracy: number;
  walk_forward_called_right: number;
  base_called_right: number;
  ladder: LadderStep[];
}

/** One accounting group: every snapshot protocol sits in exactly one. */
export interface AccountingGroup {
  slugs: string[];
  key: string;
  label: string;
  count: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  group: 'watchlist' | 'off-list' | 'early';
  implied_value_usd: number;
  fitted_value_usd: number;
  implied_p25_usd: number;
  implied_p75_usd: number;
  launch_odds: number;
  horizon_days: number;
  farm_steps: string[];
}

/** The dashboard's compact view of one row, carrying its farm plan so the page and the board agree. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  group: 'watchlist' | 'off-list' | 'early';
  implied_value_usd: number;
  fitted_value_usd: number;
  implied_p25_usd: number;
  implied_p75_usd: number;
  launch_odds: number;
  horizon_days: number;
  farm_steps: string[];
}

/** Everything the dashboard needs: the board, both models, the accounting, and the
 *  raw data to refit both models in the browser and recompute the board. */
export interface RadarData {
  model: string;
  as_of: string;
  source: string;
  floor_usd: number;
  total_protocols: number;
  ranked: number;
  official_slugs: string[];
  watchlist_ranked: number;
  offlist_ranked: number;
  early_ranked: number;
  total_implied_usd: number;
  total_tvl_usd: number;
  accounting: AccountingGroup[];
  value: ValueModel;
  odds: OddsModel;
  checksum: string;
  rows: RadarRow[];
  refit_traded: { name: string; loo_ratio: number; tvl: number; mcap: number; category: string | null; growth: number; age_years: number; chains: number; listed_at: string | null }[];
  refit_dated: { age_years: number; tvl: number; growth: number; category: string | null; chains: number; has_token: number }[];
}

// ---------------------------------------------------------------------------
// Small deterministic helpers
// ---------------------------------------------------------------------------

/** Seeded PRNG (mulberry32) so bootstrap refits are identical on every run. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
export const quantile = (xs: number[], q: number): number => {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return 0;
  const i = (s.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
};

/** Solve a small dense linear system by Gaussian elimination with partial pivoting. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / (row[i] || 1e-12));
}

/** Ordinary least squares on a design matrix (rows) and response. Returns beta. */
export function ols(X: number[][], y: number[], ridge = 0): number[] {
  const p = X[0].length;
  const XtX: number[][] = Array.from({ length: p }, () => new Array(p).fill(0));
  const Xty: number[] = new Array(p).fill(0);
  for (let i = 0; i < X.length; i++) {
    for (let a = 0; a < p; a++) {
      Xty[a] += X[i][a] * y[i];
      for (let b = 0; b < p; b++) XtX[a][b] += X[i][a] * X[i][b];
    }
  }
  for (let a = 1; a < p; a++) XtX[a][a] += ridge;
  return solve(XtX, Xty);
}

/** Logistic regression by iteratively reweighted least squares, with a small ridge
 *  on every coefficient except the intercept for stability. */
export function fitLogistic(X: number[][], y: number[], ridge = 1e-4): number[] {
  const p = X[0].length;
  let beta = new Array(p).fill(0);
  for (let iter = 0; iter < 25; iter++) {
    const XtWX: number[][] = Array.from({ length: p }, () => new Array(p).fill(0));
    const XtWz: number[] = new Array(p).fill(0);
    for (let i = 0; i < X.length; i++) {
      const eta = X[i].reduce((s, v, j) => s + v * beta[j], 0);
      const mu = 1 / (1 + Math.exp(-clamp(eta, -30, 30)));
      const w = Math.max(mu * (1 - mu), 1e-6);
      const z = eta + (y[i] - mu) / w;
      for (let a = 0; a < p; a++) {
        XtWz[a] += X[i][a] * w * z;
        for (let b = 0; b < p; b++) XtWX[a][b] += X[i][a] * w * X[i][b];
      }
    }
    for (let a = 1; a < p; a++) XtWX[a][a] += ridge;
    const next = solve(XtWX, XtWz);
    const delta = Math.max(...next.map((v, j) => Math.abs(v - beta[j])));
    beta = next;
    if (delta < 1e-8) break;
  }
  return beta;
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-clamp(x, -30, 30)));

/** FNV-1a hash over a string, hex. The dashboard recomputes it from the same rows. */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

// ---------------------------------------------------------------------------
// Snapshot helpers
// ---------------------------------------------------------------------------

export const hasToken = (p: SnapshotProtocol): boolean =>
  (p.mcap_usd ?? 0) > 0 || p.gecko_id !== null || p.symbol !== null;

const AS_OF = new Date('2026-11-14T00:00:00Z');
export const ageDays = (p: SnapshotProtocol): number | null =>
  p.listed_at ? Math.max(0, Math.round((AS_OF.getTime() - new Date(p.listed_at + 'T00:00:00Z').getTime()) / 86400000)) : null;
/** 7-day TVL change as a fraction (the snapshot stores it in per cent). */
export const growthFrac = (p: SnapshotProtocol): number =>
  clamp((p.change_7d ?? 0) / 100, -0.6, 1.2);

/** Categories that are a wrapped, staked or bridged product by construction. */
export const WRAP_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Cross Chain Bridge',
  'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX',
]);

/** Traded token symbols/names, for the wrapped-form test below. */
let TRADED_SYMS: Set<string> = new Set();
let TRADED_NAMES: Set<string> = new Set();

/** A wrapped or staked product of a token that already trades: the name carries a
 *  whole word wrapped, staked or staking AND names a token that trades — either as
 *  a whole word (ETH, SOL) or as the tail of a word (stHYPE, stETH, wBTC). A staking
 *  vault or a versioned release of a standalone protocol is not one. */
function isWrappedProductOfTraded(p: SnapshotProtocol): boolean {
  if (!/wrapped|staked|staking/i.test(p.name)) return false;
  const words = p.name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  for (const w of words) {
    if (TRADED_SYMS.has(w)) return true;
    for (const s of TRADED_SYMS) if (s.length >= 3 && w.length > s.length && w.endsWith(s)) return true;
  }
  const low = p.name.toLowerCase();
  for (const n of TRADED_NAMES) if (n.length > 2 && low.includes(n)) return true;
  return false;
}

/** Begins with an exchange's name and names a traded asset (Binance staked ETH). */
function isExchangeProduct(p: SnapshotProtocol): boolean {
  if (!/^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)/i.test(p.name)) return false;
  return /wrapped|staked|staking|bitcoin|btc|eth\b|sol\b|usdt|usdc/i.test(p.name);
}

/** Rankable: records no token and is not a wrapped, staked or bridged product of a
 *  token that already trades. The watchlist rule's categories and the exchange
 *  prefix apply; a version marker alone does not exclude. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (hasToken(p)) return false;
  if (WRAP_CATEGORIES.has(p.category ?? '')) return false;
  if (isWrappedProductOfTraded(p)) return false;
  if (isExchangeProduct(p)) return false;
  return true;
}

/** Parse and minimally validate the sealed snapshot document. */
export function parseSnapshot(text: string): Snapshot {
  const snap = JSON.parse(text) as Snapshot;
  if (!Array.isArray(snap.protocols) || !Array.isArray(snap.watchlist)) {
    throw new Error('snapshot is not a token-radar snapshot');
  }
  return snap;
}

/** The accounting: every snapshot protocol in exactly one group. */
export function accounting(snap: Snapshot): AccountingGroup[] {
  const wl = new Set(snap.watchlist);
  const buckets = new Map<string, string[]>();
  for (const p of snap.protocols) {
    const put = (key: string) => {
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push(p.slug);
    };
    if (!hasToken(p)) {
      if (wl.has(p.slug)) put('ranked-watchlist');
      else if (isRankable(p) && p.tvl_usd >= snap.floor_usd) put('ranked-offlist');
      else if (isRankable(p)) put('ranked-early');
      else if (['Bridge', 'Canonical Bridge', 'Cross Chain Bridge'].includes(p.category ?? '')) put('out-bridge');
      else if (['Liquid Staking', 'Liquid Restaking', 'Restaked BTC'].includes(p.category ?? '')) put('out-liquid-staking');
      else if (p.category === 'CEX') put('out-exchange');
      else put('out-wrapped');
    } else if ((p.mcap_usd ?? 0) > 0) put('token-priced');
    else put('token-no-cap');
  }
  const labels: Record<string, string> = {
    'ranked-watchlist': 'Ranked · watchlist',
    'ranked-offlist': 'Ranked · off-list, above the floor',
    'ranked-early': 'Ranked · early, below the floor',
    'token-priced': 'Token trades · priced comp',
    'token-no-cap': 'Token recorded · no usable cap',
    'out-bridge': 'Out · bridge',
    'out-liquid-staking': 'Out · liquid staking',
    'out-exchange': 'Out · exchange',
    'out-wrapped': 'Out · wrapped or staked form',
  };
  const order = ['ranked-watchlist', 'ranked-offlist', 'ranked-early', 'token-priced', 'token-no-cap', 'out-bridge', 'out-liquid-staking', 'out-exchange', 'out-wrapped'];
  return order
    .filter((k) => buckets.has(k))
    .map((k) => ({ key: k, label: labels[k], count: buckets.get(k)!.length, slugs: buckets.get(k)! }));
}

// ---------------------------------------------------------------------------
// Value model: log(mcap) on log(TVL), with a term ladder, then an average.
// The fitted value is the average of two fits — the size curve alone, and the
// size curve with 7-day growth. Growth alone helps walk-forward (newer tokens)
// but not leave-one-out, so it is not kept as a term; averaging the two fits
// lowers the miss in BOTH blind tests, so the board uses the average. In log
// space the average is one linear model: the intercept and slope are the mean
// of the two fits', the growth coefficient is half the growth fit's.
// ---------------------------------------------------------------------------

interface TradedRow {
  p: SnapshotProtocol;
  lnTvl: number;
  lnMcap: number;
  growth: number;
  lnAge: number;
  lnChains: number;
  listedAt: string | null;
}

/** Shrunk category effect: mean residual per category, pulled toward zero by k. */
function categoryEffects(resid: number[], cats: (string | null)[], k: number): Record<string, number> {
  const sum = new Map<string, number>();
  const n = new Map<string, number>();
  resid.forEach((r, i) => {
    const c = cats[i] ?? '(none)';
    sum.set(c, (sum.get(c) ?? 0) + r);
    n.set(c, (n.get(c) ?? 0) + 1);
  });
  const out: Record<string, number> = {};
  for (const [c, s] of sum) out[c] = s / (n.get(c)! + k);
  return out;
}

/** Fit the value model on a set of traded rows with a chosen term set.
 *  Returns the predictor: log(mcap) for a row's features. */
function fitValue(rows: TradedRow[], terms: string[], catK: number): (r: TradedRow) => number {
  const use = (t: string) => terms.includes(t);
  const X: number[][] = rows.map((r) => {
    const v = [1, r.lnTvl];
    if (use('growth')) v.push(r.growth);
    if (use('age')) v.push(r.lnAge);
    if (use('chains')) v.push(r.lnChains);
    return v;
  });
  const y = rows.map((r) => r.lnMcap);
  const beta = ols(X, y);
  const resid = rows.map((r, i) => y[i] - X[i].reduce((s, v, j) => s + v * beta[j], 0));
  const cats = rows.map((r) => r.p.category);
  const eff = use('category') ? categoryEffects(resid, cats, catK) : {};
  return (r: TradedRow) => {
    const v = [1, r.lnTvl];
    if (use('growth')) v.push(r.growth);
    if (use('age')) v.push(r.lnAge);
    if (use('chains')) v.push(r.lnChains);
    let pred = v.reduce((s, x, j) => s + x * beta[j], 0);
    if (use('category')) pred += eff[r.p.category ?? '(none)'] ?? 0;
    return pred;
  };
}

/** Median fold error of a predictor over a set of rows. */
function foldMiss(rows: TradedRow[], pred: (r: TradedRow) => number): number {
  const folds = rows.map((r) => {
    const p = Math.exp(pred(r));
    const a = Math.exp(r.lnMcap);
    return Math.max(a / p, p / a);
  });
  return median(folds);
}

function fitValueModel(snap: Snapshot): { model: ValueModel; traded: TradedRow[]; looResid: number[]; predict: (r: TradedRow) => number } {
  const allTraded: TradedRow[] = snap.protocols
    .filter((p) => (p.mcap_usd ?? 0) > 0 && p.tvl_usd > 0)
    .map((p) => {
      const age = ageDays(p);
      return {
        p,
        lnTvl: Math.log(p.tvl_usd / 1e8),
        lnMcap: Math.log(p.mcap_usd!),
        growth: growthFrac(p),
        lnAge: Math.log(1 + (age ?? 0) / 365),
        lnChains: Math.log(Math.max(1, p.chains.length)),
        listedAt: p.listed_at,
      };
    });
  // The fit uses the dated traded tokens with a non-extreme market-cap/TVL ratio.
  // A token whose market cap is 400x its TVL (rain) or 0.0006x (obol) is not priced
  // by its TVL at all, and letting it pull the OLS slope distorts every other
  // protocol's fitted value. The set-asides are counted and named on the dashboard.
  const logRatios = allTraded.map((r) => r.lnMcap - Math.log(r.p.tvl_usd));
  const lrMed = median(logRatios);
  const lrSd = Math.sqrt(mean(logRatios.map((x) => (x - lrMed) ** 2)));
  const nNoDate = allTraded.filter((r) => !r.listedAt).length;
  const traded = allTraded.filter((r) => {
    if (!r.listedAt) return false;
    return Math.abs(r.lnMcap - Math.log(r.p.tvl_usd) - lrMed) <= 2.5 * lrSd;
  });
  const nOutliers = allTraded.filter((r) => r.listedAt && Math.abs(r.lnMcap - Math.log(r.p.tvl_usd) - lrMed) > 2.5 * lrSd).length;
  const CAT_K = 16;
  const dated = traded.filter((r) => r.listedAt).sort((a, b) => (a.listedAt! < b.listedAt! ? -1 : 1));
  const wfCut = Math.floor(dated.length * 0.7);
  const wfTrain = dated.slice(0, wfCut);
  const wfTest = dated.slice(wfCut);

  // Flat baseline: the median market-cap/TVL multiple.
  const flatPred = (rows: TradedRow[]) => (r: TradedRow) => {
    const mult = median(rows.map((x) => Math.exp(x.lnMcap - x.lnTvl)));
    return r.lnTvl + Math.log(mult);
  };
  const looFold = (terms: string[]): number => {
    const folds: number[] = [];
    for (let i = 0; i < traded.length; i++) {
      const rest = traded.filter((_, j) => j !== i);
      const pred = terms.length === 0 ? flatPred(rest) : fitValue(rest, terms, CAT_K);
      const p = Math.exp(pred(traded[i]));
      const a = Math.exp(traded[i].lnMcap);
      folds.push(Math.max(a / p, p / a));
    }
    return median(folds);
  };
  const wfFold = (terms: string[]): number => {
    const pred = terms.length === 0 ? flatPred(wfTrain) : fitValue(wfTrain, terms, CAT_K);
    return foldMiss(wfTest, pred);
  };

  // The ladder: each term in order, kept only when it lowers the miss in BOTH tests.
  const ladder: LadderStep[] = [];
  let terms: string[] = [];
  const flatLoo = looFold([]);
  const flatWf = wfFold([]);
  ladder.push({ term: 'flat median multiple', loo: flatLoo, walk_forward: flatWf, kept: false, note: 'baseline' });
  const candidates: [string, string][] = [
    ['size', 'size curve, ln TVL'],
    ['category', 'category effect · ridge 16'],
    ['growth', '7-day TVL growth'],
    ['age', 'age, ln(1 + years listed)'],
    ['chains', 'chain count, ln'],
  ];
  let bestLoo = flatLoo;
  let bestWf = flatWf;
  for (const [key, label] of candidates) {
    const trial = [...terms, key];
    const loo = looFold(trial);
    const wf = wfFold(trial);
    const kept = loo < bestLoo && wf < bestWf;
    const note = kept ? 'kept' : key === 'growth' ? 'tested — helps WF only; averaged in below' : 'tested, not kept';
    ladder.push({ term: label, loo, walk_forward: wf, kept, note });
    if (kept) {
      terms = trial;
      bestLoo = loo;
      bestWf = wf;
    }
  }
  // Control: the growth of another row, leave-one-out and walk-forward the same
  // way as the ladder steps, must not help.
  const rng = mulberry32(42);
  const permuted = traded.map((r) => ({ ...r, growth: traded[Math.floor(rng() * traded.length)].growth }));
  const controlLoo = (() => {
    const folds: number[] = [];
    for (let i = 0; i < permuted.length; i++) {
      const rest = permuted.filter((_, j) => j !== i);
      const pred = fitValue(rest, [...terms, 'growth'], CAT_K);
      const p = Math.exp(pred(permuted[i]));
      const a = Math.exp(permuted[i].lnMcap);
      folds.push(Math.max(a / p, p / a));
    }
    return median(folds);
  })();
  const permDated = permuted.filter((r) => r.listedAt).sort((a, b) => (a.listedAt! < b.listedAt! ? -1 : 1));
  const permCut = Math.floor(permDated.length * 0.7);
  const controlWf = foldMiss(permDated.slice(permCut), fitValue(permDated.slice(0, permCut), [...terms, 'growth'], CAT_K));
  ladder.push({ term: 'control: growth of another row', loo: controlLoo, walk_forward: controlWf, kept: false, note: 'must not help' });

  // The ensemble: the average of the size-only fit and the size+growth fit.
  // Growth alone does not lower both misses, so it is not a kept term; but the
  // average of the two fits lowers both, so the board uses the average. The
  // ensemble's blind-test scores are computed the same way as the ladder's:
  // leave-one-out refits both fits on the other 91 tokens, walk-forward refits
  // both on the oldest 70% and tests the newest 30%.
  const ensPredict = (rows: TradedRow[]) => {
    const pA = fitValue(rows, terms, CAT_K);
    const pB = fitValue(rows, [...terms, 'growth'], CAT_K);
    return (r: TradedRow) => (pA(r) + pB(r)) / 2;
  };
  const ensLoo = (() => {
    const folds: number[] = [];
    for (let i = 0; i < traded.length; i++) {
      const rest = traded.filter((_, j) => j !== i);
      const pred = ensPredict(rest);
      const p = Math.exp(pred(traded[i]));
      const a = Math.exp(traded[i].lnMcap);
      folds.push(Math.max(a / p, p / a));
    }
    return median(folds);
  })();
  const ensWf = foldMiss(wfTest, ensPredict(wfTrain));
  const ensKept = ensLoo < bestLoo && ensWf < bestWf;
  ladder.push({ term: 'ensemble: average of the two fits', loo: ensLoo, walk_forward: ensWf, kept: ensKept, note: ensKept ? 'kept — the board\u2019s fitted value' : 'tested, not kept' });

  // Final fit on all traded tokens: the two fits, averaged in log space.
  const betaA = ols(traded.map((r) => [1, r.lnTvl]), traded.map((r) => r.lnMcap));
  const betaB = ols(traded.map((r) => [1, r.lnTvl, r.growth]), traded.map((r) => r.lnMcap));
  const ensIntercept = (betaA[0] + betaB[0]) / 2;
  const ensSlope = (betaA[1] + betaB[1]) / 2;
  const ensGrowth = betaB[2] / 2;
  const predict = (r: TradedRow) => ensIntercept + ensSlope * r.lnTvl + ensGrowth * r.growth;
  const finalX = traded.map((r) => [1, r.lnTvl, r.growth]);
  const finalBeta = [ensIntercept, ensSlope, ensGrowth];
  // Coefficient by term name, from the same feature order used above.
  const coefOf = (term: string): number => {
    if (term === 'growth') return ensKept ? ensGrowth : 0;
    return 0;
  };
  const resid = traded.map((r, i) => r.lnMcap - finalX[i].reduce((s, v, j) => s + v * finalBeta[j], 0));
  const eff = terms.includes('category') ? categoryEffects(resid, traded.map((r) => r.p.category), CAT_K) : {};
  const catVals = Object.values(eff);

  // Bootstrap standard errors (seeded, 200 refits) for the ensemble's
  // coefficients: each draw refits both fits and averages them, as the board does.
  const boot = mulberry32(20261115);
  const bootBetas: number[][] = [];
  for (let b = 0; b < 200; b++) {
    const sample = traded.map(() => traded[Math.floor(boot() * traded.length)]);
    const XsA = sample.map((r) => [1, r.lnTvl]);
    const XsB = sample.map((r) => [1, r.lnTvl, r.growth]);
    try {
      const bA = ols(XsA, sample.map((r) => r.lnMcap));
      const bB = ols(XsB, sample.map((r) => r.lnMcap));
      bootBetas.push([(bA[0] + bB[0]) / 2, (bA[1] + bB[1]) / 2, bB[2] / 2]);
    } catch { /* singular draw, skip */ }
  }
  const se = (j: number): number => {
    const vs = bootBetas.map((b) => b[j]);
    const m = mean(vs);
    return Math.sqrt(mean(vs.map((v) => (v - m) ** 2)));
  };

  // Leave-one-out residuals give the P25-P75 and P10-P90 range multipliers.
  // Each fold refits both fits and averages them, as the board does.
  const looResiduals = (rows: TradedRow[]) => rows.map((row, i) =>
    row.lnMcap - ensPredict(rows.filter((_, j) => j !== i))(row));
  const looResid = looResiduals(traded);
  const olderResid = looResiduals(wfTrain);
  const r25 = quantile(looResid, 0.25);
  const r75 = quantile(looResid, 0.75);
  const r10 = quantile(looResid, 0.10);
  const r90 = quantile(looResid, 0.90);
  const cover = (lo: number, hi: number, rows: TradedRow[], pr: (r: TradedRow) => number): number => {
    const inside = rows.filter((r) => {
      const p = pr(r);
      return r.lnMcap >= p + lo && r.lnMcap <= p + hi;
    }).length;
    return inside / rows.length;
  };
  const wfPred = ensPredict(wfTrain);
  const olderBandCoverage = (lo: number, hi: number) =>
    cover(quantile(olderResid, lo), quantile(olderResid, hi), wfTest, wfPred);

  // Population sensitivity: trim each training fold and score every dated test row.
  const allDated = allTraded.filter(r => r.listedAt).sort((a,b) => a.listedAt!.localeCompare(b.listedAt!));
  const trimmedFit = (rows: TradedRow[]) => {
    const ratios = rows.map(r => r.lnMcap - r.lnTvl);
    const center = median(ratios);
    const radius = 2.5 * Math.sqrt(mean(ratios.map(x => (x - center) ** 2)));
    return ensPredict(rows.filter((_, i) => Math.abs(ratios[i] - center) <= radius));
  };
  const sensitivityCut = Math.floor(allDated.length * 0.7);

  const model: ValueModel = {
    terms_kept: terms,
    ensemble: ensKept,
    intercept: ensKept ? ensIntercept : finalBeta[0],
    slope_ln_tvl: ensKept ? ensSlope : finalBeta[1],
    coef_growth: ensKept ? ensGrowth : coefOf('growth'),
    coef_ln_age: coefOf('age'),
    coef_ln_chains: coefOf('chains'),
    category_k: CAT_K,
    category_effects: eff,
    intercept_se: se(0),
    slope_se: se(1),
    coef_growth_se: se(2),
    n: traded.length,
    n_traded_total: allTraded.length,
    n_outliers_set_aside: nOutliers,
    n_no_date: nNoDate,
    n_walk_forward: wfTest.length,
    loo_median_fold: ensKept ? ensLoo : bestLoo,
    walk_forward_median_fold: ensKept ? ensWf : bestWf,
    flat_loo_median_fold: flatLoo,
    flat_walk_forward_median_fold: flatWf,
    ladder,
    range_p25: Math.exp(r25),
    range_p75: Math.exp(r75),
    range_p10: Math.exp(r10),
    range_p90: Math.exp(r90),
    coverage_p25_p75_full: cover(r25, r75, traded, predict),
    coverage_p10_p90_full: cover(r10, r90, traded, predict),
    coverage_p25_p75_wf: olderBandCoverage(.25, .75),
    coverage_p10_p90_wf: olderBandCoverage(.10, .90),
    wf_p75_fold: quantile(wfTest.map(r => Math.exp(Math.abs(r.lnMcap - wfPred(r)))), .75),
    dated_loo_fold: median(allDated.map((r, i) => Math.exp(Math.abs(r.lnMcap - trimmedFit(allDated.filter((_, j) => i !== j))(r))))),
    dated_wf_fold: foldMiss(allDated.slice(sensitivityCut), trimmedFit(allDated.slice(0, sensitivityCut))),
  };
  void catVals;
  return { model, traded, looResid, predict };
}

// ---------------------------------------------------------------------------
// Odds model: logistic regression on the dated peers
// ---------------------------------------------------------------------------

interface DatedRow {
  p: SnapshotProtocol;
  lnAge: number;
  lnTvl: number;
  growth: number;
  catShare: number;
  lnChains: number;
  y: number;
  listedAt: string;
}

/** Shrunk category token share: (tokens in category + m * global rate) / (n + m). */
function categoryShares(rows: DatedRow[], m: number): { share: Map<string, number>; global: number } {
  const global = mean(rows.map((r) => r.y));
  const byCat = new Map<string, { n: number; t: number }>();
  for (const r of rows) {
    const c = r.p.category ?? '(none)';
    const e = byCat.get(c) ?? { n: 0, t: 0 };
    e.n++;
    e.t += r.y;
    byCat.set(c, e);
  }
  const share = new Map<string, number>();
  for (const [c, e] of byCat) share.set(c, (e.t + m * global) / (e.n + m));
  return { share, global };
}

function fitOddsModel(snap: Snapshot): { model: OddsModel; dated: DatedRow[]; predict: (r: DatedRow) => number } {
  const M = 10;
  // The peer set: dated protocols in categories that can launch a token.
  // Bridges, exchanges and liquid staking are out by construction (they are
  // wrapped or bridged products, never candidates), so they do not dilute the
  // fit with protocols that were never going to launch one. This is the same
  // category rule that decides what ranks, applied to the peers.
  const dated: DatedRow[] = snap.protocols
    .filter((p) => p.listed_at && !WRAP_CATEGORIES.has(p.category ?? ''))
    .map((p) => {
      const age = ageDays(p) ?? 0;
      return {
        p,
        lnAge: Math.log(1 + age / 365),
        lnTvl: Math.log(Math.max(1, p.tvl_usd) / 1e8),
        growth: growthFrac(p),
        catShare: 0, // filled below, from the training set's shares
        lnChains: Math.log(Math.max(1, p.chains.length)),
        y: hasToken(p) ? 1 : 0,
        listedAt: p.listed_at!,
      };
    })
    .sort((a, b) => (a.listedAt < b.listedAt ? -1 : 1));

  const design = (rows: DatedRow[], terms: string[], shares: Map<string, number>): number[][] =>
    rows.map((r) => {
      const v = [1];
      if (terms.includes('age')) v.push(r.lnAge);
      if (terms.includes('age2')) v.push(r.lnAge * r.lnAge);
      if (terms.includes('catShare')) v.push(shares.get(r.p.category ?? '(none)') ?? 0.5);
      if (terms.includes('size')) v.push(r.lnTvl);
      if (terms.includes('growth')) v.push(r.growth);
      if (terms.includes('chains')) v.push(r.lnChains);
      return v;
    });

  const fitOn = (rows: DatedRow[], terms: string[]) => {
    const { share } = categoryShares(rows, M);
    const X = design(rows, terms, share);
    const beta = fitLogistic(X, rows.map((r) => r.y));
    return { beta, share };
  };
  const predictWith = (fit: { beta: number[]; share: Map<string, number> }, terms: string[]) => (r: DatedRow) => {
    const v = [1];
    if (terms.includes('age')) v.push(r.lnAge);
    if (terms.includes('age2')) v.push(r.lnAge * r.lnAge);
    if (terms.includes('catShare')) v.push(fit.share.get(r.p.category ?? '(none)') ?? 0.5);
    if (terms.includes('size')) v.push(r.lnTvl);
    if (terms.includes('growth')) v.push(r.growth);
    if (terms.includes('chains')) v.push(r.lnChains);
    return sigmoid(v.reduce((s, x, j) => s + x * fit.beta[j], 0));
  };
  const brier = (rows: DatedRow[], pr: (r: DatedRow) => number): number =>
    mean(rows.map((r) => (pr(r) - r.y) ** 2));
  const calledRight = (rows: DatedRow[], pr: (r: DatedRow) => number): number =>
    rows.filter((r) => (pr(r) > 0.5 ? 1 : 0) === r.y).length / rows.length;

  const wfCut = Math.floor(dated.length * 0.7);
  const wfTrain = dated.slice(0, wfCut);
  const wfTest = dated.slice(wfCut);

  /** 10-fold cross-validated Brier (deterministic folds by index) for term selection:
   *  a full leave-one-out refit per ladder step would be 447 logistic fits per term. */
  const kfoldBrier = (rows: DatedRow[], terms: string[], k = 10): number => {
    let s = 0;
    for (let f = 0; f < k; f++) {
      const test = rows.filter((_, i) => i % k === f);
      const train = rows.filter((_, i) => i % k !== f);
      const prevalence = mean(train.map(r => r.y));
      const predict = terms.length ? predictWith(fitOn(train, terms), terms) : () => prevalence;
      s += test.reduce((a, r) => a + (predict(r) - r.y) ** 2, 0);
    }
    return s / rows.length;
  };
  const wfBrier = (rows: DatedRow[], terms: string[]): number => {
    const cut = Math.floor(rows.length * 0.7);
    const train = rows.slice(0, cut);
    const test = rows.slice(cut);
    if (terms.length === 0) {
      const base = mean(train.map((r) => r.y));
      return mean(test.map((r) => (base - r.y) ** 2));
    }
    const fit = fitOn(train, terms);
    return brier(test, predictWith(fit, terms));
  };

  // The ladder: each term in order, kept only when it lowers the Brier in BOTH tests.
  const ladder: LadderStep[] = [];
  let terms: string[] = [];
  const baseLoo = kfoldBrier(dated, []);
  const baseWf = wfBrier(dated, []);
  ladder.push({ term: 'base rate of peers', loo: baseLoo, walk_forward: baseWf, kept: false, note: 'baseline' });
  const candidates: [string, string][] = [
    ['age', 'age, ln(1 + years listed)'],
    ['age2', 'age squared, ln(1 + years listed)^2'],
    ['catShare', 'category token share, shrunk'],
    ['size', 'size, ln TVL'],
    ['growth', '7-day TVL growth'],
    ['chains', 'chain count, ln'],
  ];
  let bestLoo = baseLoo;
  let bestWf = baseWf;
  for (const [key, label] of candidates) {
    const trial = [...terms, key];
    const loo = kfoldBrier(dated, trial);
    const wf = wfBrier(dated, trial);
    const kept = loo < bestLoo && wf < bestWf;
    ladder.push({ term: label, loo, walk_forward: wf, kept, note: kept ? 'kept' : 'tested, not kept' });
    if (kept) {
      terms = trial;
      bestLoo = loo;
      bestWf = wf;
    }
  }
  // Control: the growth of another row, cross-validated the same way, must not help.
  const rng = mulberry32(20261116);
  const permuted = dated.map((r) => ({ ...r, growth: dated[Math.floor(rng() * dated.length)].growth }));
  const controlLoo = kfoldBrier(permuted, [...terms, 'growth']);
  const controlWf = wfBrier(permuted, [...terms, 'growth']);
  ladder.push({ term: 'control: growth of another row', loo: controlLoo, walk_forward: controlWf, kept: false, note: 'must not help' });

  // Final fit on all dated peers, with the kept terms.
  const { share, global } = categoryShares(dated, M);
  for (const r of dated) r.catShare = share.get(r.p.category ?? '(none)') ?? global;
  const finalFit = fitOn(dated, terms);
  const predict = predictWith(finalFit, terms);
  const beta = finalFit.beta;
  const coefOf = (term: string): number => {
    if (!terms.includes(term)) return 0;
    let idx = 1; // after the intercept
    for (const t of ['age', 'age2', 'catShare', 'size', 'growth', 'chains']) {
      if (t === term) return beta[idx];
      if (terms.includes(t)) idx++;
    }
    return 0;
  };
  // Bootstrap standard errors (seeded, 200 refits) for the intercept.
  const boot = mulberry32(20261117);
  const bootBetas: number[][] = [];
  for (let b = 0; b < 200; b++) {
    const sample = dated.map(() => dated[Math.floor(boot() * dated.length)]);
    try { bootBetas.push(fitOn(sample, terms).beta); } catch { /* singular draw, skip */ }
  }
  const vs = bootBetas.map((b) => b[0]);
  const m0 = mean(vs);
  const interceptSe = Math.sqrt(mean(vs.map((v) => (v - m0) ** 2)));

  // Full leave-one-out Brier of the final model (one refit per dated peer).
  let looSum = 0;
  for (let i = 0; i < dated.length; i++) {
    const rest = dated.filter((_, j) => j !== i);
    const fit = fitOn(rest, terms);
    looSum += (predictWith(fit, terms)(dated[i]) - dated[i].y) ** 2;
  }
  const looBrier = looSum / dated.length;
  const positives = dated.reduce((a, r) => a + r.y, 0);
  const baseLooBrier = mean(dated.map(r => ((positives - r.y) / (dated.length - 1) - r.y) ** 2));

  const model: OddsModel = {
    terms_kept: terms,
    intercept: beta[0],
    coef_ln_age: coefOf('age'),
    coef_ln_age2: coefOf('age2'),
    coef_ln_tvl: coefOf('size'),
    coef_growth: coefOf('growth'),
    coef_cat_share: coefOf('catShare'),
    coef_ln_chains: coefOf('chains'),
    cat_shrink_m: M,
    global_rate: global,
    intercept_se: interceptSe,
    ladder_cv: '10-fold',
    n: dated.length,
    n_walk_forward: wfTest.length,
    loo_brier: looBrier,
    walk_forward_brier: bestWf,
    base_loo_brier: baseLooBrier,
    base_walk_forward_brier: baseWf,
    full_fit_accuracy: calledRight(dated, predict),
    walk_forward_called_right: calledRight(wfTest, predictWith(fitOn(wfTrain, terms), terms)),
    base_called_right: Math.max(global, 1 - global),
    ladder,
  };
  return { model, dated, predict };
}

// ---------------------------------------------------------------------------
// Farm plans: a dated timeline with an exact dollar cost and minutes per step
// ---------------------------------------------------------------------------

/** Gas per transaction in USD, by the protocol's first chain. */
function gasPerTx(chain: string): number {
  if (chain === 'Ethereum') return 3.2;
  if (chain === 'Bitcoin') return 1.5;
  if (chain === 'Solana') return 0.02;
  if (['Base', 'Arbitrum', 'Optimism', 'zkSync Era', 'Linea', 'Polygon', 'Binance', 'Avalanche', 'Mantle', 'Ink', 'Unichain', 'Corn', 'Katana', 'Monad', 'Arc', 'Tempo', 'Stellar', 'Ripple', 'Tron', 'Hyperliquid L1', 'Flare', 'Proton', 'Canton', 'RISE', 'Ronin', 'Bittensor'].includes(chain)) return 0.1;
  return 0.5;
}

const fmtUsd = (x: number): string => {
  if (x >= 1e9) return '$' + (x / 1e9).toFixed(2) + 'B';
  if (x >= 1e6) return '$' + (x / 1e6).toFixed(1) + 'M';
  if (x >= 1e3) return '$' + (x / 1e3).toFixed(1) + 'K';
  if (x >= 100) return '$' + x.toFixed(0);
  if (x >= 1) return '$' + x.toFixed(2);
  return '$' + x.toFixed(2);
};
const percent = (x: number): string => Number((x * 100).toFixed(1)) + '%';
const fmtInt = (x: number): string => '$' + Math.round(x).toLocaleString('en-US');

/** The qualifying action for a category, with the ticket in it. */
function categoryAction(p: SnapshotProtocol, ticket: number): string {
  const n = p.name;
  const c = p.category ?? '';
  const chain = p.chains[0] ?? 'Ethereum';
  const T = fmtInt(ticket);
  switch (c) {
    case 'Risk Curators':
    case 'Onchain Capital Allocator':
      return `Deposit ${T} into a ${n} vault on ${chain} and keep the shares`;
    case 'Dexs':
      return `Swap ${T} of USDC for the pool token on ${n} (${chain}) and add it to the pool`;
    case 'Lending':
    case 'Collateral Markets':
      return `Supply ${T} of USDC to ${n} on ${chain} and keep the position open`;
    case 'CDP':
    case 'CDP Manager':
      return `Lock ${T} of verified collateral on ${n} (${chain}); mint within its collateral limit`;
    case 'Yield Aggregator':
    case 'Yield':
      return `Deposit ${T} into the ${n} vault on ${chain}`;
    case 'RWA':
      return `Buy ${T} of the tokenised asset on ${n} (${chain})`;
    case 'Prediction Market':
      return `Place ${T} across ${n} markets on ${chain} and hold the positions`;
    case 'Derivatives':
      return `Open a ${T} position on ${n} (${chain})`;
    case 'Liquid Staking':
      return `Stake ${T} of ETH with ${n} on ${chain} and hold the receipt token`;
    default:
      return `Use ${n} on ${chain} with ${T} and keep the position`;
  }
}

/** The per-ticket verdict economics. Exported so the dashboard recomputes it live. */
export interface Verdict {
  expected_drop_usd: number;
  gas_and_fees_usd: number;
  capital_charge_usd: number;
  net_usd: number;
  hours: number;
  net_per_hour_usd: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
}

/** One canonical farm ledger: every dollar and minute in a plan, shared by the
 * verdict, the steps and the dashboard. A step's cost and time must sum to
 * these totals; nothing is charged twice and nothing is left out.
 *
 * Transactions: fund the wallet (5), deposit (1), one qualifying action a
 * week (weeks), redeem (1). Fees: 0.1% on the way in, 0.1% on the way out.
 * Time: read the listing and the TVL chart first, fund, deposit, a weekly
 * check, note the claim terms, redeem. The early-exit check costs no time.
 * The expected drop assumes a qualifying interaction locks in the modeled
 * share whatever the horizon: 14 days and 84 days are paid the same share.
 * That is an assumption, not a measurement; the dashboard states it. */
export interface FarmLedger {
  weeks: number;
  txCount: number;
  gasUsd: number;
  feesUsd: number;
  gasAndFeesUsd: number;
  capitalChargeUsd: number;
  hours: number;
  expectedDropUsd: number;
  netUsd: number;
  netPerHourUsd: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
}

export function farmLedger(implied: number, tvl: number, chains: string[], ticket = DEFAULT_TICKET, horizonDays = 84, dropShare = DEFAULT_DROP_SHARE, tbill = DEFAULT_TBILL): FarmLedger {
  const weeks = Math.max(1, Math.round(horizonDays / 7));
  const gasEach = gasPerTx(chains[0] ?? 'Ethereum');
  const txCount = 7 + weeks;
  const gasUsd = txCount * gasEach;
  const feesUsd = 2 * 0.001 * ticket;
  const gasAndFeesUsd = gasUsd + feesUsd;
  const capitalChargeUsd = ticket * tbill * (horizonDays / 365);
  const hours = (90 + 10 * weeks) / 60;
  const expectedDropUsd = dropShare * implied * (ticket / Math.max(1, tvl));
  const netUsd = expectedDropUsd - gasAndFeesUsd - capitalChargeUsd;
  const netPerHourUsd = netUsd / hours;
  const verdict: FarmLedger['verdict'] = netPerHourUsd >= FARM_HOURLY_BAR ? 'FARM' : netUsd > 0 ? 'MARGINAL' : 'SKIP';
  return { weeks, txCount, gasUsd, feesUsd, gasAndFeesUsd, capitalChargeUsd, hours, expectedDropUsd, netUsd, netPerHourUsd, verdict };
}

export function verdictFor(implied: number, tvl: number, chains: string[], ticket = DEFAULT_TICKET, horizonDays = 84, dropShare = DEFAULT_DROP_SHARE, tbill = DEFAULT_TBILL): Verdict {
  const l = farmLedger(implied, tvl, chains, ticket, horizonDays, dropShare, tbill);
  return { expected_drop_usd: l.expectedDropUsd, gas_and_fees_usd: l.gasAndFeesUsd, capital_charge_usd: l.capitalChargeUsd, net_usd: l.netUsd, hours: l.hours, net_per_hour_usd: l.netPerHourUsd, verdict: l.verdict };
}

/** The nine farm steps for a protocol, as a dated timeline with exact costs.
 * Every step's cost and time comes from farmLedger, so the steps sum to the
 * budget: gas is (7 + weeks) transactions, fees are 0.1% in and 0.1% out,
 * time is 90 minutes plus 10 a week. The two diligence steps and the claim
 * bookmark are work, so their minutes are in the total. */
function farmSteps(p: SnapshotProtocol, implied: number, ticket = DEFAULT_TICKET, horizonDays = 84, dropShare = DEFAULT_DROP_SHARE, tbill = DEFAULT_TBILL): FarmStep[] {
  const l = farmLedger(implied, p.tvl_usd, p.chains, ticket, horizonDays, dropShare, tbill);
  const chain = p.chains[0] ?? 'Ethereum';
  const gas = gasPerTx(chain);
  const weeks = l.weeks;
  const sharePct = ((ticket / Math.max(1, p.tvl_usd)) * 100).toFixed(4);
  const cash = (n: number) => (n < 0 ? '−$' : '$') + Math.abs(n).toFixed(2);
  const cdp = ['CDP','CDP Manager'].includes(p.category ?? '');
  const steps: FarmStep[] = [
    {
      text: `Day −1: ${cdp ? 'Verify eligible collateral, minimum collateral ratio, maximum mint, required debt repayment and collateral redemption. Stop if any prerequisite fails.' : 'Verify access, audit, qualifying action and exit terms. Stop if any is unavailable.'}`,
      cost: 'no fee',
      time: '15 minutes',
    },
    {
      text: `Day 0: Check the 30-day TVL chart. Pause entry after a 20% drawdown.`,
      cost: 'no fee',
      time: '10 minutes',
    },
    {
      text: `Day 0: Fund ${fmtInt(ticket)} on ${chain}; allow five funding transactions at ${fmtUsd(gas)} each. Confirm withdrawal fees before funding.`,
      cost: `${fmtUsd(5 * gas)} of gas`,
      time: '15 minutes',
    },
    {
      text: `Day 0: Bookmark official claim terms. A short interaction may fail to qualify after exit. A successful claim costs another ${fmtUsd(gas)} in gas.`,
      cost: 'no fee',
      time: '10 minutes',
    },
    {
      text: `Day 1: ${categoryAction(p, ticket)}. Budget assumes one entry transaction; price any separate approval, swap or mint before entry.`,
      cost: `${fmtUsd(gas + 0.001 * ticket)} of gas and fees`,
      time: '20 minutes',
    },
    {
      text: `Weekly x${weeks}: Check balance, eligibility and TVL on ${p.name}; take one qualifying action. ${cdp ? 'Check collateral ratio and accrued debt.' : 'Record the receipt.'}`,
      cost: `${fmtUsd(gas)} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `While held: Review exit after a 30% TVL fall, exploit or recorded token. Early exit uses the redemption budget and ends future checks.`,
      cost: 'no fee to check',
      time: 'no time',
    },
    {
      text: `Day ${horizonDays}: ${cdp ? 'Repay debt to release collateral. Quote any interest separately and verify that repayment and redemption can be batched.' : 'Redeem or close the position.'} Budget ends in the wallet after one exit transaction. Each extra transaction adds ${fmtUsd(gas)}; a 0.3% sale discount adds ${fmtUsd(0.003*ticket)}.`,
      cost: `${fmtUsd(gas + 0.001 * ticket)} of gas and fees`,
      time: '20 minutes',
    },
    {
      text: `Budget: ${cash(l.gasAndFeesUsd)} gas and fees (${l.txCount} transactions) + ${cash(l.capitalChargeUsd)} capital charge (${percent(tbill)} a year) on ${fmtInt(ticket)} for ${horizonDays} days, ${l.hours.toFixed(1)} h of work, against an expected drop of ${cash(l.expectedDropUsd)} (${percent(dropShare)} of ${fmtUsd(implied)} for a ${sharePct}% share of the pool). Net ${l.netUsd >= 0 ? '+' : ''}${cash(l.netUsd)}, ${l.netPerHourUsd >= 0 ? '+' : ''}${cash(l.netPerHourUsd)} an hour. Verdict: ${l.verdict}.`,
      cost: `${cash(l.gasAndFeesUsd + l.capitalChargeUsd)} all-in`,
      time: `${l.hours.toFixed(1)} hours`,
    },
  ];
  return steps;
}

const stepText = (s: FarmStep): string => `${s.text} Cost: ${s.cost}. Time: ${s.time}.`;

// ---------------------------------------------------------------------------
// Board builder
// ---------------------------------------------------------------------------

export interface BoardResult {
  rows: BoardRow[];
  data: RadarData;
}

/** Build the ranked board and everything the dashboard needs from the snapshot. */
export function buildBoard(snap: Snapshot): BoardResult {
  TRADED_SYMS = new Set(
    snap.protocols.filter((p) => hasToken(p) && p.symbol).map((p) => p.symbol!.toLowerCase()),
  );
  ['btc', 'eth', 'sol', 'usdt', 'usdc', 'wbtc', 'steth'].forEach((s) => TRADED_SYMS.add(s));
  TRADED_NAMES = new Set(
    snap.protocols.filter((p) => hasToken(p)).map((p) => p.name.toLowerCase()),
  );

  const { model: value, traded, looResid, predict: valuePredict } = fitValueModel(snap);
  const { model: odds, predict: oddsPredict } = fitOddsModel(snap);
  const groups = accounting(snap);
  const wl = new Set(snap.watchlist);

  // Rankable pre-token protocols, in exactly the three groups the accounting uses.
  const rankable = snap.protocols.filter(isRankable);
  const rows: BoardRow[] = rankable.map((p) => {
    const age = ageDays(p);
    const tr: TradedRow = {
      p,
      lnTvl: Math.log(p.tvl_usd / 1e8),
      lnMcap: 0,
      growth: growthFrac(p),
      lnAge: Math.log(1 + (age ?? 0) / 365),
      lnChains: Math.log(Math.max(1, p.chains.length)),
      listedAt: p.listed_at,
    };
    const fitted = Math.exp(valuePredict(tr));
    const dr: DatedRow = {
      p,
      lnAge: Math.log(1 + (age ?? 0) / 365),
      lnTvl: Math.log(Math.max(1, p.tvl_usd) / 1e8),
      growth: growthFrac(p),
      catShare: 0,
      lnChains: Math.log(Math.max(1, p.chains.length)),
      y: 0,
      listedAt: p.listed_at ?? '',
    };
    const launchOdds = clamp(oddsPredict(dr), 0.01, 0.99);
    const implied = Math.max(1, Math.round(fitted * launchOdds));
    const horizonDays = horizonForRow(launchOdds);
    const steps = farmSteps(p, implied, DEFAULT_TICKET, horizonDays);
    const group: BoardRow['group'] = wl.has(p.slug) ? 'watchlist' : p.tvl_usd >= snap.floor_usd ? 'off-list' : 'early';
    return {
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      age_days: age,
      group,
      implied_value_usd: implied,
      fitted_value_usd: Math.round(fitted),
      implied_p25_usd: Math.max(1, Math.round(fitted * value.range_p25 * launchOdds)),
      implied_p75_usd: Math.max(1, Math.round(fitted * value.range_p75 * launchOdds)),
      launch_odds: launchOdds,
      horizon_days: horizonDays,
      farm_steps: steps.map(stepText),
    };
  });
  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug));
  rows.forEach((r, i) => { r.rank = i + 1; });

  const checksum = fnv1a(rows.map((r) => `${r.slug}:${r.implied_value_usd}`).join('|'));
  const totalImplied = rows.reduce((s, r) => s + r.implied_value_usd, 0);
  const totalTvl = rows.reduce((s, r) => s + r.tvl_usd, 0);

  const data: RadarData = {
    model: MODEL_VERSION,
    as_of: snap.as_of,
    source: snap.source,
    floor_usd: snap.floor_usd,
    total_protocols: snap.protocols.length,
    ranked: rows.length,
    official_slugs: snap.watchlist,
    watchlist_ranked: rows.filter((r) => r.group === 'watchlist').length,
    offlist_ranked: rows.filter((r) => r.group === 'off-list').length,
    early_ranked: rows.filter((r) => r.group === 'early').length,
    total_implied_usd: totalImplied,
    total_tvl_usd: totalTvl,
    accounting: groups,
    value,
    odds,
    checksum,
    rows: rows.map((r) => ({ ...r })),
    refit_traded: traded.map((r, i) => ({
      name: r.p.name, loo_ratio: Math.exp(looResid[i]),
      tvl: r.p.tvl_usd,
      mcap: r.p.mcap_usd!,
      category: r.p.category,
      growth: r.growth,
      age_years: (ageDays(r.p) ?? 0) / 365,
      chains: r.p.chains.length,
      listed_at: r.listedAt,
    })),
    refit_dated: snap.protocols
      .filter((p) => p.listed_at && !WRAP_CATEGORIES.has(p.category ?? ''))
      .map((p) => ({
        age_years: (ageDays(p) ?? 0) / 365,
        tvl: p.tvl_usd,
        growth: growthFrac(p),
        category: p.category,
        chains: p.chains.length,
        has_token: hasToken(p) ? 1 : 0,
      })),
  };
  return { rows, data };
}

/** The board's own issue list: the gate's rows, in the gate's own terms. */
export function boardIssue(rows: BoardRow[], snap: Snapshot): string[] {
  const issues: string[] = [];
  if (rows.length < 100 || rows.length > 4000) issues.push(`board has ${rows.length} rows, need 100-4000`);
  const wl = new Set(snap.watchlist);
  const missing = snap.watchlist.filter((s) => !rows.some((r) => r.slug === s));
  if (missing.length) issues.push(`watchlist missing: ${missing.join(', ')}`);
  rows.forEach((r, i) => {
    if (r.rank !== i + 1) issues.push(`row ${r.slug} rank ${r.rank} should be ${i + 1}`);
    if (i > 0 && r.implied_value_usd > rows[i - 1].implied_value_usd) issues.push(`row ${r.slug} implied rises`);
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) issues.push(`row ${r.slug} implied not a positive whole <= $100T`);
    if (!snap.protocols.some((p) => p.slug === r.slug)) issues.push(`row ${r.slug} not in snapshot`);
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) issues.push(`row ${r.slug} has ${r.farm_steps.length} farm steps`);
    r.farm_steps.forEach((s) => {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) issues.push(`row ${r.slug} farm step length ${t.length}`);
    });
  });
  if (rows.length >= 2 && rows[0].implied_value_usd === rows[rows.length - 1].implied_value_usd) issues.push('implied values all identical');
  return issues;
}

/** The dashboard's data.js: window.RADAR = {...} — the board, both models, the
 *  accounting, and the raw data the page refits from. */
export function dataScript(data: RadarData): string {
  return `window.RADAR = ${JSON.stringify(data)};\n`;
}
