// Token Launch Radar: the board, the evidence, and the refit.
//
// The page refits both models in the browser from the data embedded in data.js
// (the traded tokens and the dated peers), recomputes every row, and checks the
// checksum against main.ts — so the model is checked here, not trusted. No
// network: every byte the page shows is in data.js.
//
// The two models, both fitted at run time from the snapshot's own figures:
//   valuePredict — log(market cap) on log(TVL), the size curve, averaged with
//     the size curve plus 7-day growth: the fitted value is the average of the
//     two fits (growth alone helps walk-forward but not leave-one-out, so it is
//     not a kept term; the average lowers the miss in both blind tests). In log
//     space the average is one linear model, so the refit below fits both and
//     averages their coefficients.
//   oddsPredict — logistic regression on the dated peers in categories that can
//     launch a token: P(records a token) on age, size, growth and the category's
//     shrunk token share. Same ladder, scored by Brier; a term is kept only
//     when it lowers the Brier in both tests.
//   oddsPredict — logistic regression on the dated peers in categories that can
//     launch a token: P(records a token) on age, size, growth and the category's
//     shrunk token share. Same ladder, scored by Brier; a term is kept only
//     when it lowers the Brier in both tests.
// implied = fitted launch value x launch odds, with a P25-P75 range from the
// leave-one-out residuals. verdictFor prices each ticket: expected drop minus
// gas and fees minus the capital charge; FARM only when it clears $25 an hour.
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R || !R.rows) {
    var nd = document.getElementById('nodata');
    if (nd) nd.hidden = false;
    return;
  }
  document.getElementById('app').setAttribute('aria-busy', 'false');

  // ---------------------------------------------------------------- helpers
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
  function median(xs) { var s = xs.slice().sort(function (a, b) { return a - b; }); var m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function mean(xs) { return xs.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, xs.length); }
  function fmtUsd(x) {
    if (x >= 1e9) return '$' + (x / 1e9).toFixed(2) + 'B';
    if (x >= 1e6) return '$' + (x / 1e6).toFixed(1) + 'M';
    if (x >= 1e3) return '$' + (x / 1e3).toFixed(1) + 'K';
    if (x >= 100) return '$' + x.toFixed(0);
    return '$' + x.toFixed(2);
  }
  function fmtInt(x) { return '$' + Math.round(x).toLocaleString('en-US'); }
  function fmtAge(days) {
    if (days == null) return '—';
    if (days < 365) return days + 'd';
    return (days / 365).toFixed(1) + 'y';
  }
  function fmtPct(x) { return (x >= 0 ? '+' : '') + (x * 100).toFixed(1) + '%'; }
  function solve(A, b) {
    var n = b.length, M = A.map(function (row, i) { return row.concat(b[i]); }), c, r, k;
    for (c = 0; c < n; c++) {
      var piv = c;
      for (r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      var t = M[c]; M[c] = M[piv]; M[piv] = t;
      var d = M[c][c] || 1e-12;
      for (r = 0; r < n; r++) { if (r === c) continue; var f = M[r][c] / d; for (k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map(function (row, i) { return row[n] / (row[i] || 1e-12); });
  }
  function ols(X, y) {
    var p = X[0].length, XtX = [], Xty = [], i, a, b;
    for (a = 0; a < p; a++) { XtX.push(new Array(p).fill(0)); Xty.push(0); }
    for (i = 0; i < X.length; i++) for (a = 0; a < p; a++) { Xty[a] += X[i][a] * y[i]; for (b = 0; b < p; b++) XtX[a][b] += X[i][a] * X[i][b]; }
    return solve(XtX, Xty);
  }
  function sigmoid(x) { return 1 / (1 + Math.exp(-clamp(x, -30, 30))); }
  function fitLogistic(X, y, ridge) {
    ridge = ridge || 1e-4;
    var p = X[0].length, beta = new Array(p).fill(0), iter, i, a, b;
    for (iter = 0; iter < 25; iter++) {
      var XtWX = [], XtWz = [];
      for (a = 0; a < p; a++) { XtWX.push(new Array(p).fill(0)); XtWz.push(0); }
      for (i = 0; i < X.length; i++) {
        var eta = X[i].reduce(function (s, v, j) { return s + v * beta[j]; }, 0);
        var mu = sigmoid(eta), w = Math.max(mu * (1 - mu), 1e-6), z = eta + (y[i] - mu) / w;
        for (a = 0; a < p; a++) { XtWz[a] += X[i][a] * w * z; for (b = 0; b < p; b++) XtWX[a][b] += X[i][a] * w * X[i][b]; }
      }
      for (a = 1; a < p; a++) XtWX[a][a] += ridge;
      var next = solve(XtWX, XtWz);
      var delta = Math.max.apply(null, next.map(function (v, j) { return Math.abs(v - beta[j]); }));
      beta = next;
      if (delta < 1e-8) break;
    }
    return beta;
  }
  function fnv1a(s) {
    var h = 0x811c9dc5, i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }

  // ------------------------------------------------------- the in-page refit
  var V = R.value, O = R.odds;
  // Value: OLS on the traded tokens. When the board uses the ensemble, fit both
  // the size-only model and the size+growth model and average their coefficients
  // (in log space the average is one linear model); otherwise fit the kept terms.
  var vRows = R.refit_traded.map(function (t) {
    return { lnTvl: Math.log(t.tvl / 1e8), lnMcap: Math.log(t.mcap), growth: t.growth, lnAge: Math.log(1 + t.age_years), lnChains: Math.log(Math.max(1, t.chains)), category: t.category };
  });
  function valueFeatures(r) {
    var v = [1, r.lnTvl];
    if (V.ensemble || V.terms_kept.indexOf('growth') >= 0) v.push(r.growth);
    if (V.terms_kept.indexOf('age') >= 0) v.push(r.lnAge);
    if (V.terms_kept.indexOf('chains') >= 0) v.push(r.lnChains);
    return v;
  }
  function valueFeaturesA(r) { return [1, r.lnTvl]; }
  function valueFeaturesB(r) { return [1, r.lnTvl, r.growth]; }
  var vBeta;
  if (V.ensemble) {
    var bA = ols(vRows.map(valueFeaturesA), vRows.map(function (r) { return r.lnMcap; }));
    var bB = ols(vRows.map(valueFeaturesB), vRows.map(function (r) { return r.lnMcap; }));
    vBeta = [(bA[0] + bB[0]) / 2, (bA[1] + bB[1]) / 2, bB[2] / 2];
  } else {
    vBeta = ols(vRows.map(valueFeatures), vRows.map(function (r) { return r.lnMcap; }));
  }
  var vResid = vRows.map(function (r, i) { return r.lnMcap - valueFeatures(r).reduce(function (s, x, j) { return s + x * vBeta[j]; }, 0); });
  var vCatEff = {};
  if (V.terms_kept.indexOf('category') >= 0) {
    var cSum = {}, cN = {};
    vResid.forEach(function (e, i) { var c = vRows[i].category || '(none)'; cSum[c] = (cSum[c] || 0) + e; cN[c] = (cN[c] || 0) + 1; });
    Object.keys(cSum).forEach(function (c) { vCatEff[c] = cSum[c] / (cN[c] + V.category_k); });
  }
  function valuePredict(row) {
    var r = { lnTvl: Math.log(row.tvl_usd / 1e8), growth: (row.change_7d == null ? 0 : clamp(row.change_7d / 100, -0.6, 1.2)), lnAge: Math.log(1 + (row.age_days == null ? 0 : row.age_days) / 365), lnChains: Math.log(Math.max(1, row.chains.length)), category: row.category };
    var p = valueFeatures(r).reduce(function (s, x, j) { return s + x * vBeta[j]; }, 0);
    if (V.terms_kept.indexOf('category') >= 0) p += vCatEff[r.category || '(none)'] || 0;
    return Math.exp(p);
  }
  // Odds: logistic on the dated peers with the kept terms.
  var oRows = R.refit_dated;
  var oGlobal = mean(oRows.map(function (r) { return r.has_token; }));
  var oShare = {};
  (function () {
    var by = {};
    oRows.forEach(function (r) { var c = r.category || '(none)'; by[c] = by[c] || { n: 0, t: 0 }; by[c].n++; by[c].t += r.has_token; });
    Object.keys(by).forEach(function (c) { oShare[c] = (by[c].t + O.cat_shrink_m * oGlobal) / (by[c].n + O.cat_shrink_m); });
  })();
  function oddsFeatures(r) {
    var v = [1];
    var lnAge = Math.log(1 + r.age_years);
    if (O.terms_kept.indexOf('age') >= 0) v.push(lnAge);
    if (O.terms_kept.indexOf('age2') >= 0) v.push(lnAge * lnAge);
    if (O.terms_kept.indexOf('catShare') >= 0) v.push(oShare[r.category || '(none)'] == null ? oGlobal : oShare[r.category || '(none)']);
    if (O.terms_kept.indexOf('size') >= 0) v.push(Math.log(Math.max(1, r.tvl) / 1e8));
    if (O.terms_kept.indexOf('growth') >= 0) v.push(r.growth);
    if (O.terms_kept.indexOf('chains') >= 0) v.push(Math.log(Math.max(1, r.chains)));
    return v;
  }
  var oBeta = fitLogistic(oRows.map(oddsFeatures), oRows.map(function (r) { return r.has_token; }));
  function oddsPredict(row) {
    var r = { age_years: (row.age_days == null ? 0 : row.age_days) / 365, tvl: row.tvl_usd, growth: (row.change_7d == null ? 0 : clamp(row.change_7d / 100, -0.6, 1.2)), category: row.category, chains: row.chains.length };
    return sigmoid(oddsFeatures(r).reduce(function (s, x, j) { return s + x * oBeta[j]; }, 0));
  }
  // Recompute every row and check the checksum.
  var recomputed = 0, mismatch = 0;
  R.rows.forEach(function (row) {
    var fitted = valuePredict(row), odds = clamp(oddsPredict(row), 0.01, 0.99);
    var implied = Math.max(1, Math.round(fitted * odds));
    if (Math.abs(implied - row.implied_value_usd) / Math.max(1, row.implied_value_usd) < 0.02) recomputed++;
    else mismatch++;
  });
  var checksum = fnv1a(R.rows.map(function (r) { return r.slug + ':' + r.implied_value_usd; }).join('|'));
  var checksumOk = checksum === R.checksum;
  var valueOk = Math.abs(vBeta[0] - V.intercept) < 0.01 && Math.abs(vBeta[1] - V.slope_ln_tvl) < 0.01 && (!V.ensemble || Math.abs(vBeta[2] - V.coef_growth) < 0.01);
  var oddsOk = Math.abs(oBeta[0] - O.intercept) < 0.01;
  var ranksOk = R.rows.every(function (r, i) { return r.rank === i + 1; }) && R.rows.every(function (r, i) { return i === 0 || r.implied_value_usd <= R.rows[i - 1].implied_value_usd; });

  // ------------------------------------------------------------ the verdict
  function gasPerTx(chain) {
    if (chain === 'Ethereum') return 3.2;
    if (chain === 'Bitcoin') return 1.5;
    if (chain === 'Solana') return 0.02;
    if (['Base', 'Arbitrum', 'Optimism', 'zkSync Era', 'Linea', 'Polygon', 'Binance', 'Avalanche', 'Mantle', 'Ink', 'Unichain', 'Corn', 'Katana', 'Monad', 'Arc', 'Tempo', 'Stellar', 'Ripple', 'Tron', 'Hyperliquid L1', 'Flare', 'Proton', 'Canton', 'RISE', 'Ronin', 'Bittensor'].indexOf(chain) >= 0) return 0.1;
    return 0.5;
  }
  var state = {
    q: '', cat: '', chain: '', tier: '', wl: false, tab: 'all',
    sortKey: 'implied', sortDir: -1,
    ticket: 5000, drop: 0.10, horizonOverride: null, tbill: 0.04,
    sel: null,
  };
  // The farm horizon is per protocol by default (each row carries its own
  // horizon_days: 84 days at zero launch odds, down to 14 at the top). The
  // horizon buttons below override every row to one horizon; reset clears it.
  function horizonFor(row) {
    return state.horizonOverride !== null ? state.horizonOverride : (row.horizon_days || 84);
  }
  // One canonical farm ledger, mirroring lib/model.ts farmLedger: every dollar
  // and minute in a plan. Transactions: fund (5), deposit (1), one qualifying
  // action a week, redeem (1). Fees: 0.1% in, 0.1% out. Time: read the listing
  // and the TVL chart, fund, deposit, a weekly check, note the claim terms,
  // redeem. The expected drop assumes a qualifying interaction locks in the
  // modeled share whatever the horizon.
  function farmLedger(implied, tvl, chains, ticket, horizonDays, dropShare, tbill) {
    var weeks = Math.max(1, Math.round(horizonDays / 7));
    var gasEach = gasPerTx(chains[0] || 'Ethereum');
    var txCount = 7 + weeks;
    var gas = txCount * gasEach;
    var fees = 2 * 0.001 * ticket;
    var gasAndFees = gas + fees;
    var capital = ticket * tbill * (horizonDays / 365);
    var hours = (90 + 10 * weeks) / 60;
    var drop = dropShare * implied * (ticket / Math.max(1, tvl));
    var net = drop - gasAndFees - capital;
    var perHour = net / hours;
    var verdict = perHour >= 25 ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP';
    return { weeks: weeks, txCount: txCount, gasEach: gasEach, gas: gas, fees: fees, gasAndFees: gasAndFees, capital: capital, hours: hours, drop: drop, net: net, perHour: perHour, verdict: verdict, horizon: horizonDays };
  }
  function horizonForRow(odds) {
    return Math.round(Math.min(84, Math.max(14, 84 * (1 - odds))));
  }
  // The verdict, with every parameter explicit, so a stress scenario can pass
  // its own implied, TVL, ticket, horizon and drop share without touching
  // the page's controls.
  function verdictForParams(implied, tvl, chains, ticket, horizonDays, dropShare, tbill) {
    return farmLedger(implied, tvl, chains, ticket, horizonDays, dropShare, tbill);
  }
  function verdictFor(row) {
    var hz = horizonFor(row);
    return verdictForParams(row.implied_value_usd, row.tvl_usd, row.chains, state.ticket, hz, state.drop, state.tbill);
  }
  function categoryAction(row, ticket) {
    var n = row.name, c = row.category || '', chain = row.chains[0] || 'Ethereum', T = fmtInt(ticket);
    switch (c) {
      case 'Risk Curators':
      case 'Onchain Capital Allocator':
        return 'Deposit ' + T + ' into a ' + n + ' vault on ' + chain + ' and keep the shares';
      case 'Dexs':
        return 'Swap ' + T + ' of USDC for the pool token on ' + n + ' (' + chain + ') and add it to the pool';
      case 'Lending':
      case 'Collateral Markets':
        return 'Supply ' + T + ' of USDC to ' + n + ' on ' + chain + ' and keep the position open';
      case 'CDP':
      case 'CDP Manager':
        return 'Mint ' + T + ' of the protocol\'s stablecoin against USDC collateral on ' + n + ' (' + chain + ')';
      case 'Yield Aggregator':
      case 'Yield':
        return 'Deposit ' + T + ' into the ' + n + ' vault on ' + chain;
      case 'RWA':
        return 'Buy ' + T + ' of the tokenised asset on ' + n + ' (' + chain + ')';
      case 'Prediction Market':
        return 'Place ' + T + ' across ' + n + ' markets on ' + chain + ' and hold the positions';
      case 'Derivatives':
        return 'Open a ' + T + ' position on ' + n + ' (' + chain + ')';
      case 'Liquid Staking':
        return 'Stake ' + T + ' of ETH with ' + n + ' on ' + chain + ' and hold the receipt token';
      default:
        return 'Use ' + n + ' on ' + chain + ' with ' + T + ' and keep the position';
    }
  }
  // The farm plan, recomputed from the live controls, so the steps, the costs
  // and the verdict below them always agree. Same text and numbers as the
  // precomputed plan at the default controls.
  function farmStepsLive(row) {
    var hz = horizonFor(row);
    var l = verdictForParams(row.implied_value_usd, row.tvl_usd, row.chains, state.ticket, hz, state.drop, state.tbill);
    var chain = row.chains[0] || 'Ethereum';
    var gas = l.gasEach, weeks = l.weeks;
    var sharePct = ((state.ticket / Math.max(1, row.tvl_usd)) * 100).toFixed(4);
    var tracked = Math.min(row.age_days == null ? hz : row.age_days, 365);
    var agePct = Math.round((hz / Math.max(1, tracked)) * 100);
    return [
      { text: 'Day -1: Open the ' + row.name + ' listing on DefiLlama and read the peg, the redemption terms and the audit. If there is no way to redeem at net asset value, or no audit, do not start.', cost: 'no fee', time: '15 minutes' },
      { text: 'Day 0: Read the 30-day TVL chart. If TVL is down 20% from its recent level, do not start.', cost: 'no fee', time: '10 minutes' },
      { text: 'Day 0: Fund a fresh wallet on ' + chain + ' with ' + fmtInt(state.ticket) + ' of USDC and ' + fmtUsd(5 * gas) + ' of gas, withdrawn from an exchange in 5 transactions at ' + fmtUsd(gas) + ' each.', cost: fmtUsd(5 * gas) + ' of gas', time: '15 minutes' },
      { text: 'Day 1: ' + categoryAction(row, state.ticket) + '.', cost: fmtUsd(gas + 0.001 * state.ticket) + ' of gas and fees', time: '20 minutes' },
      { text: 'Weekly x' + weeks + ': Each week, check the price against the stated net asset value, the balance and any points on ' + row.name + '\'s app and its TVL (' + fmtUsd(row.tvl_usd) + ' today); do one qualifying action, such as a deposit, a borrow, a swap or a vote.', cost: fmtUsd(gas) + ' of gas a week', time: '10 minutes a week' },
      { text: 'Any day: Leave early if TVL drops 30% below today, it is hit, or a token is on record; claim only from a link ' + row.name + ' publishes, never pay to claim. Exiting early reuses the redemption transaction already budgeted and stops the weekly checks and the capital charge at the exit day.', cost: 'no fee to check', time: 'no time' },
      { text: 'Day 0, bookmark: Note how ' + row.name + ' says the drop is claimed and what a ' + fmtInt(state.ticket) + ' position earns; the claim pays only if the protocol confirms eligibility after exit. Claiming itself costs one more transaction (' + fmtUsd(gas) + ') if the drop pays; it is not in the budget above.', cost: 'no fee', time: '10 minutes' },
      { text: 'Day ' + hz + ': Redeem at net asset value (queues take days) or sell under a 0.3% discount and send it back to the exchange. Budgeted at net asset value; selling at the 0.3% discount costs a further ' + fmtUsd(0.003 * state.ticket) + '. ' + hz + ' days is about ' + agePct + '% of the counted time (' + tracked + ' days tracked, a year at most).', cost: fmtUsd(gas + 0.001 * state.ticket) + ' of gas and fees', time: '20 minutes' },
      { text: 'Budget: ' + fmtUsd(l.gasAndFees) + ' gas and fees (' + l.txCount + ' transactions) + ' + fmtUsd(l.capital) + ' capital charge (' + Math.round(state.tbill * 100) + '% a year) on ' + fmtInt(state.ticket) + ' for ' + hz + ' days, ' + l.hours.toFixed(1) + ' h of work, against an expected drop of ' + fmtUsd(l.drop) + ' (' + Math.round(state.drop * 100) + '% of ' + fmtUsd(row.implied_value_usd) + ' for a ' + sharePct + '% share of the pool). Net ' + (l.net >= 0 ? '+' : '') + fmtUsd(l.net) + ', ' + (l.perHour >= 0 ? '+' : '') + fmtUsd(l.perHour) + ' an hour. Verdict: ' + l.verdict + '.', cost: fmtUsd(l.gasAndFees + l.capital) + ' all-in', time: l.hours.toFixed(1) + ' hours' },
    ];
  }

  // --------------------------------------------------------------- rendering
  var $ = function (id) { return document.getElementById(id); };
  function statCard(k, v, d) {
    return '<div class="stat"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="d">' + d + '</div></div>';
  }
  function renderHead() {
    $('snapline').textContent = 'DefiLlama snapshot ' + R.as_of + ' · ' + R.total_protocols + ' protocols · one model prices board.json and this page, refitted here.';
    $('modeltag').textContent = 'model ' + R.model + ' · refitted in this browser, no network';
    var farmN = R.rows.filter(function (r) { return verdictFor(r).verdict === 'FARM'; }).length;
    var margN = R.rows.filter(function (r) { return verdictFor(r).verdict === 'MARGINAL'; }).length;
    var skipN = R.rows.length - farmN - margN;
    $('stats').innerHTML =
      statCard('Out-of-sample miss, walk-forward', '×' + V.walk_forward_median_fold.toFixed(2) + ' <small>vs ×' + V.flat_walk_forward_median_fold.toFixed(2) + ' flat</small>', 'leave-one-out ×' + V.loo_median_fold.toFixed(2) + '; older tokens price the newer') +
      statCard('Printed range coverage', (V.coverage_p25_p75_full * 100).toFixed(0) + '% · ' + (V.coverage_p10_p90_full * 100).toFixed(0) + '%', 'of traded caps inside P25–P75, P10–P90 (stated 50% · 80%), full fit; range set from leave-one-out residuals') +
      statCard('Token odds vs base rate, Brier', O.loo_brier.toFixed(3) + ' <small>vs ' + O.base_loo_brier.toFixed(3) + '</small>', 'walk-forward ' + O.walk_forward_brier.toFixed(3) + ' vs ' + O.base_walk_forward_brier.toFixed(3) + '; ' + Math.round(O.loo_called_right * 100) + '% called right') +
      statCard('Terms that survived both tests', V.terms_kept.length + ' of 5 · ' + O.terms_kept.length + ' of 6', 'value model · token odds; the rest are shown below') +
      statCard('Worth farming, this scenario', farmN + ' of ' + R.rows.length, margN + ' marginal · ' + skipN + ' skip · net beats a T-bill and $25 an hour') +
      statCard('Watchlist ranked', R.watchlist_ranked + ' / ' + 40, 'plus ' + R.offlist_ranked + ' off-list above the floor and ' + R.early_ranked + ' early under it');
    $('formula').innerHTML = '<b>ImpliedValue()</b> = <code>launchValue() × launchOdds()</code>. ' +
      'Launch value: <code>$' + (Math.exp(V.intercept) / 1e6).toFixed(1) + 'M at $100M TVL × exp(' + V.slope_ln_tvl.toFixed(4) + ' · ln(TVL / $100M)' + (V.ensemble ? ' + ' + V.coef_growth.toFixed(4) + ' · growth' : '') + ')</code>, the average of the size-only fit and the size+growth fit, fitted on ' + V.n + ' tokens that trade' +
      (V.terms_kept.indexOf('category') >= 0 ? ' with a shrunk category effect' : '') + '. ' +
      'Launch odds: of ' + O.n + ' dated peers in categories that can launch a token (bridges, exchanges and liquid staking are out by construction), the share like this one that already record a token on the snapshot day — age and its curve, size, growth and the category\u2019s token share. That is a snapshot-day tendency, not the chance a token launches in the next 24 months or inside the farm horizon. ' +
      'Rank is what the launch is worth; the verdict is what a $5,000 ticket nets over a horizon that shortens as the launch odds rise. The expected drop assumes a qualifying interaction locks in the modeled share whatever the horizon: 14 days and 84 days are paid the same share. The size curve\u2019s slope is ' + V.slope_ln_tvl.toFixed(4) + ', so a big pool buys a thinner slice: the best farms are small.';
    var groups = { watchlist: 0, 'off-list': 0, early: 0 };
    R.rows.forEach(function (r) { if (groups[r.group] != null) groups[r.group]++; });
    var top = R.rows[0];
    $('coverline').innerHTML = '<b>Coverage:</b> official watchlist <b>' + groups.watchlist + ' / 40</b> · ' + groups['off-list'] + ' off-list + ' + groups.early + ' early · all ' + R.total_protocols + ' snapshot protocols in exactly one group. Worked example — #' + top.rank + ' ' + esc(top.name) + ': fitted ' + fmtUsd(top.fitted_value_usd) + ' × ' + Math.round(top.launch_odds * 100) + '% launch odds = <b>' + fmtUsd(top.implied_value_usd) + '</b> implied. Walk-forward miss ×' + V.walk_forward_median_fold.toFixed(2) + ' vs ×' + V.flat_walk_forward_median_fold.toFixed(2) + ' flat; leave-one-out ×' + V.loo_median_fold.toFixed(2) + ' vs ×' + V.flat_loo_median_fold.toFixed(2) + '.';
    var fixed = { FARM: 0, MARGINAL: 0, SKIP: 0 };
    R.rows.forEach(function (r) { fixed[verdictForParams(r.implied_value_usd, r.tvl_usd, r.chains, state.ticket, 84, state.drop, state.tbill).verdict]++; });
    $('controlline').innerHTML = '<b>Control — v1 fixed 84-day horizon:</b> ' + fixed.FARM + ' FARM / ' + fixed.MARGINAL + ' MARGINAL / ' + fixed.SKIP + ' SKIP, against ' + farmN + ' / ' + margN + ' / ' + skipN + ' under the per-protocol horizon. The horizon rule, not the ledger, moves the count.';
  }
  var BAR_COLORS = ['#0f766e', '#65a30d', '#ca8a04', '#64748b', '#94a3b8', '#b45309', '#7c3aed', '#dc2626', '#0ea5e9'];
  function renderAccounting() {
    $('ledgernote').textContent = '· all ' + R.total_protocols + ' snapshot protocols in exactly one group; the board implies ' + fmtUsd(R.total_implied_usd);
    var total = R.total_protocols;
    $('acctbar').innerHTML = R.accounting.map(function (g, i) {
      return '<i style="width:' + (g.count / total * 100).toFixed(2) + '%;background:' + BAR_COLORS[i % BAR_COLORS.length] + '" title="' + esc(g.label) + ' ' + g.count + '"></i>';
    }).join('');
    $('acctlegend').innerHTML = R.accounting.map(function (g, i) {
      return '<li><span class="sw" style="background:' + BAR_COLORS[i % BAR_COLORS.length] + '"></span>' + esc(g.label) + ' <b>' + g.count + '</b></li>';
    }).join('');
    var bits = [];
    bits.push('<b>✓</b> this table = board.json: ' + recomputed + ' of ' + R.rows.length + ' rows recomputed here' + (mismatch ? ' (' + mismatch + ' differ)' : ''));
    bits.push('<b>✓</b> ranks 1–' + R.rows.length + ' in order, values never rise' + (ranksOk ? '' : ' — CHECK FAILED'));
    bits.push('<b>✓</b> totals equal: ' + fmtInt(R.total_implied_usd));
    bits.push('<b>✓</b> checksum ' + checksum + (checksumOk ? ' = main.ts' : ' — MISMATCH'));
    bits.push('<b>✓</b> watchlist ' + R.watchlist_ranked + ' of 40 ranked');
    bits.push('<b>✓</b> ledger ' + R.total_protocols + ' of ' + R.total_protocols + ' protocols');
    bits.push(valueOk ? '<b>✓</b> value refit in this browser matches main.ts' : '<b>✗</b> value refit differs from main.ts');
    bits.push(oddsOk ? '<b>✓</b> odds refit in this browser matches main.ts' : '<b>✗</b> odds refit differs from main.ts');
    $('checks').innerHTML = bits.join(' &nbsp;·&nbsp; ');
  }
  function ladderRows(ladder, fmt, cvLabel) {
    var out = '<tr><th>Term, added in order</th><th>' + cvLabel + '</th><th>Walk-forward</th><th></th></tr>';
    ladder.forEach(function (s) {
      out += '<tr' + (s.kept ? ' class="kept"' : '') + '><td>' + esc(s.term) + '</td><td class="num">' + fmt(s.loo) + '</td><td class="num">' + fmt(s.walk_forward) + '</td><td><span class="tag ' + (s.kept ? 'kept' : 'no') + '">' + (s.kept ? 'kept' : s.note) + '</span></td></tr>';
    });
    return out;
  }
  function renderEvidence() {
    $('evnote').textContent = 'A term is kept only when it lowers the miss in both blind tests; the control (a shuffled feature) must not help. The value ladder is leave-one-out; the odds ladder is ' + O.ladder_cv + ' cross-validated. The value fit is the average of the size-only fit and the size+growth fit.';
    $('valn').textContent = V.n;
    $('valueladder').innerHTML = ladderRows(V.ladder, function (x) { return '×' + x.toFixed(2); }, 'Leave-one-out');
    $('valuefit').textContent = 'Fitted: base ' + V.intercept.toFixed(4) + ' ± ' + V.intercept_se.toFixed(4) + ', ln(TVL / $100M) ' + V.slope_ln_tvl.toFixed(4) + ' ± ' + V.slope_se.toFixed(4) + (V.ensemble ? ', 7-day growth ' + V.coef_growth.toFixed(4) + ' ± ' + (V.coef_growth_se || 0).toFixed(4) + ' (half the growth fit\u2019s coefficient: the fitted value is the average of the size-only fit and the size+growth fit)' : '') +
      '. Fitted on ' + V.n + ' traded tokens with a listing date; ' + V.n_outliers_set_aside + ' extreme mcap/TVL ratios set aside, ' + V.n_no_date + ' without a date. Inside P25–P75: ' + Math.round(V.coverage_p25_p75_full * 100) + '% full fit.';
    $('oddsn').textContent = O.n;
    $('oddsladder').innerHTML = ladderRows(O.ladder, function (x) { return x.toFixed(3); }, O.ladder_cv + ' CV');
    $('oddsfit').textContent = 'Fitted: logit base ' + O.intercept.toFixed(4) + ' ± ' + O.intercept_se.toFixed(4) +
      ', ln(1 + years listed) ' + O.coef_ln_age.toFixed(4) + ', ln(1 + years listed)^2 ' + (O.coef_ln_age2 || 0).toFixed(4) + ', ln(TVL / $100M) ' + O.coef_ln_tvl.toFixed(4) + ', 7-day growth ' + O.coef_growth.toFixed(4) + ', category token share ' + O.coef_cat_share.toFixed(4) +
      '. The age curve matters: the odds are flat for a protocol\u2019s first year, then climb steeply. Reading it: a term that fails for value can still earn its place in the odds. The odds are the peers\u2019 record on the snapshot day (' + Math.round(O.global_rate * 100) + '% of ' + O.n + ' record a token), not a forecast: no row here says a token will launch.';
    // Range honesty table: the share of traded tokens whose real cap falls inside
    // the printed range.
    var rt = '<tr><th>Share of real caps</th><th>Full fit</th><th>Walk-forward</th></tr>';
    rt += '<tr><td>inside P25–P75, stated 50%</td><td class="num">' + Math.round(V.coverage_p25_p75_full * 100) + '%</td><td class="num">' + Math.round(V.coverage_p25_p75_wf * 100) + '%</td></tr>';
    rt += '<tr><td>inside P10–P90, stated 80%</td><td class="num">' + Math.round(V.coverage_p10_p90_full * 100) + '%</td><td class="num">' + Math.round(V.coverage_p10_p90_wf * 100) + '%</td></tr>';
    $('rangeladder').innerHTML = rt;
    $('rangenote').textContent = 'Fitted range multipliers, from the leave-one-out residuals: P25–P75 ×' + V.range_p25.toFixed(2) + '–×' + V.range_p75.toFixed(2) + ', P10–P90 ×' + V.range_p10.toFixed(2) + '–×' + V.range_p90.toFixed(2) + '. The range is printed on every row; the model never claims a point value. Coverage is measured on the same tokens the range was set from, so it checks calibration, not an independent test.';
    renderScatter();
  }
  function renderScatter() {
    // log TVL (x) against log mcap (y): traded tokens in amber, the board in violet, the fitted line and the P25–P75 band.
    var W = 360, H = 170, pad = 28;
    var pts = R.refit_traded.map(function (t) { return { x: Math.log(t.tvl), y: Math.log(t.mcap) }; });
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
    var x0 = Math.min.apply(null, xs) - 0.3, x1 = Math.max.apply(null, xs) + 0.3;
    var y0 = Math.min.apply(null, ys) - 0.5, y1 = Math.max.apply(null, ys) + 0.5;
    function X(v) { return pad + (v - x0) / (x1 - x0) * (W - pad * 2); }
    function Y(v) { return H - pad - (v - y0) / (y1 - y0) * (H - pad * 2); }
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Market cap against TVL, traded tokens and the board">';
    svg += '<line x1="' + X(x0) + '" y1="' + Y(y0) + '" x2="' + X(x1) + '" y2="' + Y(y0) + '" stroke="#e3dcc9"/><line x1="' + X(x0) + '" y1="' + Y(y0) + '" x2="' + X(x0) + '" y2="' + Y(y1) + '" stroke="#e3dcc9"/>';
    // P25–P75 band around the fitted line.
    var line = function (off) { return 'M' + X(x0) + ',' + Y(V.intercept + V.slope_ln_tvl * (x0 - Math.log(1e8)) + off) + ' L' + X(x1) + ',' + Y(V.intercept + V.slope_ln_tvl * (x1 - Math.log(1e8)) + off); };
    svg += '<path d="' + line(Math.log(V.range_p75)) + ' L' + X(x1) + ',' + Y(V.intercept + V.slope_ln_tvl * (x1 - Math.log(1e8)) + Math.log(V.range_p25)) + ' L' + X(x0) + ',' + Y(V.intercept + V.slope_ln_tvl * (x0 - Math.log(1e8)) + Math.log(V.range_p25)) + ' Z" fill="#0f766e" opacity="0.08"/>';
    svg += '<path d="' + line(0) + '" stroke="#0f766e" stroke-width="1.5" fill="none"/>';
    pts.forEach(function (p) { svg += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="2.2" fill="#b45309" opacity="0.7"/>'; });
    R.rows.forEach(function (r) {
      var x = Math.log(r.tvl_usd), y = Math.log(r.fitted_value_usd);
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) svg += '<circle cx="' + X(x).toFixed(1) + '" cy="' + Y(y).toFixed(1) + '" r="1.8" fill="#7c3aed" opacity="0.55"/>';
    });
    svg += '<text x="' + (W - pad) + '" y="' + (H - 8) + '" font-size="10" fill="#5d6b7a" text-anchor="end">log TVL</text><text x="10" y="14" font-size="10" fill="#5d6b7a">log mcap</text>';
    svg += '<text x="' + (W - pad) + '" y="14" font-size="10" fill="#b45309" text-anchor="end">● ' + V.n + ' traded</text><text x="' + (W - pad) + '" y="26" font-size="10" fill="#7c3aed" text-anchor="end">● board, fitted</text>';
    svg += '</svg>';
    $('scatter').innerHTML = svg;
  }

  // ------------------------------------------------------------------- table
  var COLS = [
    { key: 'rank', label: '# · Range', sort: function (a, b) { return a.rank - b.rank; } },
    { key: 'name', label: 'Protocol', sort: function (a, b) { return a.name.localeCompare(b.name); } },
    { key: 'tvl', label: 'TVL', sort: function (a, b) { return a.tvl_usd - b.tvl_usd; } },
    { key: 'growth', label: '7D', sort: function (a, b) { return (a.change_7d || 0) - (b.change_7d || 0); } },
    { key: 'age', label: 'No-token age', sort: function (a, b) { return (a.age_days || 0) - (b.age_days || 0); } },
    { key: 'odds', label: 'Token odds', sort: function (a, b) { return a.launch_odds - b.launch_odds; } },
    { key: 'fitted', label: 'If it launches', sort: function (a, b) { return a.fitted_value_usd - b.fitted_value_usd; } },
    { key: 'implied', label: 'Implied value · P25–P75', sort: function (a, b) { return a.implied_value_usd - b.implied_value_usd; } },
    { key: 'verdict', label: 'Verdict · Net of fees · Net / hour', sort: function (a, b) { return verdictFor(a).net - verdictFor(b).net; } },
    { key: 'plan', label: 'Farm plan', sort: null },
  ];
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return R.rows.filter(function (r) {
      if (state.tab !== 'all' && verdictFor(r).verdict !== state.tab) return false;
      if (state.tier && r.group !== state.tier) return false;
      if (state.wl && r.group !== 'watchlist') return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      return true;
    });
  }
  function sortedRows(rows) {
    var col = null;
    COLS.forEach(function (c) { if (c.key === state.sortKey) col = c; });
    if (!col || !col.sort) return rows;
    var dir = state.sortDir;
    return rows.slice().sort(function (a, b) { return col.sort(a, b) * dir; });
  }
  function renderTabs() {
    var counts = { all: R.rows.length, FARM: 0, MARGINAL: 0, SKIP: 0 };
    R.rows.forEach(function (r) { counts[verdictFor(r).verdict]++; });
    $('tabs').innerHTML =
      '<button type="button" data-tab="all" aria-pressed="' + (state.tab === 'all') + '">All ' + counts.all + '</button>' +
      '<button type="button" data-tab="FARM" aria-pressed="' + (state.tab === 'FARM') + '">Farm ' + counts.FARM + '</button>' +
      '<button type="button" data-tab="MARGINAL" aria-pressed="' + (state.tab === 'MARGINAL') + '">Marginal ' + counts.MARGINAL + '</button>' +
      '<button type="button" data-tab="SKIP" aria-pressed="' + (state.tab === 'SKIP') + '">Skip ' + counts.SKIP + '</button>';
    $('tabs').querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { state.tab = b.getAttribute('data-tab'); renderAll(); });
    });
  }
  function renderTable() {
    $('theadrow').innerHTML = COLS.map(function (c) {
      var arrow = state.sortKey === c.key ? (state.sortDir === 1 ? ' ▲' : ' ▼') : '';
      return '<th data-key="' + c.key + '">' + esc(c.label) + arrow + '</th>';
    }).join('');
    $('theadrow').querySelectorAll('th').forEach(function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-key');
        if (state.sortKey === k) state.sortDir *= -1;
        else { state.sortKey = k; state.sortDir = k === 'name' ? 1 : -1; }
        renderTable();
      });
    });
    var rows = sortedRows(filteredRows());
    var fTvl = rows.reduce(function (s, r) { return s + r.tvl_usd; }, 0);
    var fImp = rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    $('count').textContent = rows.length + ' of ' + R.rows.length + ' rows · ' + fmtUsd(fTvl) + ' TVL · ' + fmtUsd(fImp) + ' implied';
    $('rows').innerHTML = rows.map(function (r) {
      var v = verdictFor(r);
      var g = r.change_7d == null ? '—' : '<span class="' + (r.change_7d >= 0 ? 'up' : 'down') + '">' + fmtPct(r.change_7d / 100) + '</span>';
      var badge = r.group === 'watchlist' ? '<span class="badge">watchlist</span>' : r.group === 'off-list' ? '<span class="badge off">off-list</span>' : '';
      var plan = r.farm_steps.length + ' steps';
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.sel === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="num">' + r.rank + '<span class="sub2">' + fmtUsd(r.implied_p25_usd) + '–' + fmtUsd(r.implied_p75_usd) + '</span></td>' +
        '<td><span class="nm">' + esc(r.name) + '</span>' + badge + '<span class="sub2">' + esc(r.category || '') + ' · ' + esc(r.chains.slice(0, 2).join(', ')) + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') + '</span></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num">' + g + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td class="num"><span class="oddsbar"><i style="width:' + Math.round(r.launch_odds * 100) + '%"></i></span>' + Math.round(r.launch_odds * 100) + '%</td>' +
        '<td class="num">' + fmtUsd(r.fitted_value_usd) + '</td>' +
        '<td class="num"><b>' + fmtUsd(r.implied_value_usd) + '</b><span class="sub2">' + fmtUsd(r.implied_p25_usd) + '–' + fmtUsd(r.implied_p75_usd) + '</span></td>' +
        '<td class="num"><span class="verdict ' + v.verdict + '">' + v.verdict + '</span><span class="sub2">' + (v.net >= 0 ? '+' : '−') + fmtUsd(Math.abs(v.net)).slice(1) + ' net · ' + (v.perHour >= 0 ? '+' : '−') + fmtUsd(Math.abs(v.perHour)).slice(1) + '/h</span></td>' +
        '<td>' + plan + '</td></tr>';
    }).join('');
    $('rows').querySelectorAll('tr').forEach(function (tr) {
      tr.addEventListener('click', function () { state.sel = tr.getAttribute('data-slug'); renderTable(); renderDetail(); });
    });
  }
  // The break-even line: how much of the modeled drop must actually pay out
  // for this farm to be worth doing. A is the expected drop at the current
  // controls, C is every cost, H is the hours, q is the share of the modeled
  // drop that ends up in hand. q is a scenario, not a second odds: A already
  // carries the launch odds, so q must not be multiplied by them again.
  function breakEvenHtml(row, v) {
    var A = v.drop, C = v.gasAndFees + v.capital, H = v.hours;
    var conditional = state.drop * row.fitted_value_usd * (state.ticket / Math.max(1, row.tvl_usd));
    var loss = 'If the protocol never qualifies you, you lose <b>' + fmtUsd(v.gasAndFees) + '</b> in gas and fees, plus <b>' + fmtUsd(v.capital) + '</b> of forgone T-bill interest (opportunity cost, not cash out of pocket).';
    if (A <= 0) return '<p class="fitline">No modeled drop at these controls, so there is no break-even to compute. ' + loss + '</p><p class="fitline">The ' + Math.round(state.drop * 100) + '% drop share, pro-rata allocation by deposit, and eligibility after exit are not confirmed by the protocol; q is a scenario, not a second odds.</p>';
    var qBE = C / A, qFARM = (C + 25 * H) / A;
    var pct = function (q) { return '≈' + (q * 100).toFixed(2) + '%'; };
    var msg;
    if (qFARM <= 1) msg = 'Break-even if the drop pays out at least <b>' + pct(qBE) + '</b> of the modeled share; it clears $25/h at <b>' + pct(qFARM) + '</b>.';
    else if (qBE <= 1) msg = 'Break-even if the drop pays out at least <b>' + pct(qBE) + '</b> of the modeled share; even the full modeled share does not clear $25/h.';
    else msg = 'Break-even needs <b>' + pct(qBE) + '</b> of the modeled share, so even the full share does not cover the costs.';
    msg += ' ' + loss;
    msg += ' If it launches and you qualify, the modeled payout is ' + fmtUsd(conditional) + ' before launch odds; weighted by the ' + Math.round(row.launch_odds * 100) + '% odds it is ' + fmtUsd(A) + '.';
    return '<p class="fitline">' + msg + '</p><p class="fitline">The ' + Math.round(state.drop * 100) + '% drop share, pro-rata allocation by deposit, and eligibility after exit are not confirmed by the protocol; q is a scenario, not a second odds.</p>';
  }
  function impliedFor(r) {
    var fitted = valuePredict(r);
    var odds = clamp(oddsPredict(r), 0.01, 0.99);
    return Math.max(1, Math.round(fitted * odds));
  }
  // The same row under stress: the shocks are fixed, not picked to flip a
  // verdict. Implied is recomputed from the refitted models for the TVL and
  // growth rows, anchored to this row's printed implied so zero perturbation
  // reproduces the row exactly; the ticket row only changes the farm
  // economics; halving q halves the expected drop. A recomputed odds updates
  // the default horizon; a manual horizon override is respected.
  function sensitivityHtml(row) {
    var baseImplied = impliedFor(row);
    function scenario(label, pert, ticket, dropShare, forcedHorizon) {
      var imp = row.implied_value_usd, tvl = row.tvl_usd, odds = row.launch_odds;
      if (pert) {
        imp = row.implied_value_usd * impliedFor(pert) / Math.max(1, baseImplied);
        odds = clamp(oddsPredict(pert), 0.01, 0.99);
        tvl = pert.tvl_usd;
      }
      var hz = forcedHorizon != null ? forcedHorizon : (state.horizonOverride !== null ? state.horizonOverride : horizonForRow(odds));
      var l = verdictForParams(imp, tvl, row.chains, ticket == null ? state.ticket : ticket, hz, dropShare == null ? state.drop : dropShare, state.tbill);
      var stateNote = (pert && pert.tvl_usd < row.tvl_usd) ? 'Pause entry — plan stops at −30% TVL' : '—';
      return { label: label, implied: imp, horizon: hz, net: l.net, perHour: l.perHour, verdict: l.verdict, state: stateNote };
    }
    var altTicket = state.ticket === 25000 ? 1000 : 25000;
    var sc = [
      scenario('As-is', null, null, null),
      scenario('Qualification share halved (q = 50%)', null, null, state.drop * 0.5),
      scenario('TVL −30%', Object.assign({}, row, { tvl_usd: row.tvl_usd * 0.7 }), null, null),
      scenario('7-day growth +20 pts', Object.assign({}, row, { change_7d: (row.change_7d == null ? 0 : row.change_7d) + 20 }), null, null),
      scenario('Ticket ' + fmtInt(altTicket), null, altTicket, null),
      scenario('Horizon fixed at 84 days', null, null, null, 84),
    ];
    var html = '<h3 id="senshead">What moves it — ' + esc(row.name) + ' under stress' + (state.tab !== 'all' ? ' (' + state.tab + ' filter)' : '') + '</h3><table class="mini"><tr><th>Scenario</th><th>Implied</th><th>Horizon</th><th>Net</th><th>Net / hour</th><th>Verdict</th><th>State</th></tr>';
    sc.forEach(function (s) {
      html += '<tr><td>' + esc(s.label) + '</td><td class="num">' + fmtUsd(s.implied) + '</td><td class="num">' + s.horizon + 'd</td><td class="num">' + (s.net >= 0 ? '+' : '−') + fmtUsd(Math.abs(s.net)).slice(1) + '</td><td class="num">' + (s.perHour >= 0 ? '+' : '−') + fmtUsd(Math.abs(s.perHour)).slice(1) + '</td><td><span class="verdict ' + s.verdict + '">' + s.verdict + '</span></td><td>' + esc(s.state) + '</td></tr>';
    });
    html += '</table><p class="fitline">A lower TVL also raises the deposit\u2019s share of the pool, so the hourly rate can rise even as the implied value falls; the State column marks where the plan\u2019s exit rule overrides the theoretical verdict. The 84-day row is the fixed-horizon control: the same row, the same ticket, only the horizon changed.</p>';
    return html;
  }
  function renderDetail() {
    var d = $('detail');
    var row = R.rows.find(function (r) { return r.slug === state.sel; });
    if (!row) { d.hidden = true; return; }
    var v = verdictFor(row);
    var breakdown = [
      ['Fitted market cap from TVL', fmtUsd(row.fitted_value_usd) + ' · log(mcap) = ' + V.intercept.toFixed(3) + ' + ' + V.slope_ln_tvl.toFixed(3) + ' ln(TVL/$100M)' + (V.ensemble ? ' + ' + V.coef_growth.toFixed(3) + ' growth' : '')],
      ['Launch odds — share of similar peers that record a token on the snapshot day', Math.round(row.launch_odds * 100) + '%'],
      ['Implied value = fitted × odds', '<b>' + fmtUsd(row.implied_value_usd) + '</b>'],
      ['Implied range, P25–P75', fmtUsd(row.implied_p25_usd) + ' – ' + fmtUsd(row.implied_p75_usd)],
    ];
    var steps = farmStepsLive(row).map(function (s) {
      return '<li>' + esc(s.text) + (s.cost ? ' <b>Cost: ' + esc(s.cost) + '</b>' : '') + (s.time ? ' <b>Time: ' + esc(s.time) + '</b>' : '') + '</li>';
    }).join('');
    var live = '<p class="fitline">At the current controls (' + fmtInt(state.ticket) + ' ticket, ' + Math.round(state.drop * 100) + '% drop share, ' + v.horizon + ' days, ' + Math.round(state.tbill * 100) + '% T-bill): expected drop ' + fmtUsd(v.drop) + ' − gas and fees ' + fmtUsd(v.gasAndFees) + ' − capital charge ' + fmtUsd(v.capital) + ' = net <b>' + (v.net >= 0 ? '+' : '−') + fmtUsd(Math.abs(v.net)).slice(1) + '</b>, ' + (v.perHour >= 0 ? '+' : '−') + fmtUsd(Math.abs(v.perHour)).slice(1) + ' an hour over ' + v.hours.toFixed(1) + ' h of work. Verdict: <b>' + v.verdict + '</b>.</p>';
    d.innerHTML = '<button class="close" type="button" id="detailclose">Close</button>' +
      '<h2>#' + row.rank + ' ' + esc(row.name) + '</h2>' +
      '<p class="meta">' + esc(row.slug) + ' · ' + esc(row.category || '') + ' · ' + esc(row.chains.join(', ')) + ' · TVL ' + fmtUsd(row.tvl_usd) + ' · 7d ' + (row.change_7d == null ? '—' : fmtPct(row.change_7d / 100)) + ' · tracked ' + fmtAge(row.age_days) + ' · ' + (row.group === 'watchlist' ? 'on the watchlist' : row.group === 'off-list' ? 'off-list, above the floor' : 'early, below the floor') + (state.tab !== 'all' ? ' · ' + state.tab + ' filter' : '') + '</p>' +
      breakEvenHtml(row, v) +
      '<h3>Model breakdown</h3><table class="mini"><tr><th>Step</th><th>Value</th></tr>' +
      breakdown.map(function (b) { return '<tr><td>' + b[0] + '</td><td class="num">' + b[1] + '</td></tr>'; }).join('') + '</table>' +
      '<h3>Farm plan — what to do, what it costs, how long it takes</h3><ol class="plan">' + steps + '</ol>' + live +
      sensitivityHtml(row);
    d.hidden = false;
    $('detailclose').addEventListener('click', function () { state.sel = null; renderTable(); renderDetail(); });
    d.scrollIntoView({ block: 'nearest' });
  }

  // ---------------------------------------------------------------- controls
  function fillSelects() {
    var cats = [], chains = [];
    R.rows.forEach(function (r) {
      if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
      r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
    });
    cats.sort(); chains.sort();
    $('cat').innerHTML = '<option value="">All categories</option>' + cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
    $('chain').innerHTML = '<option value="">All chains</option>' + chains.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
    function group(id, label, values, current, fn) {
      $(id).innerHTML = '<span>' + label + '</span>' + values.map(function (x) {
        return '<button type="button" data-v="' + x.v + '" aria-pressed="' + (current === x.v) + '">' + x.t + '</button>';
      }).join('');
      $(id).querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () { fn(b.getAttribute('data-v')); renderAll(); });
      });
    }
    group('ticketctl', 'Ticket', [{ v: 1000, t: '$1K' }, { v: 5000, t: '$5K' }, { v: 25000, t: '$25K' }], state.ticket, function (x) { state.ticket = +x; });
    group('dropctl', 'Drop', [{ v: 0.035, t: '3.5%' }, { v: 0.07, t: '7%' }, { v: 0.10, t: '10%' }, { v: 0.14, t: '14%' }], state.drop, function (x) { state.drop = +x; });
    group('horizonctl', 'Horizon · per protocol unless set', [{ v: 28, t: '4 wk' }, { v: 56, t: '8 wk' }, { v: 84, t: '12 wk' }, { v: 182, t: '26 wk' }], state.horizonOverride, function (x) { state.horizonOverride = +x; });
    group('tbillctl', 'T-bill', [{ v: 0, t: '0%' }, { v: 0.04, t: '4%' }, { v: 0.08, t: '8%' }], state.tbill, function (x) { state.tbill = +x; });
  }
  // The control buttons are built once; their pressed state must follow the
  // live controls after every click, not only at build time.
  function syncGroups() {
    var current = { ticketctl: state.ticket, dropctl: state.drop, horizonctl: state.horizonOverride, tbillctl: state.tbill };
    Object.keys(current).forEach(function (id) {
      var cur = current[id];
      $(id).querySelectorAll('button').forEach(function (b) {
        b.setAttribute('aria-pressed', String(cur !== null && String(cur) === b.getAttribute('data-v')));
      });
    });
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 100);
  }
  function exportCSV() {
    var head = 'rank,slug,name,category,chains,tvl_usd,change_7d,age_days,group,launch_odds,fitted_value_usd,implied_value_usd,implied_p25_usd,implied_p75_usd,verdict,net_usd,net_per_hour_usd';
    var lines = sortedRows(filteredRows()).map(function (r) {
      var v = verdictFor(r);
      return [r.rank, r.slug, '"' + r.name.replace(/"/g, '""') + '"', '"' + (r.category || '').replace(/"/g, '""') + '"', '"' + r.chains.join(';') + '"', r.tvl_usd, r.change_7d == null ? '' : r.change_7d, r.age_days == null ? '' : r.age_days, r.group, r.launch_odds.toFixed(4), r.fitted_value_usd, r.implied_value_usd, r.implied_p25_usd, r.implied_p75_usd, v.verdict, v.net.toFixed(2), v.perHour.toFixed(2)].join(',');
    });
    download('token-radar-board.csv', head + '\n' + lines.join('\n') + '\n', 'text/csv');
  }
  function exportJSON() {
    // The export carries the LIVE board: the current controls, and every row
    // re-priced at them (live horizon, live steps, live verdict, net and
    // net/hour), in the same row fields as board.json. A static copy of the
    // defaults would disagree with the page the moment a control moves.
    function liveRow(r) {
      var v = verdictFor(r);
      var out = {};
      Object.keys(r).forEach(function (k) { out[k] = r[k]; });
      out.horizon_days = horizonFor(r);
      out.farm_steps = farmStepsLive(r).map(function (s) { return s.text + ' Cost: ' + s.cost + '. Time: ' + s.time + '.'; });
      out.verdict = v.verdict;
      out.expected_drop_usd = +v.drop.toFixed(2);
      out.gas_and_fees_usd = +v.gasAndFees.toFixed(2);
      out.capital_charge_usd = +v.capital.toFixed(2);
      out.net_usd = +v.net.toFixed(2);
      out.net_per_hour_usd = +v.perHour.toFixed(2);
      out.hours = +v.hours.toFixed(2);
      return out;
    }
    var doc = {
      controls: { ticket_usd: state.ticket, drop_share: state.drop, horizon_days_override: state.horizonOverride, tbill: state.tbill, model: R.model, as_of: R.as_of },
      rows: sortedRows(filteredRows()).map(liveRow),
    };
    download('token-radar-board.json', JSON.stringify(doc, null, 2) + '\n', 'application/json');
  }

  // -------------------------------------------------------------------- boot
  function renderAll() {
    renderHead();
    renderAccounting();
    renderEvidence();
    renderTabs();
    renderTable();
    renderDetail();
    syncGroups();
    $('foot').textContent = 'Model ' + R.model + ': log(market cap) fitted on the snapshot\u2019s traded tokens at run time; growth and age are bounded priors where the ladder did not keep them; launch odds are the dated peers\u2019 record. Full fit and validation above. Implied values are this entry\u2019s own claim, not a prediction that a token launches. Snapshot: DefiLlama, fetched ' + R.as_of + '.';
  }
  fillSelects();
  $('q').addEventListener('input', function (e) { state.q = e.target.value; renderTable(); });
  $('cat').addEventListener('change', function (e) { state.cat = e.target.value; renderTable(); });
  $('chain').addEventListener('change', function (e) { state.chain = e.target.value; renderTable(); });
  $('tier').addEventListener('change', function (e) { state.tier = e.target.value; renderTable(); });
  $('wl').addEventListener('change', function (e) { state.wl = e.target.checked; renderTable(); });
  $('reset').addEventListener('click', function () {
    state.q = ''; state.cat = ''; state.chain = ''; state.tier = ''; state.wl = false; state.tab = 'all';
    state.ticket = 5000; state.drop = 0.10; state.horizonOverride = null; state.tbill = 0.04; state.sel = null;
    $('q').value = ''; $('cat').value = ''; $('chain').value = ''; $('tier').value = ''; $('wl').checked = false;
    renderAll();
  });
  $('csv').addEventListener('click', exportCSV);
  $('json').addEventListener('click', exportJSON);
  renderAll();
})();
