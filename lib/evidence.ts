import { median, ols, quantile, type Snapshot, type RadarData } from './model.ts';

import { statusEvidence } from './status-evidence.ts';

// Frozen replay: dated order (snapshot order breaks ties), outer index modulo 5.
// The challenger must improve both inner median fold errors to replace the blend.
export function buildEvidence(snapshot: Snapshot, data: RadarData) {
  const priced = snapshot.protocols.filter(p => (p.mcap_usd ?? 0) > 0).map(p => ({
    p, y: Math.log(p.mcap_usd!), ratio: Math.log(p.mcap_usd! / p.tvl_usd),
    x: [1, Math.log(p.tvl_usd / 1e8), Math.max(-.6, Math.min(1.2, (p.change_7d ?? 0) / 100)), Number(p.chains.includes('Base'))]
  }));
  type Rows = typeof priced;
  function trim(rows: Rows, reference = rows) {
    const center = median(reference.map(r => r.ratio));
    const rms = Math.sqrt(reference.reduce((s,r) => s + (r.ratio-center)**2, 0) / reference.length);
    return rows.filter(r => Math.abs(r.ratio-center) <= 2.5*rms);
  }
  const dated = priced.filter(r => r.p.listed_at).sort((a,b) => a.p.listed_at!.localeCompare(b.p.listed_at!));
  const fitted = trim(dated, priced);
  function evaluate(rows: Rows, strict: boolean) {
    function residuals(train: Rows, test: Rows, challenger: boolean) {
      const sample = strict ? trim(train) : train;
      const fit = (width: number, ridge = 0) => ols(sample.map(r => r.x.slice(0,width)), sample.map(r => r.y), ridge);
      const size = fit(2), growth = fit(challenger ? 4 : 3), ridge = challenger ? fit(3,16) : [];
      return test.map(r => {
        const dot = (b: number[]) => b.reduce((s,v,i) => s + v*r.x[i],0);
        const blend = (dot(size) + dot(growth))/2;
        return r.y - (challenger ? (blend + dot(ridge))/2 : blend);
      });
    }
    const loo = (train: Rows, challenger: boolean) => train.flatMap((r,i) => residuals(train.filter((_,j) => i !== j), [r], challenger));
    const fold = (e: number) => Math.exp(Math.abs(e));
    function scores(train: Rows, challenger: boolean) {
      const cut = Math.floor(.7*train.length);
      return [loo(train,challenger), residuals(train.slice(0,cut),train.slice(cut),challenger)].map(errors => median(errors.map(fold)));
    }
    const nested: number[] = [], fixed: number[] = [], choices: boolean[] = [];
    for (let k = 0; k < 5; k++) {
      const train = rows.filter((_,i) => i%5 !== k), test = rows.filter((_,i) => i%5 === k);
      const base = scores(train,false), ridge = scores(train,true);
      const select = ridge.every((score,i) => score < base[i]);
      choices.push(select);
      nested.push(...residuals(train,test,select));
      fixed.push(...residuals(train,test,false));
    }
    const cut = Math.floor(.7*rows.length), old = rows.slice(0,cut), recent = rows.slice(cut);
    const calibration = loo(old,false), errors = residuals(old,recent,false);
    const lo = quantile(calibration,.1), hi = quantile(calibration,.9);
    return {n:rows.length, cut, ridge:scores(rows,true), choices, nested:median(nested.map(fold)), fixed:median(fixed.map(fold)), tail:quantile(errors.map(fold),.75), hits:errors.filter(e => e >= lo && e <= hi).length};
  }
  const kept = new Set(fitted.map(r => r.p.slug));
  const buckets = new Map(data.accounting.flatMap(g => g.slugs.map(slug => [slug,g] as const)));
  const records = snapshot.protocols.filter(p => !buckets.get(p.slug)!.key.startsWith('ranked-')).map(p => ({
    name:p.name, slug:p.slug, cap:p.mcap_usd, reason:(p.mcap_usd ?? 0) > 0 ? kept.has(p.slug) ? 'Price training peer' : p.listed_at ? 'Price exclusion · extreme cap/TVL' : 'Price exclusion · missing date' : buckets.get(p.slug)!.label
  }));
  return {records, status:statusEvidence(snapshot,data), fitted:evaluate(fitted,false), dated:evaluate(dated,true)};
}
