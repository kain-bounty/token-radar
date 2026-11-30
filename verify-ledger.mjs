// Verifies every board row's 9 farm steps sum to its ledger (gas, fees, time)
// by parsing the step strings in out/board.json. Run: node verify-ledger.mjs
import { parseSnapshot, buildBoard, farmLedger } from './lib/model.ts';
import { readFileSync } from 'node:fs';

const snap = parseSnapshot(readFileSync(process.env.HOME + '/workspace/makefun/token-radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
const { rows } = buildBoard(snap);
const money = (s) => {
  const m = s.match(/\$([\d,]+\.\d+|\d+)/g);
  return m ? m.map((x) => parseFloat(x.slice(1).replace(/,/g, ''))) : [];
};
let bad = 0;
for (const r of rows) {
  const l = farmLedger(r.implied_value_usd, r.tvl_usd, r.chains, 5000, r.horizon_days, 0.10, 0.04);
  const steps = r.farm_steps;
  const fund = money(steps[2].split('Cost:')[1])[0];
  const dep = money(steps[3].split('Cost:')[1]);
  const wk = money(steps[4].split('Cost:')[1])[0];
  const red = money(steps[7].split('Cost:')[1]);
  const gasSum = fund + dep[0] + wk * l.weeks + red[0];
  const feeSum = (dep[1] || 0) + (red[1] || 0);
  const t = (s) => {
    const m = s.match(/Time: (\d+) minutes/);
    return m ? +m[1] : 0;
  };
  const tWk = steps[4].match(/Time: (\d+) minutes a week/);
  const timeSum = t(steps[0]) + t(steps[1]) + t(steps[2]) + t(steps[3]) + (+tWk[1]) * l.weeks + t(steps[6]) + t(steps[7]);
  const ok = Math.abs(gasSum + feeSum - l.gasAndFeesUsd) < 0.02 && Math.abs(timeSum / 60 - l.hours) < 0.01;
  if (!ok) {
    bad++;
    if (bad <= 3) console.log('MISMATCH', r.slug, 'gas+fees', (gasSum + feeSum).toFixed(2), 'vs', l.gasAndFeesUsd.toFixed(2), 'hours', (timeSum / 60).toFixed(2), 'vs', l.hours.toFixed(2));
  }
}
console.log('rows checked:', rows.length, 'mismatches:', bad);
