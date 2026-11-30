// Live verification of the four control combos (14d/84d x $5k/$25k) for Lofty:
// the page, the CSV export and the JSON export must agree on verdict, net and
// net/hour, and the JSON must carry the live steps. Also checks the ticket
// buttons' aria-pressed state after a click. Run: node verify-live.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { readFileSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1440 } });
await page.goto('file://' + join(here, 'out', 'dashboard', 'index.html'));
await page.waitForSelector('#rows tr');
await page.waitForTimeout(400);

const expected = {
  '14d-5000': { net: 48.79, perHour: 26.61, verdict: 'FARM' },
  '14d-25000': { net: 261.95, perHour: 142.88, verdict: 'FARM' },
  '84d-5000': { net: 5.43, perHour: 1.55, verdict: 'MARGINAL' },
  '84d-25000': { net: 65.17, perHour: 18.62, verdict: 'MARGINAL' },
};

async function clickLofty() {
  await page.click('#rows tr[data-slug="lofty"]');
  await page.waitForSelector('#detail:not([hidden])');
  await page.waitForTimeout(200);
}
async function readLive() {
  const line = await page.evaluate(() => {
    const el = document.querySelector('#detail ol.plan + p.fitline');
    return el ? el.innerText : '';
  });
  const m = line.match(/expected drop \$([\d,.]+) . gas and fees \$([\d,.]+) . capital charge \$([\d,.]+) = net ([+−])([\d,.]+), ([+−])([\d,.]+) an hour over ([\d.]+) h of work\. Verdict: (\w+)/);
  if (!m) throw new Error('live line not parsed: ' + line);
  const num = (s) => parseFloat(s.replace(/,/g, ''));
  return {
    net: (m[4] === '−' ? -1 : 1) * num(m[5]),
    perHour: (m[6] === '−' ? -1 : 1) * num(m[7]),
    verdict: m[9],
  };
}
async function exportDownload(sel, name) {
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 10000 }),
    page.click(sel),
  ]);
  const path = join('/tmp', name);
  await dl.saveAs(path);
  return readFileSync(path, 'utf8');
}
function loftyCsv(text) {
  const line = text.split('\n').find((l) => l.includes(',lofty,'));
  const cols = line.split(',');
  return { verdict: cols[14], net: parseFloat(cols[15]), perHour: parseFloat(cols[16]) };
}
function loftyJson(text) {
  const doc = JSON.parse(text);
  const row = doc.rows.find((r) => r.slug === 'lofty');
  return {
    controls: doc.controls,
    verdict: row.verdict,
    net: row.net_usd,
    perHour: row.net_per_hour_usd,
    horizon: row.horizon_days,
    budgetStep: row.farm_steps[8],
  };
}
async function ticketPressed() {
  return await page.evaluate(() => {
    const out = {};
    document.querySelectorAll('#ticketctl button').forEach((b) => { out[b.textContent] = b.getAttribute('aria-pressed'); });
    return out;
  });
}

let fails = 0;
for (const [key, exp] of Object.entries(expected)) {
  const [hz, ticket] = key.split('-');
  await page.click('#reset');
  await page.waitForTimeout(200);
  if (ticket === '25000') {
    await page.click('#ticketctl button[data-v="25000"]');
    await page.waitForTimeout(200);
  }
  if (hz === '84d') {
    await page.click('#horizonctl button[data-v="84"]');
    await page.waitForTimeout(200);
  }
  await clickLofty();
  const live = await readLive();
  const csv = loftyCsv(await exportDownload('#csv', 'verify-board.csv'));
  const js = loftyJson(await exportDownload('#json', 'verify-board.json'));
  const pressed = await ticketPressed();
  const wantPressed = ticket === '25000' ? { '$1K': 'false', '$5K': 'false', '$25K': 'true' } : { '$1K': 'false', '$5K': 'true', '$25K': 'false' };
  // the page rounds values >= $100 to whole dollars for display (fmtUsd), so
  // its tolerance is 0.5 there; CSV/JSON carry two decimals (tolerance 0.02).
  const closePage = (a, b) => Math.abs(a - b) < (Math.abs(b) >= 100 ? 0.51 : 0.02);
  const close = (a, b) => Math.abs(a - b) < 0.02;
  const ok = closePage(live.net, exp.net) && closePage(live.perHour, exp.perHour) && live.verdict === exp.verdict
    && close(csv.net, exp.net) && close(csv.perHour, exp.perHour) && csv.verdict === exp.verdict
    && close(js.net, exp.net) && close(js.perHour, exp.perHour) && js.verdict === exp.verdict
    && js.horizon === (hz === '84d' ? 84 : 14)
    && JSON.stringify(pressed) === JSON.stringify(wantPressed)
    && js.controls.ticket_usd === +ticket
    && (hz === '84d' ? js.controls.horizon_days_override === 84 : js.controls.horizon_days_override === null);
  console.log(key, ok ? 'OK' : 'FAIL', 'page', live, 'csv', csv, 'json', { verdict: js.verdict, net: js.net, perHour: js.perHour, horizon: js.horizon }, 'pressed', pressed);
  if (!ok) fails++;
  if (key === '84d-5000') {
    // the headline bug: at 84d/$5k the JSON must NOT carry the 14-day defaults
    console.log('  84d-5000 JSON budget step:', js.budgetStep.slice(0, 160));
    console.log('  84d-5000 JSON controls:', JSON.stringify(js.controls));
  }
}
console.log(fails === 0 ? 'ALL 4 COMBOS AGREE' : fails + ' COMBO(S) FAILED');
await browser.close();
process.exit(fails === 0 ? 0 : 1);
