import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { farmLedger } from './lib/model.ts';

export function checkPlan(row, ticket, share, bill) {
  const days = row.horizon_days;
  const l = farmLedger(row.implied_value_usd, row.tvl_usd, row.chains, ticket, days, share, bill);
  const steps = row.farm_steps;
  assert.equal(steps.length, 9);
  const minutes = [15,10,15,10,20,10,0,20];
  const gas = l.gasUsd / l.txCount;
  const costs = [0,0,gas*5,0,gas+0.001*ticket,gas,0,gas+0.001*ticket];
  let total = 0, time = 0;
  for (const [i, step] of steps.slice(0,-1).entries()) {
    const [, fee, duration] = step.match(/ Cost: (.+)\. Time: (.+)\.$/) || [];
    const cost = fee?.startsWith('no fee') ? 0 : Number(fee?.match(/^\$([\d.]+)/)?.[1]);
    const mins = duration === 'no time' ? 0 : Number(duration?.match(/^(\d+) minutes/)?.[1]);
    const weekly = i === 5;
    if (weekly) {
      assert(step.startsWith(`Weekly x${l.weeks}:`));
      assert(fee.endsWith('a week') && duration.endsWith('a week'));
    }
    assert.equal(Math.round(cost*100), Math.round(costs[i]*100), `step ${i+1} cash`);
    assert.equal(mins, minutes[i], `step ${i+1} minutes`);
    total += cost * (weekly ? l.weeks : 1);
    time += mins * (weekly ? l.weeks : 1);
  }
  assert.equal(Math.round(total*100), Math.round(l.gasAndFeesUsd*100));
  assert.equal(time, Math.round(l.hours*60));
  assert(steps[7].startsWith(`Day ${days}:`));
  const money = n => '$' + n.toFixed(2);
  for (const phrase of [`${money(l.gasAndFeesUsd)} gas and fees`, `${money(l.capitalChargeUsd)} capital charge`, `for ${days} days`, `${l.hours.toFixed(1)} h of work`, `(${Number((share*100).toFixed(1))}% of`, `Cost: ${money(l.gasAndFeesUsd+l.capitalChargeUsd)} all-in`, `Time: ${l.hours.toFixed(1)} hours`]) assert(steps[8].includes(phrase), phrase);
  assert(steps[8].includes(`against an expected drop of ${money(l.expectedDropUsd)} (`), 'expected drop');
  const signed = n => (n < 0 ? '−' : '+') + money(Math.abs(n));
  const decision = `Net ${signed(l.netUsd)}, ${signed(l.netPerHourUsd)} an hour. Verdict: ${l.verdict}.`;
  assert(steps[8].includes(`). ${decision} Cost:`), decision);
  return l;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {rows} = JSON.parse(readFileSync(process.argv[2] || 'out/board.json'));
  let bad = 0;
  for (const row of rows) {
    try { checkPlan(row,5000,0.1,0.04); }
    catch (error) { if (++bad <= 5) console.error('MISMATCH',row.slug,error.message); }
  }
  console.log(rows.length,'emitted plans checked;',bad,'mismatches');
  // LOO-corrected board (category encoding excludes each row's own record), tuples in emitted board order.
  const digest = hash('sha256',JSON.stringify(rows.map(r => [r.rank,r.slug,r.implied_value_usd,r.horizon_days])));
  assert.equal(digest,'c05be917be724a56f933029274aa4f39a51c3c8280b1c95defa26a5ba400fab1','v3 rank/slug/dollars/horizon');
  process.exitCode = bad ? 1 : 0;
}
