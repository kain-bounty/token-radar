// Offline browser refit from the sealed snapshot in data.js.
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R || !R.rows) {
    var nd = document.getElementById('nodata');
    if (nd) nd.hidden = false;
    return;
  }
  document.getElementById('app').setAttribute('aria-busy', 'false');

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
  function cash(x) { return (x < 0 ? '−$' : '$') + Math.abs(x).toFixed(2); }
  function signed(x) { return (x < 0 ? '' : '+') + cash(x); }
  function percent(x) { return Number((x * 100).toFixed(1)) + '%'; }
  function fmtInt(x) { return '$' + Math.round(x).toLocaleString('en-US'); }
  function fmtAge(days) {
    if (days == null) return 'listing date unavailable';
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

  var V = R.value, O = R.odds;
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
  const values = R.rows.map(impliedFor);
  const exact = R.rows.filter((r, i) => r.implied_value_usd === values[i]).length;
  const sum = values.reduce((a, b) => a + b, 0);
  const printedSum = R.rows.reduce((a, r) => a + r.implied_value_usd, 0);
  const digest = nums => fnv1a(R.rows.map((r,i) => r.slug + ':' + nums[i]).join('|'));
  const checksum = digest(values);
  const sameSet = (a,b) => a.size === b.size && [...a].every(x => b.has(x));
  const official = new Set(R.official_slugs);
  const rankedGroup = group => new Set(R.rows.filter(r => r.group === group).map(r => r.slug));
  const observed = rankedGroup('watchlist');
  const missing = [...official].filter(slug => !observed.has(slug)).length;
  const duplicates = R.rows.length - new Set(R.rows.map(r => r.slug)).size;
  const bucketSlugs = R.accounting.flatMap(g => g.slugs);
  const groupKeys = {'ranked-watchlist':'watchlist','ranked-offlist':'off-list','ranked-early':'early'};
  const ledgerOk = new Set(bucketSlugs).size === R.total_protocols && bucketSlugs.length === R.total_protocols &&
    R.accounting.every(g => g.count === g.slugs.length && (!groupKeys[g.key] || sameSet(new Set(g.slugs), rankedGroup(groupKeys[g.key]))));
  const ranksOk = R.rows.length === R.ranked && !duplicates && R.rows.every((r,i) => r.rank === i+1 && (!i || values[i] <= values[i-1]));
  const coefOk = (a,b) => a.length === b.length && a.every((x,i) => Math.abs(x-b[i]) < 1e-8);
  const oddsFields = {age:'coef_ln_age',age2:'coef_ln_age2',catShare:'coef_cat_share',size:'coef_ln_tvl',growth:'coef_growth',chains:'coef_ln_chains'};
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
    sel: null, mode: 'full',
  };
  function horizonFor(row) {
    return state.horizonOverride !== null ? state.horizonOverride : (row.horizon_days || 84);
  }
  function farmLedger(implied, tvl, chains, ticket, horizonDays, dropShare, tbill, mode, quote) {
    const [tx,fee,capitalDays,minutes] = quote || [0,0,0,0];
    var weeks = Math.max(1, Math.round(horizonDays / 7));
    var gasEach = gasPerTx(chains[0] || 'Ethereum');
    var txCount = 7 + weeks + tx;
    var gas = txCount * gasEach;
    var fees = 2 * 0.001 * ticket + fee;
    var gasAndFees = gas + fees;
    var capital = (ticket*horizonDays + capitalDays)*tbill/365;
    var hours = (90 + 10 * weeks + minutes) / 60;
    var drop = (mode === 'linear' ? Math.min(1,horizonDays/84) : 1) * dropShare * implied * (ticket / Math.max(1, tvl));
    var net = drop - gasAndFees - capital;
    var perHour = net / hours;
    var verdict = perHour >= 25 ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP';
    return { weeks: weeks, txCount: txCount, gasEach: gasEach, gas: gas, fees: fees, gasAndFees: gasAndFees, capital: capital, hours: hours, drop: drop, net: net, perHour: perHour, verdict: verdict, horizon: horizonDays };
  }
  function horizonForRow(odds) {
    return Math.round(Math.min(84, Math.max(14, 84 * (1 - odds))));
  }
  const quotes = new Map();
  function quoteKey(row, mode = state.mode) {
    return [row.slug,state.ticket,state.drop,state.horizonOverride,state.tbill,mode].join('|');
  }
  function verdictFor(row, days = horizonFor(row), share = state.drop, mode = state.mode, ticket = state.ticket) {
    const active = days === horizonFor(row) && share === state.drop && ticket === state.ticket;
    const quote = active ? quotes.get(quoteKey(row,mode)) : null;
    return farmLedger(row.implied_value_usd,row.tvl_usd,row.chains,ticket,days,share,state.tbill,mode,quote);
  }
  function categoryAction(row, ticket) {
    var n = row.name, c = row.category || '', chain = row.chains[0] || 'Ethereum', T = fmtInt(ticket);
    switch (c) {
      case 'Risk Curators':
      case 'Onchain Capital Allocator':
        return 'Deposit ' + T + ' into a ' + n + ' vault on ' + chain + ' and keep the shares';
      case 'Dexs':
        return 'Confirm pool, asset pair, qualifying receipt and a size-matched withdrawal quote before funding ' + n;
      case 'Lending':
      case 'Collateral Markets':
        return 'Supply ' + T + ' of USDC to ' + n + ' on ' + chain + ' and keep the position open';
      case 'CDP':
      case 'CDP Manager':
        return 'Lock ' + T + ' of verified collateral on ' + n + ' (' + chain + '); mint within its collateral limit';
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
        return 'Verify the market, accepted asset, qualifying receipt and executable exit for ' + n + ' before funding';
    }
  }
  function farmStepsLive(row) {
    var hz = horizonFor(row);
    var l = verdictFor(row);
    var chain = row.chains[0] || 'Ethereum';
    var gas = l.gasEach, weeks = l.weeks;
    var sharePct = ((state.ticket / Math.max(1, row.tvl_usd)) * 100).toFixed(4);
    const {ticket, drop: dropShare, tbill} = state;
    const cdp = ['CDP','CDP Manager'].includes(row.category);
    return [
      {
        text: `Day −1: ${cdp ? 'Verify eligible collateral, minimum collateral ratio, maximum mint, required debt repayment and collateral redemption. Stop if any prerequisite fails.' : 'Verify access, audit, qualifying action and exit terms. Stop if any is unavailable.'}`,
        cost: 'no fee',
        time: '15 minutes',
      },
      {
        text: `Day 0: Check the 30-day TVL chart. User risk scenario: pause after a 20% drawdown.`,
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
        text: `Day 1: ${categoryAction(row, ticket)}. Budget assumes one entry transaction; price any separate approval, swap or mint before entry.`,
        cost: `${fmtUsd(gas + 0.001 * ticket)} of gas and fees`,
        time: '20 minutes',
      },
      {
        text: `Weekly x${weeks}: Check balance, eligibility and TVL on ${row.name}; take one qualifying action. ${cdp ? 'Check collateral ratio and accrued debt.' : 'Record the receipt.'}`,
        cost: `${fmtUsd(gas)} of gas a week`,
        time: '10 minutes a week',
      },
      {
        text: `While held: Review exit after a 30% TVL fall, exploit or recorded token. Early exit uses the redemption budget and ends future checks.`,
        cost: 'no fee to check',
        time: 'no time',
      },
      {
        text: `Day ${hz}: ${cdp ? 'Repay debt to release collateral. Quote any interest separately and verify that repayment and redemption can be batched.' : 'Redeem or close the position.'} Budget ends in the wallet after one exit transaction. Each extra transaction adds ${fmtUsd(gas)}; a 0.3% sale discount adds ${fmtUsd(0.003*ticket)}.`,
        cost: `${fmtUsd(gas + 0.001 * ticket)} of gas and fees`,
        time: '20 minutes',
      },
      {
        text: `Budget: ${cash(l.gasAndFees)} gas and fees (${l.txCount} transactions) + ${cash(l.capital)} capital charge (${percent(tbill)} a year) on ${fmtInt(ticket)} for ${hz} days, ${l.hours.toFixed(1)} h of work, against an expected drop of ${cash(l.drop)} (${percent(dropShare)} of ${fmtUsd(row.implied_value_usd)} for a ${sharePct}% share of the pool). Net ${l.net >= 0 ? '+' : ''}${cash(l.net)}, ${l.perHour >= 0 ? '+' : ''}${cash(l.perHour)} an hour. Verdict: ${l.verdict}.`,
        cost: `${cash(l.gasAndFees + l.capital)} all-in`,
        time: `${l.hours.toFixed(1)} hours`,
      },
    ];

  }

  var $ = function (id) { return document.getElementById(id); };
  function scenarioSummary() {
    return `${fmtInt(state.ticket)} ticket · ${percent(state.drop)} assumed allocation · ${state.horizonOverride === null ? 'protocol horizon' : state.horizonOverride + ' days'} · ${percent(state.tbill)} annual capital cost · ${state.mode} qualification`;
  }
  function renderHead() {
    $('snapline').textContent = 'DefiLlama · ' + R.as_of;
    $('scenario').textContent = scenarioSummary() + ' · Edit scenario & filters';
    function counts(days) {
      const n = {FARM:0, MARGINAL:0, SKIP:0};
      R.rows.forEach(r => n[verdictFor(r,days || r.horizon_days).verdict]++);
      return Object.values(n).join(' / ');
    }
    $('controlline').textContent = 'FARM / MARGINAL / SKIP at ' + fmtInt(state.ticket) + ' · per protocol ' + counts(null) + ' · fixed 84 days ' + counts(84);
  }
  var BAR_COLORS = ['#0f766e', '#65a30d', '#ca8a04', '#64748b', '#94a3b8', '#b45309', '#7c3aed', '#dc2626', '#0ea5e9'];
  function renderAccounting() {
    const subtotal = prefix => R.accounting.filter(g => g.key.startsWith(prefix)).reduce((n,g) => n + g.slugs.length, 0);
    $('coverage').textContent = `${R.total_protocols} protocols = ${R.rows.length} candidates + ${subtotal('token-')} with recorded tokens (${V.n_traded_total} priced / ${subtotal('token-no-cap')} without usable cap) + ${subtotal('out-')} category exclusions`;
    const floor = fmtUsd(R.floor_usd);
    $('split').innerHTML = `No recorded token · ${observed.size} on the snapshot’s official watchlist · remaining eligible protocols: ${rankedGroup('off-list').size} off-list (TVL ≥ ${floor}) · ${rankedGroup('early').size} early (TVL &lt; ${floor}).<br>Exclude bridges, liquid staking/restaking, CEXs and wrapped, staked or exchange products identified by name. Nado Spot qualifies at $51.1M TVL. Binance staked ETH · TVL $7,448,338,841 · Liquid Staking exclusion.`;
    var total = R.total_protocols;
    $('acctbar').innerHTML = R.accounting.map(function (g, i) {
      return '<i style="width:' + (g.count / total * 100).toFixed(2) + '%;background:' + BAR_COLORS[i % BAR_COLORS.length] + '" title="' + esc(g.label) + ' ' + g.count + '"></i>';
    }).join('');
    $('acctlegend').innerHTML = R.accounting.map(function (g, i) {
      return '<li><span class="sw" style="background:' + BAR_COLORS[i % BAR_COLORS.length] + '"></span>' + esc(g.label) + ' <b>' + g.count + '</b></li>';
    }).join('');
    function check(ok, label) { return '<span class="' + (ok ? 'up' : 'down') + '">' + (ok ? '✓ ' : '✗ ') + label + '</span>'; }
    const checks = [
      check(sameSet(official,observed) && !duplicates, (official.size-missing) + '/' + official.size + ' official'),
      check(R.rows.every(r => {const price = priceFactors(r).reduce((a,b)=>a*b); return Math.round(price) === r.fitted_value_usd && Math.round(price*clamp(oddsPredict(r),.01,.99)) === r.implied_value_usd;}), 'unrounded price factors × status'),
      check(ranksOk, R.rows.length + ' ranked · ' + duplicates + ' duplicate slugs'),
      check(exact === R.ranked, exact + '/' + R.ranked + ' row refits match exact dollars'),
      check(sum === printedSum && sum === R.total_implied_usd, 'sum ' + fmtInt(sum)),
      check(checksum === R.checksum && digest(R.rows.map(r=>r.implied_value_usd)) === checksum, 'build checksum ' + checksum),
      check(ledgerOk, new Set(bucketSlugs).size + '/' + R.total_protocols + ' across buckets'),
      check(coefOk(vBeta,[V.intercept,V.slope_ln_tvl,V.coef_growth]) && coefOk(oBeta,[O.intercept,...O.terms_kept.map(t=>O[oddsFields[t]])]), 'value & odds coefficients')
    ];
    $('checks').innerHTML = checks.filter((c,i) => i === 0 || i === 3 || c.includes('class="down"')).join(' · ');
    const coefficients = (names,beta) => names.map((name,i) => `${name} ${beta[i].toFixed(4)}`).join(' · ');
    $('audit').innerHTML = checks.join(' · ') + '<br>Value refit · ' + coefficients(['intercept','log TVL','growth'],vBeta) + '<br>Odds refit · ' + coefficients(['intercept',...O.terms_kept],oBeta);
  }
  function ladderRows(ladder, fmt, cvLabel) {
    var out = '<tr><th>Term, added in order</th><th>' + cvLabel + '</th><th>Walk-forward</th><th></th></tr>';
    ladder.forEach(function (s) {
      out += '<tr' + (s.kept ? ' class="kept"' : '') + '><td>' + esc(s.term) + '</td><td class="num">' + fmt(s.loo) + '</td><td class="num">' + fmt(s.walk_forward) + '</td><td><span class="tag ' + (s.kept ? 'kept' : 'no') + '">' + (s.kept ? 'kept' : s.note) + '</span></td></tr>';
    });
    return out;
  }
  function renderEvidence() {
    const newer = V.n_walk_forward, older = V.n - newer;
    $('sample').textContent = `${V.n_traded_total} priced → ${V.n_traded_total-V.n_no_date} dated → ${V.n} fitted`;
    const {fitted, dated} = window.EVIDENCE;
    const blend = V.ladder.at(-1);
    const score = (name, loo, wf) => `<tr><td>${name}</td><td>×${loo.toFixed(3)}</td><td>×${wf.toFixed(3)}</td></tr>`;
    const cohort = (label, split) => `<tr><th>${label}</th><th>Leave one out</th><th>Newer · ${split}</th></tr>`;
    $('comparison').innerHTML = cohort(`${fitted.n} fitted peers`, `${older} → ${newer}`) + score('Ridge 16 + Base',...fitted.ridge) + score('Deployed blend',blend.loo,blend.walk_forward) + cohort(`${dated.n} dated · trim training only`,`${dated.cut} → ${dated.n-dated.cut}`) + score('Ridge 16 + Base',...dated.ridge) + score('Deployed blend',V.dated_loo_fold,V.dated_wf_fold);
    const pair = (label,loo,wf) => `<tr><td>${label}</td><td>×${loo.toFixed(2)}</td><td>×${wf.toFixed(2)}</td></tr>`;
    $('prices').innerHTML = cohort(`${fitted.n} peers`,`${older} → ${newer}`) + pair('Flat cap/TVL',V.flat_loo_median_fold,V.flat_walk_forward_median_fold) + pair('Deployed blend',blend.loo,blend.walk_forward);
    $('bands').textContent = `${dated.n} dated · newer ${dated.n-dated.cut}: ridge ×${dated.ridge[1].toFixed(3)} vs deployed ×${V.dated_wf_fold.toFixed(3)}. 80% band ${dated.hits}/${dated.n-dated.cut} · upper-quartile error ×${dated.tail.toFixed(2)}.`;
    $('calibration').textContent = `The ranked fit uses dated peers within 2.5 root-mean-square deviations of the median log(cap/TVL) across priced peers. The 92-peer test measures accuracy within that screened population. The 95-peer replay estimates the cutoff on each training fold and scores every held-out dated peer, including extremes. The newer group is ordered by listing date; both groups supply caps from the same snapshot. Both cohorts informed selection. Five outer folds on 95: nested ×${dated.nested.toFixed(3)}, fixed blend ×${dated.fixed.toFixed(3)}. Ridge chosen ${dated.choices.filter(Boolean).length}/5.`;
    $('probability').textContent = 'Peer status probability weights the ranking by snapshot-day token records. Future issuance is unobserved.';
    $('valueladder').innerHTML = ladderRows(V.ladder, function (x) { return '×' + x.toFixed(2); }, 'Leave-one-out');
    $('oddsladder').innerHTML = ladderRows(O.ladder, function (x) { return x.toFixed(3); }, O.ladder_cv + ' CV');
    const status = window.EVIDENCE.status;
    const pairText = xs => xs.map(x => x.toFixed(5)).join(' / ');
    $('oddsfit').textContent = 'Five / seven terms (+ log chain count and Base), Brier: ' + ['ten','recent','category','primaryChain'].map(k => k+' '+pairText([status[k].five,status[k].seven])).join(' · ') + `. Nested / fixed five ${pairText([status.nested,status.fixed])}. Top ten: ${status.topSeven.filter(s=>!status.topFive.includes(s)).join(', ')} enter; ${status.topFive.filter(s=>!status.topSeven.includes(s)).join(', ')} leave. Default FARM flips: ${status.farmFlips.join(', ')}. Masked date, zero / training ages: ` + ['ten-fold','newer 135','undated 71'].map((k,i) => k+' '+pairText(status.masked[i])).join(' · ');
    var rt = '<tr><th>Share of real caps</th><th>Full fit</th><th>Newer cohort · older calibration</th></tr>';
    const hits = share => Math.round(share * V.n_walk_forward) + '/' + V.n_walk_forward + ' (' + (100 * share).toFixed(1) + '%)';
    rt += '<tr><td>inside P25–P75, stated 50%</td><td class="num">' + Math.round(V.coverage_p25_p75_full * 100) + '%</td><td class="num">' + hits(V.coverage_p25_p75_wf) + '</td></tr>';
    rt += '<tr><td>inside P10–P90, stated 80%</td><td class="num">' + Math.round(V.coverage_p10_p90_full * 100) + '%</td><td class="num">' + hits(V.coverage_p10_p90_wf) + '</td></tr>';
    $('rangeladder').innerHTML = rt;
    $('rangenote').textContent = 'Deployed model: each older token supplies one held-out log(actual / predicted cap). Their 25/75 and 10/90 percentiles bound predictions from the older fit for the newer cohort. Newer upper-quartile miss ×' + V.wf_p75_fold.toFixed(2) + '. Board ranges use all fitted tokens for calibration. Across all 95 dated tokens, trimming only training folds, median miss is ×' + V.dated_loo_fold.toFixed(3) + ' LOO and ×' + V.dated_wf_fold.toFixed(3) + ' on 66→29. Frozen replay: date index modulo five. Within each training fold, ridge + Base must improve both leave-one-out and older 70% → newer 30% median fold error. Pool held-out errors across folds.';
  }

  var COLS = [
    { key: 'rank', label: '#', sort: function (a, b) { return a.rank - b.rank; } },
    { key: 'name', label: 'Protocol', sort: function (a, b) { return a.name.localeCompare(b.name); } },
    { key: 'fitted', label: 'Conditional cap', sort: (a,b) => a.fitted_value_usd - b.fitted_value_usd },
    { key: 'odds', label: 'Peer status probability', sort: (a,b) => a.launch_odds - b.launch_odds },
    { key: 'implied', label: 'Implied value · P25–P75', sort: function (a, b) { return a.implied_value_usd - b.implied_value_usd; } },
    { key: 'verdict', label: 'Verdict · net dollars · net / hour', sort: function (a, b) { return verdictFor(a).net - verdictFor(b).net; } },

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
    if (state.sortKey === 'hourly') return rows.slice().sort((a,b) => state.sortDir * (verdictFor(a).perHour - verdictFor(b).perHour));
    var col = null;
    COLS.forEach(function (c) { if (c.key === state.sortKey) col = c; });
    if (!col || !col.sort) return rows;
    var dir = state.sortDir;
    return rows.slice().sort(function (a, b) { return col.sort(a, b) * dir; });
  }
  let savedBoard;
  function switchTab(tab) {
    const wrap = document.querySelector('.tablewrap');
    if (tab === state.tab) return;
    if (state.tab === 'all') {
      const {q,cat,chain,tier,wl,sortKey,sortDir,sel} = state;
      savedBoard = {filters:{q,cat,chain,tier,wl,sortKey,sortDir,sel}, top:wrap.scrollTop};
    }
    Object.assign(state,{tab,sortKey:'hourly',sortDir:-1,sel:null});
    if (tab === 'all' && savedBoard) {
      Object.assign(state,savedBoard.filters);
      for (const key of ['q','cat','chain','tier']) $(key).value = state[key];
      $('wl').checked = state.wl;
    }
    renderAll();
    wrap.scrollTop = tab === 'all' && savedBoard ? savedBoard.top : 0;
  }
  function renderTabs() {
    var counts = { all: R.rows.length, FARM: 0, MARGINAL: 0, SKIP: 0 };
    R.rows.forEach(function (r) { counts[verdictFor(r).verdict]++; });
    $('planstats').textContent = counts.all + ' plans · ' + (counts.FARM + counts.MARGINAL) + ' positive net · ' + counts.FARM + ' earn ≥ $25/h · ' + R.rows.filter(r => verdictFor(r,horizonFor(r),state.drop,'linear').verdict === 'FARM').length + ' with linear accrual';
    $('tabs').innerHTML =
      '<button type="button" data-tab="all" aria-pressed="' + (state.tab === 'all') + '">All ' + counts.all + '</button>' +
      '<button type="button" data-tab="FARM" aria-pressed="' + (state.tab === 'FARM') + '">Farm ' + counts.FARM + '</button>' +
      '<button type="button" data-tab="MARGINAL" aria-pressed="' + (state.tab === 'MARGINAL') + '">Marginal ' + counts.MARGINAL + '</button>' +
      '<button type="button" data-tab="SKIP" aria-pressed="' + (state.tab === 'SKIP') + '">Skip ' + counts.SKIP + '</button>';
    $('tabs').querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
    });
  }
  const stem = slug => slug.replace(/-v\d+$/i,'');
  const families = new Map();
  R.rows.forEach(row => {
    const key = stem(row.slug);
    if (!families.has(key)) families.set(key,[]);
    families.get(key).push(row);
  });
  function family(row) {
    const group = families.get(stem(row.slug));
    if (group.length < 2) return '';
    return `<details><summary>Related rows (${group.length})</summary>Verify issuer · ${group.map(r => `#${r.rank} ${esc(r.slug)} · ${esc(r.group)} · ${fmtInt(r.implied_value_usd)}`).join('<br>')} · Sum ${fmtInt(group.reduce((n,r)=>n+r.implied_value_usd,0))}</details>`;
  }
  function renderTable() {
    $('theadrow').innerHTML = COLS.map(function (c) {
      if (c.key === 'verdict') {
        const active = ['verdict','hourly'].includes(state.sortKey);
        const direction = state.sortDir === 1 ? 'ascending' : 'descending';
        const button = (key, label) => '<button data-key="' + key + '">' + label + (state.sortKey === key ? (state.sortDir === 1 ? ' ▲' : ' ▼') : '') + '</button>';
        return '<th aria-sort="' + (active ? direction : 'none') + '">Verdict · ' + button('verdict','net $') + ' · ' + button('hourly','net / hour') + '</th>';
      }
      var arrow = state.sortKey === c.key ? (state.sortDir === 1 ? ' ▲' : ' ▼') : '';
      if (!c.sort) return '<th>' + esc(c.label) + '</th>';
      return '<th aria-sort="' + (arrow ? (state.sortDir === 1 ? 'ascending' : 'descending') : 'none') + '"><button data-key="' + c.key + '">' + esc(c.label) + arrow + '</button></th>';
    }).join('');
    $('theadrow').querySelectorAll('button').forEach(function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-key');
        if (state.sortKey === k) state.sortDir *= -1;
        else { state.sortKey = k; state.sortDir = k === 'name' ? 1 : -1; }
        renderTable();
      });
    });
    var rows = sortedRows(filteredRows());
    if (!rows.some(r => r.slug === state.sel)) state.sel = null;
    const selected = rows.find(r => r.slug === state.sel);
    const pin = $('decision');
    pin.hidden = !selected || state.tab === 'all';
    $('validation').hidden = !pin.hidden;
    if (!pin.hidden) {
      const price = (days, share) => verdictFor(selected,days,share);
      const active = verdictFor(selected);
      const rate = l => signed(l.perHour) + '/h · ' + l.verdict;
      const margin = `<p>Net − $25 × hours = ${signed(active.net - 25*active.hours)} cost headroom.</p>`;
      const linear = verdictFor(selected,active.horizon,state.drop,'linear');
      pin.innerHTML = `<h2>Selected case · value #${selected.rank}</h2><h3>${esc(selected.name)} · ${active.verdict}</h3><p>${active.horizon} days · allocation − fees − capital cost</p><strong>${netEquation(active)} · ${signed(active.perHour)}/h</strong>${margin}<p>${preflightFor(selected)}</p><hr><p>Linear accrual · ${active.horizon}/84 days (capped at full share): ${rate(linear)}</p><p>Half allocation · ${rate(price(active.horizon,state.drop/2))}</p><p>84 days · ${rate(price(84,state.drop))}</p><a href="#detail">Execution budget</a><h2>Conditional cap · model selection</h2><table class="ladder">${$('valueladder').innerHTML}</table><p>Each entry measures the median factor between predicted and observed caps. A miss by a factor of two counts equally in either direction. The flat benchmark applies the training peers’ median cap/TVL to the held-out TVL. The size curve allows cap to grow less than proportionally with TVL.</p><p>The growth term helps on newer peers but costs accuracy in leave-one-out. Averaging the size and size-plus-growth predictions in log space gives their geometric mean in dollars. Doubling TVL at fixed growth multiplies the conditional cap by ${Math.pow(2,vBeta[1]).toFixed(2)}. A ten-percentage-point growth increase within the fitted input bounds multiplies it by ${Math.exp(0.1*vBeta[2]).toFixed(2)}.</p>`;
    }
    renderDetail();
    var fTvl = rows.reduce(function (s, r) { return s + r.tvl_usd; }, 0);
    var fImp = rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    $('count').textContent = rows.length + ' of ' + R.rows.length + ' rows · ' + fmtUsd(fTvl) + ' TVL · ' + fmtUsd(fImp) + ' sum of row estimates';
    $('rows').innerHTML = rows.map(function (r) {
      var v = verdictFor(r);
      const price = x => r.rank === 1 ? '$' + (x/1e6).toFixed(3) + 'M' : fmtUsd(x);
      var badge = r.group === 'watchlist' ? '<span class="badge">watchlist</span>' : r.group === 'off-list' ? '<span class="badge off">off-list</span>' : '';
      if (state.sel === r.slug && !pin.hidden) badge = `<span class="sub2">Selected case · value #${r.rank}</span>`;
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.sel === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="num">' + r.rank + '</td>' +
        '<td><button type="button" class="nm">' + esc(r.name) + '</button>' + badge + family(r) + '<span class="sub2">' + esc(r.category || '') + ' · ' + esc(r.chains.slice(0, 2).join(', ')) + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') + '</span></td>' +
        '<td class="num">' + price(r.fitted_value_usd) + '</td>' +
        '<td class="num">× ' + (r.launch_odds * 100).toFixed(1) + '%</td>' +
        '<td class="num">≈ <b>' + price(r.implied_value_usd) + '</b><span class="sub2">' + fmtUsd(r.implied_p25_usd) + '–' + fmtUsd(r.implied_p75_usd) + '</span></td>' +
        '<td class="num"><span class="verdict ' + v.verdict + '">' + v.verdict + '</span><span class="sub2">' + signed(v.net) + ' net · ' + signed(v.perHour) + '/h</span></td></tr>';
    }).join('');
    $('rows').querySelectorAll('tr').forEach(function (tr) {
      tr.addEventListener('click', function (e) { if (e.target.closest('details')) return; state.sel = tr.getAttribute('data-slug'); renderTable(); if (state.tab === 'all') $('detail').scrollIntoView(); });
    });
  }
  function breakEvenHtml(row, v) {
    var A = v.drop, C = v.gasAndFees + v.capital, H = v.hours;
    var conditional = v.drop * row.fitted_value_usd / row.implied_value_usd;
    if (!A) return '<p>No allocation at these controls.</p>';
    return `<p>Required share of modeled allocation: ${(100*C/A).toFixed(2)}% to break even, ${(100*(C+25*H)/A).toFixed(2)}% for FARM. Without qualification, fees cost ${cash(v.gasAndFees)} and capital costs ${cash(v.capital)}. Conditional wallet payout ${cash(conditional)} before the status weight.</p>`;
  }
  function priceFactors(r) {
    return [Math.exp(vBeta[0]), Math.exp(vBeta[1]*Math.log(r.tvl_usd/1e8)), Math.exp(vBeta[2]*clamp((r.change_7d ?? 0)/100,-.6,1.2))];
  }
  function impliedFor(r) {
    var fitted = valuePredict(r);
    var odds = clamp(oddsPredict(r), 0.01, 0.99);
    return Math.max(1, Math.round(fitted * odds));
  }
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
      var l = verdictFor({...row, implied_value_usd:imp,tvl_usd:tvl},hz,dropShare ?? state.drop,state.mode,ticket ?? state.ticket);
      var stateNote = (pert && pert.tvl_usd < row.tvl_usd) ? 'Before entry: pause / while held: exit review' : '—';
      return { label: label, implied: imp, horizon: hz, net: l.net, perHour: l.perHour, verdict: l.verdict, state: stateNote };
    }
    var altTicket = state.ticket === 25000 ? 1000 : 25000;
    var sc = [
      scenario('As-is', null, null, null),
      scenario('Qualification share halved (q = 50%)', null, null, state.drop * 0.5),
      scenario('TVL −30%', Object.assign({}, row, { tvl_usd: row.tvl_usd * 0.7 }), null, null),
      scenario('7-day growth +20 pts', Object.assign({}, row, { change_7d: (row.change_7d == null ? 0 : row.change_7d) + 20 }), null, null),
      scenario('Ticket ' + fmtInt(altTicket), null, altTicket, null),
    ];
    if (horizonFor(row) !== 84) sc.push(scenario('Horizon fixed at 84 days', null, null, null, 84));
    var html = '<h3 id="senshead">What moves it — ' + esc(row.name) + ' under stress' + (state.tab !== 'all' ? ' (' + state.tab + ' filter)' : '') + '</h3><table class="mini"><tr><th>Scenario</th><th>Implied</th><th>Horizon</th><th>Net</th><th>Net / hour</th><th>Verdict</th><th>State</th></tr>';
    sc.forEach(function (s) {
      html += '<tr><td>' + esc(s.label) + '</td><td class="num">' + fmtUsd(s.implied) + '</td><td class="num">' + s.horizon + 'd</td><td class="num">' + signed(s.net) + '</td><td class="num">' + signed(s.perHour) + '</td><td><span class="verdict ' + s.verdict + '">' + s.verdict + '</span></td><td>' + esc(s.state) + '</td></tr>';
    });
    html += '</table><p class="fitline">A lower TVL also raises the deposit\u2019s share of the pool, so the hourly rate can rise even as the implied value falls; the State column marks where the plan\u2019s exit rule overrides the theoretical verdict. The fixed-horizon control holds the ticket and payout share constant.</p>';
    return html;
  }
  function netEquation(v) {
    return `${cash(v.drop)} − ${cash(v.gasAndFees)} − ${cash(v.capital)} = ${signed(v.net)}`;
  }
  function preflightFor(row) {
    const lending = ['Lending','Collateral Markets','CDP','CDP Manager'].includes(row.category);
    if (['bitfi-basis','bittensor-dtao'].includes(row.slug)) return 'STOP before funding: the snapshot identifies no verified market, eligible asset, receipt or executable exit quote.';
    if (lending) return 'Confirm eligible collateral and holding terms. Verify borrowing limit, health threshold, APR, repayment quote and collateral redemption.';
    if (row.category === 'RWA') return 'Verify the named asset, qualifying receipt and minimum holding period. Obtain an executable resale bid for the position size and a withdrawal quote.';
    return 'Confirm qualifying actions and a funded exit before entry.';
  }
  function renderDetail() {
    var d = $('detail');
    var row = R.rows.find(function (r) { return r.slug === state.sel; });
    if (!row) { d.hidden = true; return; }
    var v = verdictFor(row);
    const factors = priceFactors(row);
    const millions = x => '$' + (x/1e6).toFixed(3) + 'M';
    var breakdown = [
      ['Base × TVL factor × 7d growth factor', `${millions(factors[0])} × ${factors[1].toFixed(5)} × ${factors[2].toFixed(5)}`],
      ['Conditional market cap', fmtInt(row.fitted_value_usd)],
      ['× Snapshot-day peer odds', (row.launch_odds * 100).toFixed(4) + '%'],
      ['Implied value = fitted × odds', '<b>' + fmtInt(row.implied_value_usd) + '</b>'],
      ['Implied range, P25–P75', fmtUsd(row.implied_p25_usd) + ' – ' + fmtUsd(row.implied_p75_usd)],
    ];
    var steps = farmStepsLive(row).slice(0,-1).map(function (s) {
      return '<li>' + esc(s.text) + (s.cost ? ' <b>Cost: ' + esc(s.cost) + '</b>' : '') + (s.time ? ' <b>Time: ' + esc(s.time) + '</b>' : '') + '</li>';
    }).join('');
    const peers = R.refit_traded.slice().sort((a,b) => Math.abs(Math.log(a.tvl/row.tvl_usd)) - Math.abs(Math.log(b.tvl/row.tvl_usd))).slice(0,3);
    const cdp = ['CDP','CDP Manager'].includes(row.category);
    const leg = v.gasEach + .001 * state.ticket;
    const phases = [
      ['Before funding',preflightFor(row) + ' Check TVL and claim terms.',0,35],
      ['Entry',cdp ? 'Quote entry, fund the wallet, lock collateral and mint.' : esc(categoryAction(row,state.ticket)),5*v.gasEach + leg,35],
      [`Weekly ×${v.weeks}`,cdp ? 'Check collateral ratio, debt and TVL. Review exit on drawdown.' : 'Check eligibility and TVL, record qualifying action.',v.weeks*v.gasEach,10*v.weeks],
      [`Day ${v.horizon}`,cdp ? 'Repay debt and redeem collateral to the wallet.' : 'Redeem to the wallet and retain the receipt.',leg,20]
    ];
    const quote = quotes.get(quoteKey(row)) || [0,0,0,0];
    const trialAction = cdp ? 'If market minimum permits, test $100 (user scenario), repay and confirm collateral return.' : 'If market, asset, receipt and exit are verified, test entry and redemption.';
    phases.splice(1,0,['Optional trial / exit',trialAction + (quote.some(Boolean) ? ' Applied incremental quote.' : ' Unbudgeted until quoted.'),quote[0]*v.gasEach+quote[1]+quote[2]*state.tbill/365,quote[3]]);
    const weights = window.EVIDENCE.status.sensitivity[row.slug];
    const source = weights ? ` Zero-age / training-age average: ${weights.map(w => w.toFixed(3)+' · '+fmtInt(Math.round(factors.reduce((a,b)=>a*b)*w))).join(' / ')}.` : '';
    const wallet = `${fmtInt(row.implied_value_usd)} × ${percent(state.drop)} assumed allocation × (${fmtInt(state.ticket)} / ${fmtInt(row.tvl_usd)} TVL)${state.mode === 'linear' ? ` × ${Math.min(84,v.horizon)}/84` : ''} ≈ ${cash(v.drop)}`;
    d.innerHTML = '<button class="close" type="button" id="detailclose">Close</button><h2>' + esc(row.name) + ' · #' + row.rank + ' by implied value · ' + v.verdict + ' at ' + fmtInt(state.ticket) + ' / ' + v.horizon + ' days</h2>' +
      '<p class="meta">' + esc(row.category) + ' · ' + esc(row.chains.join(', ')) + ' · TVL ' + fmtUsd(row.tvl_usd) + ' · 7d ' + (row.change_7d == null ? '—' : fmtPct(row.change_7d/100)) + ' · ' + fmtAge(row.age_days) + ' · ' + scenarioSummary() + '</p>' +
      family(row) + '<div class="detailgrid"><section><h3>Price arithmetic · size and growth</h3><table class="mini">' +
      breakdown.map(b => '<tr><td>'+b[0]+'</td><td>'+b[1]+'</td></tr>').join('') + '</table><p>Growth input ' + (row.change_7d ?? 0).toFixed(4) + '%'+(row.change_7d == null ? ' (missing growth · substituted 0%)' : '')+'. Age and category enter the status weight only. ' + (row.age_days == null ? 'Missing age · substituted 0 days.' : '') + source + '</p><h3>Priced peers nearest in log TVL</h3><table class="mini"><tr><th>Peer</th><th>TVL</th><th>Traded cap</th><th>Actual / LOO cap</th></tr>' +
      peers.map(p => '<tr><td>'+esc(p.name)+'</td><td>'+fmtUsd(p.tvl)+'</td><td>'+fmtUsd(p.mcap)+'</td><td>×'+p.loo_ratio.toFixed(2)+'</td></tr>').join('') + `</table></section><section><h3>From protocol to wallet</h3><p id="wallet">${wallet}</p><div class="ledger"><small>Wallet allocation − fees − capital cost</small><strong>${netEquation(v)}</strong><b>${signed(v.perHour)}/h · ${v.verdict}</b></div></section></div>
      <h3>Execution budget · ${v.txCount} transactions · ${Math.round(v.hours*60)} minutes</h3><table class="mini" id="phases"><tr><th>When</th><th>Action</th><th>Cash cost</th><th>Minutes</th></tr>${phases.map(([when,action,cost,time]) => `<tr><td>${when}</td><td>${action}</td><td>${cash(cost)}</td><td>${time}</td></tr>`).join('')}</table><p>FARM cost headroom ${signed(v.net-25*v.hours)} = net − $25 × hours. Linear accrual at ${Math.min(v.horizon,84)}/84 pays ${signed(verdictFor(row,v.horizon,state.drop,'linear').perHour)}/h.</p><details><summary>Apply trial and exit quotes</summary><p>Optional trial before scaling. Enter incremental transactions, spread, interest, capital-days and minutes after verifying market, receipt and exit. Apply stores this row and scenario only.</p>${[['tx','Extra transactions'],['fees','Other incremental costs ($)'],['capital','Additional capital × days ($-days)'],['minutes','Extra minutes']].map(([id,label],i) => `<label>${label} <input type="number" id="quote-${id}" min="0" step="any" value="${quote[i]}"></label>`).join(' ')}<button id="applyquote">Apply to this scenario</button><p id="quoted"></p></details><details><summary>Eight execution steps</summary><ol class="plan">${steps}</ol></details><details><summary>Stress tests and break-even allocation</summary>${sensitivityHtml(row)}${breakEvenHtml(row,v)}</details>`;
    function trial() {
      return [...d.querySelectorAll('input')].map(el => Math.max(0,el.valueAsNumber || 0));
    }
    function preview() {
      const cost = trial();
      const at = ticket => farmLedger(row.implied_value_usd,row.tvl_usd,row.chains,ticket,v.horizon,state.drop,state.tbill,state.mode,cost);
      const result = at(state.ticket), fixed = at(0), slope = (result.net-fixed.net)/state.ticket;
      $('quoted').textContent = `${signed(result.net)} net · ${signed(result.perHour)}/h. Minimum ticket for $25/h at these unit costs: ${slope > 0 ? fmtInt(Math.ceil((25*result.hours-fixed.net)/slope)) : 'unreachable'}. Requote at size.`;
    }
    d.querySelectorAll('input').forEach(el => el.oninput = preview);
    preview();
    $('applyquote').onclick = () => {
      quotes.set(quoteKey(row),trial());
      const revised = verdictFor(row);
      const message = `${row.name} · ${revised.verdict} · ${signed(revised.perHour)}/h` + (v.verdict === 'FARM' && revised.verdict !== 'FARM' ? ' · removed from FARM (below $25/h)' : '');
      renderAll(); $('notice').textContent = message;
    };
    d.hidden = false;
    $('detailclose').addEventListener('click', function () { const selected = state.sel; state.sel = null; renderTable(); document.querySelector(`tr[data-slug="${CSS.escape(selected)}"] .nm`).focus(); });

  }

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
    group('modectl','Qualification',[{v:'full',t:'Full'},{v:'linear',t:'Linear / 84d'}],state.mode,x => state.mode=x);
    group('ticketctl', 'Ticket', [{ v: 1000, t: '$1K' }, { v: 5000, t: '$5K' }, { v: 25000, t: '$25K' }], state.ticket, function (x) { state.ticket = +x; });
    group('dropctl', 'Drop', [{ v: 0.035, t: '3.5%' }, { v: 0.07, t: '7%' }, { v: 0.10, t: '10%' }, { v: 0.14, t: '14%' }], state.drop, function (x) { state.drop = +x; });
    group('horizonctl', 'Horizon', [{ v: '', t: 'Per protocol' }, { v: 28, t: '4 wk' }, { v: 56, t: '8 wk' }, { v: 84, t: '12 wk' }, { v: 182, t: '26 wk' }], state.horizonOverride, function (x) { state.horizonOverride = x === '' ? null : +x; });
    group('tbillctl', 'T-bill', [{ v: 0, t: '0%' }, { v: 0.04, t: '4%' }, { v: 0.08, t: '8%' }], state.tbill, function (x) { state.tbill = +x; });
  }
  function syncGroups() {
    var current = { modectl: state.mode, ticketctl: state.ticket, dropctl: state.drop, horizonctl: state.horizonOverride, tbillctl: state.tbill };
    Object.keys(current).forEach(function (id) {
      var cur = current[id];
      $(id).querySelectorAll('button').forEach(function (b) {
        b.setAttribute('aria-pressed', String(String(cur ?? '') === b.getAttribute('data-v')));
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
    var head = 'rank,slug,name,category,chains,tvl_usd,change_7d,age_days,group,launch_odds,fitted_value_usd,implied_value_usd,implied_p25_usd,implied_p75_usd,verdict,net_usd,net_per_hour_usd,qualification';
    var lines = sortedRows(filteredRows()).map(function (r) {
      var v = verdictFor(r);
      return [r.rank, r.slug, '"' + r.name.replace(/"/g, '""') + '"', '"' + (r.category || '').replace(/"/g, '""') + '"', '"' + r.chains.join(';') + '"', r.tvl_usd, r.change_7d == null ? '' : r.change_7d, r.age_days == null ? '' : r.age_days, r.group, r.launch_odds.toFixed(4), r.fitted_value_usd, r.implied_value_usd, r.implied_p25_usd, r.implied_p75_usd, v.verdict, v.net.toFixed(2), v.perHour.toFixed(2),state.mode].join(',');
    });
    download('token-radar-board.csv', [head, ...lines].join('\n') + '\n', 'text/csv');
  }
  function exportJSON() {
    function liveRow(r) {
      var v = verdictFor(r);
      var out = {};
      Object.keys(r).forEach(function (k) { out[k] = r[k]; });
      out.incremental_quote = quotes.get(quoteKey(r)) ?? [0,0,0,0];
      out.horizon_days = horizonFor(r);
      out.farm_steps = farmStepsLive(r).map(function (s) { return s.text + ' Cost: ' + s.cost + '. Time: ' + s.time + '.'; });
      if (out.incremental_quote.some(Boolean)) {
        const [tx,fees,days,minutes] = out.incremental_quote;
        out.farm_steps.splice(1,0,`Optional trial / exit: ${tx} extra transactions, ${cash(fees)} incremental fees or interest, ${days} capital-days, ${minutes} minutes.`);
      }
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
      controls: { qualification: state.mode, ticket_usd: state.ticket, drop_share: state.drop, horizon_days_override: state.horizonOverride, tbill: state.tbill, model: R.model, as_of: R.as_of },
      rows: sortedRows(filteredRows()).map(liveRow),
    };
    download('token-radar-board.json', JSON.stringify(doc, null, 2) + '\n', 'application/json');
  }

  function renderAll() {
    $('notice').textContent = '';
    renderHead();
    renderAccounting();
    renderEvidence();
    renderTabs();
    renderTable();
    syncGroups();
  }
  function searchPeers() {
    const q = $('peerquery').value.trim().toLowerCase();
    $('peerresults').innerHTML = window.EVIDENCE.records.filter(r => (r.name+' '+r.slug).toLowerCase().includes(q)).map(r => `<tr><td>${esc(r.name)} · ${esc(r.slug)}</td><td>${r.cap > 0 ? fmtInt(r.cap) : '—'}</td><td>${esc(r.reason)}</td></tr>`).join('') || '<tr><td colspan="3">No matching protocol</td></tr>';
  }
  $('peerquery').addEventListener('input',searchPeers);
  const across = window.EVIDENCE.records.find(r => r.slug === 'across');
  if (across) $('peerexample').textContent = `${across.name} · ${fmtInt(across.cap)} · ${across.reason}`;
  searchPeers();
  fillSelects();
  $('q').addEventListener('input', function (e) { state.q = e.target.value; renderTable(); });
  $('cat').addEventListener('change', function (e) { state.cat = e.target.value; renderTable(); });
  $('chain').addEventListener('change', function (e) { state.chain = e.target.value; renderTable(); });
  $('tier').addEventListener('change', function (e) { state.tier = e.target.value; renderTable(); });
  $('wl').addEventListener('change', function (e) { state.wl = e.target.checked; renderTable(); });
  $('reset').addEventListener('click', function () {
    state.sortKey = 'implied'; state.sortDir = -1;
    state.q = ''; state.cat = ''; state.chain = ''; state.tier = ''; state.wl = false; state.tab = 'all';
    quotes.clear(); state.mode = 'full'; state.ticket = 5000; state.drop = 0.10; state.horizonOverride = null; state.tbill = 0.04; state.sel = null;
    $('q').value = ''; $('cat').value = ''; $('chain').value = ''; $('tier').value = ''; $('wl').checked = false;
    renderAll();
    document.querySelector('.tablewrap').scrollTo(0, 0);
  });
  $('csv').addEventListener('click', exportCSV);
  $('json').addEventListener('click', exportJSON);
  renderAll();
})();
