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
  var oBy = {}, oPos = 0, oTok = {};
  oRows.forEach(function (r) { var c = r.category || '(none)'; (oBy[c] = oBy[c] || { n: 0, t: 0 }).n++; oBy[c].t += r.has_token; oPos += r.has_token; oTok[r.slug] = r.has_token; });
  function oddsFeatures(r, slug) {
    var v = [1], lnAge = Math.log(1 + r.age_years);
    if (O.terms_kept.indexOf('age') >= 0) v.push(lnAge);
    if (O.terms_kept.indexOf('age2') >= 0) v.push(lnAge * lnAge);
    if (O.terms_kept.indexOf('catShare') >= 0) {
      var e = oBy[r.category || '(none)'], ex = slug != null && oTok[slug] != null ? 1 : 0, rem = ex * (oTok[slug] || 0);
      v.push(e ? (e.t - rem + O.cat_shrink_m * (oPos - rem) / Math.max(1, oRows.length - ex)) / (e.n - ex + O.cat_shrink_m) : oGlobal);
    }
    if (O.terms_kept.indexOf('size') >= 0) v.push(Math.log(Math.max(1, r.tvl) / 1e8));
    if (O.terms_kept.indexOf('growth') >= 0) v.push(r.growth);
    if (O.terms_kept.indexOf('chains') >= 0) v.push(Math.log(Math.max(1, r.chains)));
    return v;
  }
  var oBeta = fitLogistic(oRows.map(function (r) { return oddsFeatures(r, r.slug); }), oRows.map(function (r) { return r.has_token; }));
  function oddsPredict(row) {
    var r = { age_years: (row.age_days == null ? 0 : row.age_days) / 365, tvl: row.tvl_usd, growth: (row.change_7d == null ? 0 : clamp(row.change_7d / 100, -0.6, 1.2)), category: row.category, chains: row.chains.length };
    return sigmoid(oddsFeatures(r, row.slug).reduce(function (s, x, j) { return s + x * oBeta[j]; }, 0));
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
  const farmLedger = window.execution.ledger;
  var state = {
    q: '', cat: '', chain: '', tier: '', wl: false, tab: 'all',
    sortKey: 'implied', sortDir: -1,
    ticket: 5000, drop: 0.10, horizonOverride: null, tbill: 0.04,
    sel: null, mode: 'full',
  };
  function horizonFor(row) {
    return state.horizonOverride !== null ? state.horizonOverride : (row.horizon_days || 84);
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
  const plans = new WeakMap();
  function stepsFor(row) {
    const quote = quotes.get(quoteKey(row));
    if (!quote?.some(Boolean) && state.ticket === 5000 && state.drop === .10 && state.tbill === .04 && state.mode === 'full' && horizonFor(row) === row.horizon_days) return row.farm_steps;
    const key = quoteKey(row), cached = plans.get(row);
    if (cached?.key === key && cached.quote === quote) return cached.steps;
    const steps = window.execution.steps(row,state.ticket,state.drop,state.tbill,verdictFor(row),quote);
    plans.set(row,{key,quote,steps});
    return steps;
  }

  var $ = function (id) { return document.getElementById(id); };
  function scenarioSummary() {
    return `${fmtInt(state.ticket)} ticket · ${percent(state.drop)} assumed allocation · ${state.horizonOverride === null ? 'protocol horizon' : state.horizonOverride + ' days'} · ${percent(state.tbill)} annual capital cost · ${state.mode} qualification`;
  }
  function renderHead() {
    $('snapline').textContent = 'DefiLlama · ' + R.as_of;
    $('scenario').innerHTML = scenarioSummary() + '<b>Edit scenario &amp; filters</b>';
    function counts(days) {
      const n = {FARM:0, MARGINAL:0, SKIP:0};
      R.rows.forEach(r => n[verdictFor(r,days || r.horizon_days).verdict]++);
      return Object.values(n).join(' / ');
    }
    $('controlline').textContent = 'FARM / MARGINAL / SKIP at ' + fmtInt(state.ticket) + ' · per row ' + counts(null) + ' · fixed 84 days ' + counts(84) + ' · all plans STOP pending verification';
  }
  const BAR_COLORS = ['#006756','#008c78','#51af9e','#203449','#5a7084','#a97728','#c4923f','#d8a446','#efd399'];
  function renderAccounting() {
    const subtotal = prefix => R.accounting.filter(g => g.key.startsWith(prefix)).reduce((n,g) => n + g.slugs.length, 0);
    $('coverage').textContent = `${R.total_protocols} protocols = ${R.rows.length} candidates + ${subtotal('token-')} recorded (${V.n_traded_total} priced / ${subtotal('token-no-cap')} no usable cap) + ${subtotal('out-')} exclusions`;
    const floor = fmtUsd(R.floor_usd);
    $('split').innerHTML = `No recorded token · ${observed.size} on the snapshot’s official watchlist · remaining: ${rankedGroup('off-list').size} off-list (TVL ≥ ${floor}) · ${rankedGroup('early').size} early (TVL &lt; ${floor}).<br>Exclude bridges, liquid staking/restaking, CEXs and wrapped, staked or exchange products by name. Nado Spot qualifies at $51.1M. Binance staked ETH · TVL $7.45B · Liquid Staking exclusion.`;
    var total = R.total_protocols;
    $('acctbar').innerHTML = R.accounting.map(function (g, i) {
      return '<i style="width:' + (g.count / total * 100).toFixed(2) + '%;background:' + BAR_COLORS[i % BAR_COLORS.length] + '" title="' + esc(g.label) + ' ' + g.count + '"></i>';
    }).join('');
    $('acctlegend').innerHTML = R.accounting.map(function (g, i) {
      return '<li><span class="sw" style="background:' + BAR_COLORS[i % BAR_COLORS.length] + '"></span>' + esc(g.label.split(' · ').at(-1).split(',')[0]) + ' <b>' + g.count + '</b></li>';
    }).join('');
    function check(ok, label) { return '<span class="' + (ok ? 'up' : 'down') + '">' + (ok ? '✓ ' : '✗ ') + label + '</span>'; }
    const checks = [
      check(sameSet(official,observed) && !duplicates, (official.size-missing) + '/' + official.size + ' official'),
      check(R.rows.every(r => {const price = priceFactors(r).reduce((a,b)=>a*b); return Math.round(price) === r.fitted_value_usd && Math.round(price*clamp(oddsPredict(r),.01,.99)) === r.implied_value_usd;}), 'unrounded price factors × status'),
      check(ranksOk, 'ranks 1–' + R.rows.length + ' in value order'),
      check(exact === R.ranked, exact + '/' + R.ranked + ' row refits match exact dollars'),
      check(sum === printedSum && sum === R.total_implied_usd, 'sum ' + fmtInt(sum)),
      check(checksum === R.checksum && digest(R.rows.map(r=>r.implied_value_usd)) === checksum, 'build checksum ' + checksum),
      check(ledgerOk, new Set(bucketSlugs).size + '/' + R.total_protocols + ' across buckets'),
      check(coefOk(vBeta,[V.intercept,V.slope_ln_tvl,V.coef_growth]) && coefOk(oBeta,[O.intercept,...O.terms_kept.map(t=>O[oddsFields[t]])]), 'value & odds coefficients')
    ];
    $('checks').innerHTML = checks.filter((c,i) => ![1,7].includes(i) || c.includes('class="down"')).join(' · ');
    const coefficients = (names,beta) => names.map((name,i) => `${name} ${beta[i].toFixed(4)}`).join(' · ');
    $('audit').innerHTML = checks[1] + ' · ' + checks[7] + '<br>Value · ' + coefficients(['intercept','log TVL','growth'],vBeta) + '<br>Odds · ' + coefficients(['intercept',...O.terms_kept],oBeta);
  }
  function ladderRows(ladder, fmt, cvLabel, signs) {
    var out = '<tr><th>Term, added in order</th><th>' + cvLabel + '</th><th>Newer</th><th>Decision</th>' + (signs ? '<th title="Sign agreement in 100 fixed-model bootstrap refits">Sign holds</th>' : '') + '</tr>';
    ladder.forEach(function (s,i) {
      out += '<tr' + (s.kept ? ' class="kept"' : '') + '><td>' + esc(s.term) + '</td><td class="num">' + fmt(s.loo) + '</td><td class="num">' + fmt(s.walk_forward) + '</td><td><span class="tag ' + (s.kept ? 'kept' : 'no') + '">' + (s.kept ? 'kept' : s.note) + '</span></td>' + (signs ? `<td>${signs[i] ? signs[i]+'%' : '—'}</td>` : '') + '</tr>';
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
    $('prices').innerHTML = cohort(`${fitted.n} peers`,`${older} → ${newer}`) + pair('Flat',V.flat_loo_median_fold,V.flat_walk_forward_median_fold) + pair('Deployed blend',blend.loo,blend.walk_forward);
    $('bands').textContent = `${dated.n} dated · newer ${dated.n-dated.cut}: ridge ×${dated.ridge[1].toFixed(3)} vs deployed ×${V.dated_wf_fold.toFixed(3)} · 80% band ${dated.hits}/${dated.n-dated.cut} · tail miss ×${dated.tail.toFixed(2)}. Range (128 priced): ${Math.round(V.coverage_p25_p75_full*100)}% / ${Math.round(V.coverage_p10_p90_full*100)}% (stated 50% / 80%).`;
    $('calibration').textContent = `Same-sample comparison. 95-peer replay, trim training only. Five outer folds: nested ×${dated.nested.toFixed(3)}, blend ×${dated.fixed.toFixed(3)}. Ridge ${dated.choices.filter(Boolean).length}/5.`;
    $('probability').textContent = 'Odds record (447 dated): 0–1 yr 128 · 34%; 1–2 yr 141 · 43%; 2–3 yr 78 · 63%; 3+ yr 100 · 88%. Future issuance unobserved.';
    $('valueladder').innerHTML = ladderRows(V.ladder, function (x) { return '×' + x.toFixed(2); }, 'Leave-one-out');
    $('oddsladder').innerHTML = ladderRows(O.ladder, function (x) { return x.toFixed(3); }, O.ladder_cv + ' CV',O.sign_holds);
    const status = window.EVIDENCE.status;
    const pairText = xs => xs.map(x => x.toFixed(5)).join(' / ');
    $('oddsfit').textContent = '5 / 7 terms (+ chains, Base), Brier: ' + ['ten','recent','category','primaryChain'].map(k => k+' '+pairText([status[k].five,status[k].seven])).join(' · ') + `. Nested / fixed 5 ${pairText([status.nested,status.fixed])}. Top 10: ${status.topSeven.filter(s=>!status.topFive.includes(s)).join(', ')} enter; ${status.topFive.filter(s=>!status.topSeven.includes(s)).join(', ')} leave. FARM flips: ${status.farmFlips.join(', ')}. Masked date: ` + ['ten-fold','newer 135','undated 71'].map((k,i) => k+' '+pairText(status.masked[i])).join(' · ');
    var rt = '<tr><th>Share of real caps</th><th>Full fit</th><th>Newer cohort · older calibration</th></tr>';
    const hits = share => Math.round(share * V.n_walk_forward) + '/' + V.n_walk_forward + ' (' + (100 * share).toFixed(1) + '%)';
    rt += '<tr><td>inside P25–P75, stated 50%</td><td class="num">' + Math.round(V.coverage_p25_p75_full * 100) + '%</td><td class="num">' + hits(V.coverage_p25_p75_wf) + '</td></tr>';
    rt += '<tr><td>inside P10–P90, stated 80%</td><td class="num">' + Math.round(V.coverage_p10_p90_full * 100) + '%</td><td class="num">' + hits(V.coverage_p10_p90_wf) + '</td></tr>';
    $('rangeladder').innerHTML = rt;
    $('rangenote').textContent = 'Older-peer LOO residuals calibrate newer caps. Newer upper-quartile miss ×' + V.wf_p75_fold.toFixed(2) + '. Board ranges use all fitted tokens. Across 95 dated tokens, trimming training only, median miss ×' + V.dated_loo_fold.toFixed(3) + ' LOO and ×' + V.dated_wf_fold.toFixed(3) + ' on 66→29.';
  }

  function planVerb(c){return /Dex/.test(c)?'Pool':/CDP|Stablecoin/.test(c)?'Mint':/Risk|Yield|Allocator|Manag/.test(c)?'Vault':/Lend|Collateral/.test(c)?'Lending':c==='RWA'?'Buy asset':/Prediction|Deriv|Basis/.test(c)?'Position':/Stak|BTC/.test(c)?'Stake':'Verify';}
  var COLS = [
    { key: 'rank', label: '# · Range', sort: function (a, b) { return a.rank - b.rank; } },
    { key: 'name', label: 'Protocol', sort: function (a, b) { return a.name.localeCompare(b.name); } },
    { key: 'growth', label: '7d', sort: (a,b) => (a.change_7d||0)-(b.change_7d||0) },
    { key: 'fitted', label: 'Conditional cap', sort: (a,b) => a.fitted_value_usd - b.fitted_value_usd },
    { key: 'odds', label: 'Peer status probability', sort: (a,b) => a.launch_odds - b.launch_odds },
    { key: 'implied', label: 'Implied value · P25–P75', sort: function (a, b) { return a.implied_value_usd - b.implied_value_usd; } },
    { key: 'verdict', label: 'Verdict · net dollars · net / hour', sort: function (a, b) { return verdictFor(a).net - verdictFor(b).net; } },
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
    const lin = r => verdictFor(r,horizonFor(r),state.drop,'linear');
    const linear = R.rows.filter(r => lin(r).verdict === 'FARM').length;
    const linearPositive = R.rows.filter(r => lin(r).net > 0).length;
    const metric = (label,value,note) => `<div><small>${label}</small><b>${value}</b><span>${note}</span></div>`;
    const compare = (a,b,n,s='') => `${a.toFixed(n)}${s} vs ${b.toFixed(n)}${s}`;
    $('hero').innerHTML = metric('Candidates',`${R.ranked} of ${R.total_protocols}`,'protocols') + metric('Coverage',`${observed.size}/${official.size}`,'watchlist') + metric('Price error',compare(V.walk_forward_median_fold,V.flat_walk_forward_median_fold,2,'×'),'LOO '+compare(V.loo_median_fold,V.flat_loo_median_fold,2,'×')) + metric('Brier loss',compare(O.walk_forward_brier,O.base_walk_forward_brier,3),'LOO '+compare(O.loo_brier,O.base_loo_brier,3)) + metric('Farm',counts.FARM,`${state.mode} qualification`) + metric('Linear positive',linearPositive,'net > $0');
    $('viewtitle').textContent = state.tab === 'all' ? 'Protocol rankings' : 'Opportunity explorer';
    $('kept').textContent = [V,O].map((m,i)=>`${i?'odds':'value'} ${m.ladder.filter(x=>x.kept).length} of ${m.ladder.length-1}`).join(' · ')+' kept';
    $('planstats').textContent = counts.all + ' plans · ' + (counts.FARM + counts.MARGINAL) + ' positive net · ' + counts.FARM + ' earn ≥ $25/h · ' + linear + ' with linear accrual';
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
    return `<details><summary>Related rows (${group.length})</summary>Verify · ${group.map(r => `#${r.rank} ${esc(r.slug)} · ${esc(r.group)} · ${fmtInt(r.implied_value_usd)}`).join('<br>')} · Sum ${fmtInt(group.reduce((n,r)=>n+r.implied_value_usd,0))}</details>`;
  }
  function renderTable() {
    $('theadrow').innerHTML = COLS.map(function (c) {
      if (c.key === 'verdict') {
        const active = ['verdict','hourly'].includes(state.sortKey);
        const direction = state.sortDir === 1 ? 'ascending' : 'descending';
        const button = (key, label) => '<button data-key="' + key + '">' + label + (state.sortKey === key ? (state.sortDir === 1 ? ' ▲' : ' ▼') : '') + '</button>';
        return '<th aria-sort="' + (active ? direction : 'none') + '">Modeled return · ' + button('verdict','net $') + ' · ' + button('hourly','net / hour') + '</th>';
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
    var si = selected ? rows.findIndex(r => r.slug === selected.slug) : -1;
    var disp = rows, gapN = 0;
    if (!pin.hidden && si > 10) { gapN = si - 10; disp = rows.slice(0,10).concat([null], rows.slice(si)); }
    const range = gapN ? '1–10 · ' + (si+1) + '–' + rows.length : '1–' + rows.length;
    if (!pin.hidden) {
      const price = (days, share) => verdictFor(selected,days,share);
      const active = verdictFor(selected);
      const rate = l => signed(l.perHour) + '/h · ' + l.verdict;
      const margin = `<p>Net − $25 × hours = ${signed(active.net - 25*active.hours)} cost headroom.</p>`;
      const linear = verdictFor(selected,active.horizon,state.drop,'linear');
      const quote = quotes.get(quoteKey(selected)) || [0,0,0,0];
      const simulate = (q,days,fee,mode) => farmLedger(selected.implied_value_usd,selected.tvl_usd,selected.chains,state.ticket,days,state.drop*q,state.tbill,mode,[quote[0],quote[1]+fee,quote[2],quote[3]]);
      const line = (label,value) => `<tr><td>${label}</td><td>${value}</td></tr>`;
      const top = rows.slice().sort((a,b)=>verdictFor(b).perHour-verdictFor(a).perHour).slice(0,5);
      pin.innerHTML = `<h2>Selected case · value #${selected.rank}</h2><h3>${esc(selected.name)} · ${active.verdict}</h3><div class="case-gain">${active.horizon} days · allocation − fees − capital cost<strong>${netEquation(active)} · ${signed(active.perHour)}/h</strong>${margin}</div><p>${esc(stepsFor(selected)[0].split(' Cost: ')[0])}</p><p>${esc(stepsFor(selected)[4].split(' Cost: ')[0])}</p><a href="#detail">Execution budget</a><h2>How fragile is the opportunity?</h2><table class="ladder">${line('As modeled',rate(active))}${line('Additional $5 exit quote',rate(simulate(1,active.horizon,5,state.mode)))}${line('Linear accrual · '+active.horizon+'/84 days',rate(linear))}${line('Half allocation',rate(price(active.horizon,state.drop/2)))}${line('84 days',rate(price(84,state.drop)))}</table>${selected.slug==='lofty'?'<p>Phase 2 joint refits · FARM in 256/500</p>':''}<form id="matrix"><h2>Return robustness</h2><label>Qualification (%) <input name="share" type="number" value="100" min="0" max="100" required></label><label>Holding days <input name="days" type="number" value="${active.horizon}" min="1" required></label><label>Extra fees ($) <input name="fee" type="number" value="0" min="0" step="any" required></label><label><input name="linear" type="checkbox" ${state.mode==='linear'?'checked':''}> Linear accrual</label><button type="reset">Reset case</button><output aria-live="polite"></output></form><h2>Top 5 by net / hour</h2><table class="ladder">${top.map(r=>line(esc(r.name),signed(verdictFor(r).perHour)+'/h')).join('')}</table><h2>Conditional cap · model selection</h2><p>Coefficient sign held in 100 refits · size ${V.sign_hold_size}% · growth ${V.sign_hold_growth}%</p><table class="ladder">${$('valueladder').innerHTML}</table>`;
      const form = $('matrix'), fields = form.elements;
      function update() {
        const result = simulate(fields.share.valueAsNumber/100,fields.days.valueAsNumber,fields.fee.valueAsNumber,fields.linear.checked?'linear':'full');
        form.querySelector('output').value = form.checkValidity() ? `${rate(result)} · ${Math.round(result.hours*60)} active minutes` : 'Enter valid scenario values';
      }
      form.oninput = update;
      form.onreset = event => {
        event.preventDefault();
        for (const input of form.querySelectorAll('input')) {
          if (input.type==='checkbox') input.checked = input.defaultChecked;
          else input.value = input.defaultValue;
        }
        update();
      };
      form.onsubmit = event => event.preventDefault();
      update();
    }
    renderDetail();
    var fTvl = rows.reduce(function (s, r) { return s + r.tvl_usd; }, 0);
    var fImp = rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    $('count').textContent = rows.length + ' of ' + R.rows.length + ' rows · ' + fmtUsd(fTvl) + ' TVL · ' + fmtUsd(fImp) + ' sum of row estimates' + (gapN ? ' · Showing ' + range : '');
    $('rows').innerHTML = disp.map(function (r) {
      if (!r) return '<tr class="gap"><td colspan="8">⋮ ' + gapN + ' collapsed</td></tr>';
      var v = verdictFor(r);
      var badge = r.group === 'watchlist' ? '<span class="badge">watchlist</span>' : r.group === 'off-list' ? '<span class="badge off">off-list</span>' : '';
      if (state.sel === r.slug && !pin.hidden) badge = `<span class="sub2">Selected case · value #${r.rank}</span>`;
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.sel === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="num">' + r.rank + (r.rank_min != null ? '<span class="sub2">' + r.rank_min + '–' + r.rank_max + '</span>' : '') + '</td>' +
        '<td><button type="button" class="nm">' + esc(r.name) + '</button>' + badge + family(r) + '<span class="sub2">' + (state.chain ? 'Budget assumption: ' + esc(r.budget_network) + ' · ' : '') + esc(r.category || '') + ' · ' + fmtUsd(r.tvl_usd) + ' · ' + (r.age_days == null ? 'age ?' : fmtAge(r.age_days)) + '</span></td>' +
        '<td class="num">' + (r.change_7d==null?'—':fmtPct(r.change_7d/100)) + '</td>' +
        '<td class="num">' + fmtUsd(r.fitted_value_usd) + '</td>' +
        '<td class="num">× ' + (r.launch_odds * 100).toFixed(1) + '%</td>' +
        '<td class="num">≈ <b>' + fmtUsd(r.implied_value_usd) + '</b><span class="sub2">' + fmtUsd(r.implied_p25_usd) + '–' + fmtUsd(r.implied_p75_usd) + '</span></td>' +
        '<td class="num"><span class="verdict ' + v.verdict + '">' + v.verdict + '</span><span class="sub2">' + signed(v.net) + ' net · ' + signed(v.perHour) + '/h</span></td>' +
        '<td class="num plan">' + planVerb(r.category) + '</td></tr>';
    }).join('');
    sizeBoard();
    $('rows').querySelectorAll('tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function (e) { if (e.target.closest('details')) return; state.sel = tr.getAttribute('data-slug'); renderTable(); if (state.tab === 'all') $('detail').scrollIntoView(); });
    });
  }
  function sizeBoard() {
    const wrap = document.querySelector('.tablewrap');
    const table = wrap.firstElementChild;
    const selected = table.querySelector('.sel');
    const start = $('decision').hidden ? 1 : Math.max(1,(selected?.rowIndex || 1)-18);
    const last = table.rows[Math.min(table.rows.length-1,start+($('decision').hidden ? 14 : 19))];
    const shift = last?.rowIndex ? table.rows[start].offsetTop-table.rows[1].offsetTop : 0;
    wrap.style.maxHeight = last?.rowIndex ? Math.ceil(last.offsetTop + last.offsetHeight - shift + 2) + 'px' : '';
    if (table.querySelector('tr.gap')) wrap.scrollTop = 0; else if (start>1) wrap.scrollTop = shift;
  }
  window.addEventListener('resize', sizeBoard);
  function breakEvenHtml(row, v) {
    var A = v.drop, C = v.gasAndFees + v.capital, H = v.hours;
    var conditional = v.drop * row.fitted_value_usd / row.implied_value_usd;
    if (!A) return '<p>No allocation at these controls.</p>';
    return `<p>Wallet payout needed: ${(100*C/A).toFixed(2)}% to break even, ${(100*(C+25*H)/A).toFixed(2)}% for FARM. Fees ${cash(v.gasAndFees)}, capital ${cash(v.capital)} unqualified. Payout ${cash(conditional)} before status weight.</p>`;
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
      var stateNote = (pert && pert.tvl_usd < row.tvl_usd) ? 'Pause pre-entry / exit review held' : '—';
      return { label: label, implied: imp, horizon: hz, net: l.net, perHour: l.perHour, verdict: l.verdict, state: stateNote };
    }
    var altTicket = state.ticket === 25000 ? 1000 : 25000;
    var sc = [
      scenario('As-is', null, null, null),
      scenario('Qualification halved (q=50%)', null, null, state.drop * 0.5),
      scenario('TVL −30%', Object.assign({}, row, { tvl_usd: row.tvl_usd * 0.7 }), null, null),
      scenario('Growth +20 pts', Object.assign({}, row, { change_7d: (row.change_7d == null ? 0 : row.change_7d) + 20 }), null, null),
      scenario('Ticket ' + fmtInt(altTicket), null, altTicket, null),
    ];
    if (horizonFor(row) !== 84) sc.push(scenario('Horizon fixed at 84 days', null, null, null, 84));
    var html = '<h3 id="senshead">What moves it — ' + esc(row.name) + (state.tab !== 'all' ? ' (' + state.tab + ' filter)' : '') + '</h3><table class="mini"><tr><th>Scenario</th><th>Implied</th><th>Horizon</th><th>Net</th><th>Net / hour</th><th>Verdict</th><th>State</th></tr>';
    sc.forEach(function (s) {
      html += '<tr><td>' + esc(s.label) + '</td><td class="num">' + fmtUsd(s.implied) + '</td><td class="num">' + s.horizon + 'd</td><td class="num">' + signed(s.net) + '</td><td class="num">' + signed(s.perHour) + '</td><td><span class="verdict ' + s.verdict + '">' + s.verdict + '</span></td><td>' + esc(s.state) + '</td></tr>';
    });
    html += '</table><p class="fitline">Lower TVL lifts share. Review exit on drawdown.</p>';
    return html;
  }
  function netEquation(v) {
    return `${cash(v.drop)} − ${cash(v.gasAndFees)} − ${cash(v.capital)} = ${signed(v.net)}`;
  }
  function netGridHtml(r,v){var h='<h3>Net by share</h3><table class="mini"><tr><th>Drop</th><th>$1,000</th><th>$5,000</th><th>$25,000</th></tr>';[.05,.1,.2].forEach(function(d){h+='<tr><td>'+d*100+'%</td>';[1e3,5e3,25e3].forEach(function(t){var l=verdictFor(r,v.horizon,d,state.mode,t);h+='<td class="num"'+(d===state.drop&&t===state.ticket?' style="background:var(--mint);font-weight:700"':'')+'>'+signed(l.net)+'</td>';});h+='</tr>';});return h+'</table>';}
  function renderDetail() {
    var d = $('detail');
    var row = R.rows.find(function (r) { return r.slug === state.sel; });
    if (!row) { d.hidden = true; return; }
    var v = verdictFor(row);
    const factors = priceFactors(row);
    const millions = x => '$' + (x/1e6).toFixed(3) + 'M';
    var breakdown = [
      ['Base × TVL × growth', `${millions(factors[0])} × ${factors[1].toFixed(5)} × ${factors[2].toFixed(5)}`],
      ['Cond. cap', fmtInt(row.fitted_value_usd)],
      ['× Peer odds', (row.launch_odds * 100).toFixed(4) + '%'],
      ['Odds logit', row.odds_logit],
      ['Implied = fitted × odds', '<b>' + fmtInt(row.implied_value_usd) + '</b>'],
      ['P25–P75', fmtUsd(row.implied_p25_usd) + ' – ' + fmtUsd(row.implied_p75_usd)],
    ];
    const plan = stepsFor(row);
    const steps = plan.map(text => '<li>' + esc(text) + '</li>').join('');
    const peers = R.refit_traded.slice().sort((a,b) => Math.abs(Math.log(a.tvl/row.tvl_usd)) - Math.abs(Math.log(b.tvl/row.tvl_usd))).slice(0,3);
    const leg = v.gasEach + .001 * state.ticket;
    const quote = quotes.get(quoteKey(row)) || [0,0,0,0];
    const phases = [
      ['Before funding',0,35],
      ['Entry',5*v.gasEach + leg,35],
      [`Weekly ×${v.weeks}`,v.weeks*v.gasEach,10*v.weeks],
      [`Day ${v.horizon}`,leg,20]
    ];
    if (quote.some(Boolean)) phases.splice(1,0,['Optional trial / exit quotes',quote[0]*v.gasEach+quote[1]+quote[2]*state.tbill/365,quote[3]]);
    const weights = window.EVIDENCE.status.sensitivity[row.slug];
    const source = weights ? ` Zero-age / training-age average: ${weights.map(w => w.toFixed(3)+' · '+fmtInt(Math.round(factors.reduce((a,b)=>a*b)*w))).join(' / ')}.` : '';
    const wallet = `${fmtInt(row.implied_value_usd)} × ${percent(state.drop)} assumed allocation × (${fmtInt(state.ticket)} / ${fmtInt(row.tvl_usd)} TVL)${state.mode === 'linear' ? ` × ${Math.min(84,v.horizon)}/84` : ''} ≈ ${cash(v.drop)}`;
    d.innerHTML = '<header class="research"><button class="close" type="button" id="detailclose">Close</button><h3>Research</h3><h2>' + esc(row.name) + ' · #' + row.rank + ' by implied value · ' + signed(v.net) + ' net · ' + signed(v.perHour) + '/h · ' + v.verdict + ' at ' + fmtInt(state.ticket) + ' / ' + v.horizon + ' days</h2></header>' +
      '<p class="meta">Snapshot · ' + esc(row.category) + ' · ' + esc(row.chains.join(', ')) + ' · TVL ' + fmtUsd(row.tvl_usd) + ' · 7d ' + (row.change_7d == null ? '—' : fmtPct(row.change_7d/100)) + ' · ' + fmtAge(row.age_days) + ' · Assumptions · ' + scenarioSummary() + '</p>' +
      (row.slug==='lofty'?'<p><b>Why Lofty: </b>At defaults: top-ranked FARM (#20), largest FARM pool ($101M). The four fastest farms pay $87–$122/h on pools under $12M — small-pool rates.</p>':'') +
      family(row) + '<div class="detailgrid"><section><h3>Price arithmetic</h3><table class="mini">' +
      breakdown.map(b => '<tr><td>'+b[0]+'</td><td>'+b[1]+'</td></tr>').join('') + '</table><p>Growth input ' + (row.change_7d ?? 0).toFixed(4) + '%'+(row.change_7d == null ? ' (missing growth · substituted 0%)' : row.change_7d>120 ? ' (capped at +120%)' : row.change_7d<-60 ? ' (capped at -60%)' : '')+'. Age/category affect odds only. ' + (row.age_days == null ? 'Missing age · substituted 0 days.' : '') + source + '</p><h3>Nearest peers</h3><table class="mini"><tr><th>Peer</th><th>TVL</th><th>Traded cap</th><th>Actual / LOO cap</th></tr>' +
      peers.map(p => '<tr><td>'+esc(p.name)+'</td><td>'+fmtUsd(p.tvl)+'</td><td>'+fmtUsd(p.mcap)+'</td><td>×'+p.loo_ratio.toFixed(2)+'</td></tr>').join('') + `</table></section><section><h3>To the wallet</h3><p id="wallet">${wallet}</p><div class="ledger"><small>Wallet allocation − fees − capital cost</small><strong class="${v.net<0?'loss':''}">${netEquation(v)}</strong><b>${signed(v.perHour)}/h · ${v.verdict}</b></div>${breakEvenHtml(row,v)}${netGridHtml(row, v)}</section></div>
      <h3>Execution budget · ${v.txCount} transactions · ${Math.round(v.hours*60)} minutes</h3><table class="mini" id="phases"><tr><th>When</th><th>Cash cost</th><th>Minutes</th></tr>${phases.map(([when,cost,time]) => `<tr><td>${when}</td><td>${cash(cost)}</td><td>${time}</td></tr>`).join('')}</table><p>Headroom ${signed(v.net-25*v.hours)} = net − $25 × hours. Linear accrual at ${Math.min(v.horizon,84)}/84 pays ${signed(verdictFor(row,v.horizon,state.drop,'linear').perHour)}/h.</p><details><summary>Trial and exit quotes</summary><p>Extra costs for this row and scenario only.</p>${[['tx','Transactions'],['fees','Other ($)'],['capital','Extra capital × days ($-days)'],['minutes','Minutes']].map(([id,label],i) => `<label>${label} <input type="number" id="quote-${id}" min="0" step="any" value="${quote[i]}"></label>`).join(' ')}<button id="applyquote">Apply</button><p id="quoted"></p></details><details open><summary>Execution steps</summary><ol class="plan">${steps}</ol></details><details><summary>Stress tests</summary>${sensitivityHtml(row)}</details>`;
    function trial() {
      return [...d.querySelectorAll('input')].map(el => Math.max(0,el.valueAsNumber || 0));
    }
    function preview() {
      const cost = trial();
      const at = ticket => farmLedger(row.implied_value_usd,row.tvl_usd,row.chains,ticket,v.horizon,state.drop,state.tbill,state.mode,cost);
      const result = at(state.ticket), fixed = at(0), slope = (result.net-fixed.net)/state.ticket;
      $('quoted').textContent = `${signed(result.net)} net · ${signed(result.perHour)}/h. Min ticket for $25/h at these costs: ${slope > 0 ? fmtInt(Math.ceil((25*result.hours-fixed.net)/slope)) : 'unreachable'}. Requote at size.`;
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
    $('chain').innerHTML = '<option value="">All listed chains (budget uses first)</option>' + chains.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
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
    var head = 'rank,slug,name,category,chains,tvl_usd,change_7d,age_days,group,launch_odds,fitted_value_usd,implied_value_usd,implied_p25_usd,implied_p75_usd,verdict,net_usd,net_per_hour_usd,qualification,execution_status,budget_network,farm_steps';
    var lines = sortedRows(filteredRows()).map(function (r) {
      var v = verdictFor(r);
      return [r.rank, r.slug, '"' + r.name.replace(/"/g, '""') + '"', '"' + (r.category || '').replace(/"/g, '""') + '"', '"' + r.chains.join(';') + '"', r.tvl_usd, r.change_7d == null ? '' : r.change_7d, r.age_days == null ? '' : r.age_days, r.group, r.launch_odds.toFixed(4), r.fitted_value_usd, r.implied_value_usd, r.implied_p25_usd, r.implied_p75_usd, v.verdict, v.net.toFixed(2), v.perHour.toFixed(2),state.mode,r.execution_status,'"' + r.budget_network.replace(/"/g,'""') + '"','"' + JSON.stringify(stepsFor(r)).replace(/"/g,'""') + '"'].join(',');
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
      out.farm_steps = stepsFor(r);
      out.qualification = state.mode;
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
