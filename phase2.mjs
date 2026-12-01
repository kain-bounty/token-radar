// Run after building out/ from the same snapshot. Writes research tables to the supplied directory.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {ageDays, farmLedger, fitLogistic, fnv1a, growthFrac, hasToken, horizonForRow, median, mulberry32, ols, parseSnapshot, quantile, WRAP_CATEGORIES} from './lib/model.ts';

const [input, dir] = process.argv.slice(2);
mkdirSync(dir, {recursive:true});
const all = parseSnapshot(readFileSync(input,'utf8')).protocols;
const builtJSON = file => JSON.parse(readFileSync('out/'+file,'utf8').replace(/^[^=]+=/,'').trim().replace(/;$/,''));
const board = builtJSON('data.js');
const dated = rows => rows.filter(p => p.listed_at).sort((a,b) => a.listed_at.localeCompare(b.listed_at));
const priced = all.filter(p => p.mcap_usd > 0 && p.tvl_usd > 0);
const eligible = all.filter(p => !WRAP_CATEGORIES.has(p.category));
const prices = dated(priced), statuses = dated(eligible);
assert.deepEqual([prices.length,statuses.length,board.rows.length],[95,447,211]);
const bySlug = new Map(all.map(p => [p.slug,p]));
const targets = board.rows.map(r => bySlug.get(r.slug));
const mean = xs => xs.reduce((a,b) => a+b,0)/xs.length;
const logSize = p => Math.log(p.tvl_usd/1e8);
const logCap = p => Math.log(p.mcap_usd);
const ratio = p => Math.log(p.mcap_usd/p.tvl_usd);
const dot = (b,x) => b.reduce((s,v,i) => s+v*x[i],0);
const hash = s => parseInt(fnv1a(s),16);
const family = p => p.slug.split('-')[0];
function partition(rows,key) {
  const groups = Map.groupBy(rows,key);
  return [...groups.values()].map(test => [rows.filter(p => !test.includes(p)), test]);
}
const cv = rows => partition(rows,(_,i) => i%5);
// Preserve the audit's dated price fold assignment and give shared slugs that same fold on status.
const outerFold = new Map(prices.map((p,i) => [p,i%5]));
statuses.filter(p => !outerFold.has(p)).forEach((p,i) => outerFold.set(p,i%5));
function splits(rows,missing) {
  const cut = Math.floor(.7*rows.length);
  return {five:partition(rows,p => outerFold.get(p)),category:partition(rows,p => p.category),family:partition(rows,p => hash(family(p))%5),newer:[[rows.slice(0,cut),rows.slice(cut)]],undated:[[rows,missing]]};
}
function trim(rows,reference=rows) {
  const center = median(reference.map(ratio));
  const limit = 2.5*Math.sqrt(mean(reference.map(p => (ratio(p)-center)**2)));
  return rows.filter(p => Math.abs(ratio(p)-center)<=limit);
}
function valueFit(train,mode='blend') {
  const rows = mode==='untrimmed' ? train : trim(train);
  const donor = mode.startsWith('control') ? p => rows[hash(mode+'/'+p.slug)%rows.length] : p => p;
  const x = p => [1,logSize(p),growthFrac(donor(p)),+p.chains.includes('Base')];
  const X = rows.map(x), y = rows.map(logCap);
  const fit = (n,k=0) => ols(X.map(v => v.slice(0,n)),y,k);
  const size = fit(2), growth = fit(mode==='ridge' ? 4 : 3);
  const ridge = mode==='ridge' && fit(3,16);
  const blend = v => (dot(size,v)+dot(growth,v))/2;
  const offsets = new Map();
  if (mode==='category') for (const [cat,group] of Map.groupBy(rows,p => p.category)) {
    offsets.set(cat,group.reduce((s,p) => s+logCap(p)-blend(x(p)),0)/(group.length+16));
  }
  const predict = p => {
    const v = x(p);
    if (mode==='size') return dot(size,v);
    if (ridge) return (blend(v)+dot(ridge,v))/2;
    return blend(v)+(offsets.get(p.category) ?? 0);
  };
  return Object.assign(predict,{growth:growth[2]/2});
}
const age = p => Math.log1p((ageDays(p) ?? 0)/365);
function statusFit(train,mode='five') {
  const counts = new Map();
  for (const p of train) counts.set(p,(counts.get(p) ?? 0)+1);
  const positives = train.filter(hasToken).length;
  const cats = new Map([...Map.groupBy(train,p => p.category)].map(([cat,g]) => [cat,[g.length,g.filter(hasToken).length]]));
  const design = (p,a,exclude) => {
    const removed = exclude*(+hasToken(p));
    const prior = (positives-removed)/(train.length-exclude);
    const [n,y] = cats.get(p.category) ?? [0,0];
    const m = mode==='shrink32' ? 32 : 10;
    const share = (y-removed+m*prior)/(n-exclude+m);
    const x = [1,a,a*a,share,logSize(p),growthFrac(p)];
    if (mode==='seven') x.push(Math.log(Math.max(1,p.chains.length)),+p.chains.includes('Base'));
    return x;
  };
  const beta = fitLogistic(train.map(p => design(p,age(p),counts.get(p))),train.map(p => +hasToken(p)));
  // Also exclude a scored candidate's own copies if it occurs in the status fit.
  return (p,a=age(p)) => 1/(1+Math.exp(-dot(beta,design(p,a,counts.get(p) ?? 0))));
}
// Gate a prespecified challenger on both central and mean loss inside the outer training set.
function nestedFit(train,task) {
  const price = task==='price';
  const fit = price ? valueFit : statusFit;
  const [base,trial] = price ? ['blend','ridge'] : ['five','seven'];
  const loss = mode => cv(train).flatMap(([a,b]) => {
    const pred = fit(a,mode);
    return b.map(p => price ? Math.abs(logCap(p)-pred(p)) : (Number(hasToken(p))-pred(p))**2);
  });
  const a=loss(base), b=loss(trial);
  return fit(train,median(b)<median(a) && mean(b)<mean(a) ? trial : base);
}
const controls = Array.from({length:20},(_,i) => 'control'+(i+1));
const records = [];
const summaries = [];
const valueSplits = splits(prices,priced.filter(p => !p.listed_at));
valueSplits.loo = prices.map(p => [prices.filter(q => q!==p),[p]]);
function collect(task,split,mode,predictions,baselines) {
  const rows = predictions.map(({p,error,hits=[]},i) => {
    const comparisons = baselines.map(b => {assert.equal(p,b[i].p); return error-b[i].error;});
    return {slug:p.slug,error,hits,comparisons};
  });
  const errors = rows.map(r => r.error);
  const result = {task,split,mode,n:rows.length,score:task==='price' ? median(errors.map(Math.exp)) : mean(errors),
    delta:baselines.map((_,i) => mean(rows.map(r => r.comparisons[i]))),wins:baselines.map((_,i) => rows.filter(r => r.comparisons[i]<0).length),
    hits:rows[0].hits.map((_,i) => rows.filter(r => r.hits[i]).length)};
  summaries.push(result);
  for (const r of rows) records.push([task,split,mode,r.slug,r.error,...r.hits]);
}
for (const [split,folds] of Object.entries(valueSplits)) {
  const modes = ['blend','size','ridge','untrimmed','category','nested',...controls];
  const results = new Map();
  for (const mode of modes) {
    const predictions = [];
    for (const [train,test] of folds) {
      const fitMode = rows => mode==='nested' ? nestedFit(rows,'price') : valueFit(rows,mode);
      const fit = fitMode(train);
      const residuals = cv(train).flatMap(([a,b]) => {const predict=fitMode(a); return b.map(p => logCap(p)-predict(p));});
      const bands = [.25,.75,.1,.9].map(q => quantile(residuals,q));
      for (const p of test) {
        const e = logCap(p)-fit(p);
        predictions.push({p,error:Math.abs(e),hits:[+(e>=bands[0] && e<=bands[1]),+(e>=bands[2] && e<=bands[3])]});
      }
    }
    results.set(mode,predictions);
  }
  for (const [mode,rows] of results) collect('price',split,mode,rows,[results.get('blend'),results.get('size')]);
}
const oddsSplits = splits(statuses,eligible.filter(p => !p.listed_at));
for (const [split,folds] of Object.entries(oddsSplits)) {
  let base;
  for (const mode of ['five','seven','shrink32','nested',...(split==='newer'||split==='undated'?['zeroAge','averageAge']:[])]) {
    const rows = folds.flatMap(([train,test]) => {
      const predict = mode==='nested' ? nestedFit(train,'status') : statusFit(train,mode), ages = train.map(age);
      return test.map(p => {
        const pr = mode==='averageAge' ? mean(ages.map(a => predict(p,a))) : predict(p,mode==='zeroAge'?0:age(p));
        return {p,error:(pr-(+hasToken(p)))**2};
      });
    });
    base ??= rows;
    collect('status',split,mode,rows,[base]);
  }
}
function ranking(price,odds) {
  return targets.map(p => {
    const cap = Math.exp(price(p)), weight = Math.min(.99,Math.max(.01,odds(p)));
    const implied = Math.round(cap*weight);
    const farm = farmLedger(implied,p.tvl_usd,p.chains,5000,horizonForRow(weight)).verdict==='FARM';
    return {slug:p.slug,cap,implied,weight,farm};
  }).sort((a,b) => b.implied-a.implied || a.slug.localeCompare(b.slug));
}
const draws = 500, rng = mulberry32(20261115);
const union = [...new Set([...prices,...statuses])];
const priceSet = new Set(prices), statusSet = new Set(statuses);
const stats = new Map(targets.map(p => [p.slug,{caps:[],ranks:[],farm:0}]));
const coefs=[];
const changes = {};
function compareDecisions(mode,base,trial) {
  const totals = changes[mode] ??= {draws:0,leader:0,top10Lost:0,farmFlips:0};
  const farms = new Map(base.map(r => [r.slug,r.farm]));
  const top = new Set(base.slice(0,10).map(r => r.slug));
  totals.draws++;
  totals.leader += +(base[0].slug!==trial[0].slug);
  totals.top10Lost += trial.slice(0,10).filter(r=>!top.has(r.slug)).length;
  totals.farmFlips += trial.filter(r=>r.farm!==farms.get(r.slug)).length;
}
for (let i=0;i<draws;i++) {
  const sample = union.map(() => union[Math.floor(rng()*union.length)]);
  const priceRows = sample.filter(p => priceSet.has(p)), statusRows = sample.filter(p => statusSet.has(p));
  const price = valueFit(priceRows), odds = statusFit(statusRows);
  const ranked = ranking(price,odds);
  for (const mode of ['size','ridge','untrimmed','category',controls[i%controls.length]]) {
    compareDecisions(mode.startsWith('control')?'rotating control':mode,ranked,ranking(valueFit(priceRows,mode),odds));
  }
  for (const mode of ['seven','shrink32']) compareDecisions(mode,ranked,ranking(price,statusFit(statusRows,mode)));
  const ages = statusRows.map(age);
  compareDecisions('missing age average',ranked,ranking(price,p=>p.listed_at ? odds(p) : mean(ages.map(a=>odds(p,a)))));
  coefs.push(price.growth);
  ranked.forEach((r,i) => {const s=stats.get(r.slug); s.caps.push(r.cap); s.ranks.push(i+1); s.farm+=+r.farm;});
}
const csv = (file,rows) => writeFileSync(join(dir,file),rows.map(row => row.join(',')).join('\n')+'\n');
const full = ranking(valueFit(prices),statusFit(statuses));
const seven = ranking(valueFit(prices),statusFit(statuses,'seven'));
csv('stability.csv',[['slug','v10_rank','conditional_usd_frozen','conditional_usd_p05','conditional_usd_p50','conditional_usd_p95','rank_min','rank_max','top10_count','farm_count','draws'],...board.rows.map(r => {
  const s = stats.get(r.slug);
  return [r.slug,r.rank,Math.round(full.find(p=>p.slug===r.slug).cap),...[.05,.5,.95].map(q => Math.round(quantile(s.caps,q))),Math.min(...s.ranks),Math.max(...s.ranks),s.ranks.filter(n=>n<=10).length,s.farm,draws];
})]);
// Exact historical diagnostic conditions: fixed 92, no retrimming, fixed v10 status weights.
const legacy = trim(prices,priced);
const weights = new Map(board.rows.map(r => [r.slug,r.launch_odds]));
let wins=0,maxMove=0;
for (const omit of legacy) {
  const ranked=ranking(valueFit(legacy.filter(p => p!==omit),'untrimmed'),p=>weights.get(p.slug));
  wins+=+(ranked[0].slug==='usdd');
  ranked.forEach((r,i)=> {maxMove=Math.max(maxMove,Math.abs(board.rows.find(p=>p.slug===r.slug).rank-i-1));});
}
assert.deepEqual([legacy.length,wins,maxMove],[92,92,36]);
const evidence=builtJSON('evidence.js');
assert.deepEqual([evidence.status.topSeven[0],evidence.status.topSeven[2],evidence.status.farmFlips.length],['veda','usdd',4]);
const frozenOdds=statusFit(statuses), leaders={}, fullRanks=new Map(full.map((r,i)=>[r.slug,i+1]));
let frozenMaxMove=0;
for (const omit of prices) {
  const ranked=ranking(valueFit(prices.filter(p=>p!==omit)),frozenOdds);
  leaders[ranked[0].slug]=(leaders[ranked[0].slug] ?? 0)+1;
  ranked.forEach((r,i)=>{frozenMaxMove=Math.max(frozenMaxMove,Math.abs(fullRanks.get(r.slug)-i-1));});
}
const diagnostic = {frozenLoo:{leaders,maxMove:frozenMaxMove},changes,extremes:prices.filter(p=>!legacy.includes(p)).map(p=>p.slug),overlap:prices.filter(p=>statusSet.has(p)).length,union:union.length,coefficient:valueFit(prices).growth,se:Math.sqrt(mean(coefs.map(v=>(v-mean(coefs))**2))),positive:coefs.filter(v=>v>0).length,interval:[.05,.95].map(q=>quantile(coefs,q)),full:full.slice(0,3),seven:seven.slice(0,3),flips:seven.filter(r=>full.find(p=>p.slug===r.slug).farm!==r.farm).map(r=>r.slug),legacy:{wins,maxMove,flips:evidence.status.farmFlips}};
writeFileSync(join(dir,'summary.json'),JSON.stringify({summaries,diagnostic},null,2));
csv('validation.csv',[['task','split','model','slug','loss','hit50','hit80'],...records.map(r=>r.length===5?[...r,'','']:r)]);
