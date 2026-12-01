import { ageDays, growthFrac, WRAP_CATEGORIES, hasToken, fitLogistic, farmLedger, horizonForRow, type Snapshot, type SnapshotProtocol, type RadarData } from './model.ts';

export function statusEvidence(snapshot: Snapshot, data: RadarData) {
  const peers = snapshot.protocols.filter(p => !WRAP_CATEGORIES.has(p.category ?? ''));
  const dated = peers.filter(p => p.listed_at).sort((a,b) => a.listed_at!.localeCompare(b.listed_at!));
  type Rows = SnapshotProtocol[];
  const mean = (xs: number[]) => xs.reduce((a,b) => a+b,0)/xs.length;
  const age = (p: SnapshotProtocol) => Math.log1p((ageDays(p) ?? 0)/365);
  function fit(train: Rows, seven: boolean) {
    const prior = mean(train.map(p => +hasToken(p)));
    const groups = Map.groupBy(train,p => p.category);
    const shares = new Map([...groups].map(([category,group]) => [category,(group.filter(hasToken).length+10*prior)/(group.length+10)]));
    const design = (p: SnapshotProtocol,a: number) => {
      const x = [1,a,a*a,shares.get(p.category) ?? .5,Math.log(Math.max(1,p.tvl_usd)/1e8),growthFrac(p)];
      if (seven) x.push(Math.log(Math.max(1,p.chains.length)),+p.chains.includes('Base'));
      return x;
    };
    const beta = fitLogistic(train.map(p => design(p,age(p))),train.map(p => +hasToken(p)));
    return (p: SnapshotProtocol,a = age(p)) => 1/(1+Math.exp(-design(p,a).reduce((s,v,i) => s+v*beta[i],0)));
  }
  type Split = [Rows,Rows];
  const partition = (rows: Rows, keys: (string|number|null)[]): Split[] => [...new Set(keys)].map(k => [rows.filter((_,i) => keys[i]!==k),rows.filter((_,i) => keys[i]===k)]);
  const cv = (rows: Rows,k: number) => partition(rows,rows.map((_,i) => i%k));
  const later = (rows: Rows): Split[] => [[rows.slice(0,Math.floor(rows.length*.7)),rows.slice(Math.floor(rows.length*.7))]];
  function losses([train,test]: Split, seven: boolean, mask = '') {
    const predict = fit(train,seven), ages = train.map(age);
    return test.map(p => {
      const prediction = mask === 'average' ? mean(ages.map(a => predict(p,a))) : predict(p,mask === 'zero' ? 0 : age(p));
      return (prediction - +hasToken(p))**2;
    });
  }
  function paired(splits: Split[]) {
    const five = splits.flatMap(s => losses(s,false)), seven = splits.flatMap(s => losses(s,true));
    return {five:mean(five),seven:mean(seven),delta:mean(seven.map((v,i) => v-five[i])),n:five.length};
  }
  function replay(splits: Split[]) {
    const choices: boolean[] = [], nested: number[] = [], fixed: number[] = [];
    for (const split of splits) {
      const train = split[0];
      const choose = paired(cv(train,10)).delta < 0 && paired(later(train)).delta < 0;
      choices.push(choose); nested.push(...losses(split,choose)); fixed.push(...losses(split,false));
    }
    return {choices,nested:mean(nested),fixed:mean(fixed)};
  }
  const category = partition(dated,dated.map(p => p.category));
  const chain = partition(dated,dated.map(p => p.chains[0] ?? 'unknown'));
  const missing = peers.filter(p => !p.listed_at);
  const masked = [cv(dated,10),later(dated),[[dated,missing]] as Split[]].map(splits => ['zero','average'].map(mask => mean(splits.flatMap(s => losses(s,false,mask)))));
  const five = fit(dated,false), seven = fit(dated,true), sensitivity: Record<string, number[]> = {}, flips: string[] = [];
  const comparison = data.rows.map(r => {
    const p = peers.find(p => p.slug === r.slug)!;
    if (!p.listed_at || p.change_7d == null) sensitivity[p.slug] = [five(p,0),mean(dated.map(t => five(p,age(t))))];
    const weight = Math.max(.01,Math.min(.99,seven(p)));
    const price = Math.exp(data.value.intercept + data.value.slope_ln_tvl*Math.log(p.tvl_usd/1e8) + data.value.coef_growth*growthFrac(p));
    const implied = Math.round(price*weight);
    const farm = (value: number,days: number) => farmLedger(value,p.tvl_usd,p.chains,5000,days).verdict === 'FARM';
    if (farm(implied,horizonForRow(weight)) !== farm(r.implied_value_usd,r.horizon_days)) flips.push(p.slug);
    return {slug:p.slug,implied};
  }).sort((a,b) => b.implied-a.implied || a.slug.localeCompare(b.slug));
  return {ten:paired(cv(dated,10)),recent:paired(later(dated)),category:{...paired(category),...replay(category)},primaryChain:{...paired(chain),...replay(chain)},...replay(cv(dated,5)),masked,sensitivity,topFive:data.rows.slice(0,10).map(r=>r.slug),topSeven:comparison.slice(0,10).map(r=>r.slug),farmFlips:flips};
}
