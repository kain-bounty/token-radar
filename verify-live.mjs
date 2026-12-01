import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { boardPlan } from './lib/model.ts';
import { checkPlan } from './verify-ledger.mjs';

function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i+1] === '"') { cell += c; i++; }
      else quoted = !quoted;
    } else if (!quoted && (c === ',' || c === '\n')) {
      row.push(cell); cell = '';
      if (c === '\n') { rows.push(row); row = []; }
    } else cell += c;
  }
  assert(!quoted && !row.length && !cell);
  const headers = rows.shift();
  return rows.map(fields => { assert.equal(fields.length,headers.length); return Object.fromEntries(headers.map((k,i) => [k,fields[i]])); });
}
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const url = pathToFileURL(resolve('out/dashboard/index.html')).href;
  const dataURL = pathToFileURL(resolve('out/data.js')).href;
  const data = readFileSync('out/data.js','utf8');
  async function fixture(script) {
    await page.unroute(dataURL);
    await page.route(dataURL,route => route.fulfill({contentType:'text/javascript',body:data+'\n'+script}));
    await page.goto(url);
    await page.waitForSelector('#rows tr');
    return page.locator('#checks .down').allTextContents();
  }
  const disk = JSON.parse(readFileSync(process.argv[2] || 'out/board.json'));
  const baseline = new Map(disk.rows.map(row => [row.slug,row]));
  function sameSteps(expected, actual, slug, output) {
    assert.equal(actual.length,expected.length,`${slug} ${output} step count`);
    expected.forEach((text,i) => assert.equal(actual[i],text,`${slug} ${output} step ${i+1}`));
  }
  assert.deepEqual(await fixture(''),[]);
  const dollars = await fixture('RADAR.rows[0].implied_value_usd++;');
  for (const text of ['exact dollars','sum','checksum']) assert(dollars.some(s=>s.includes(text)));
  const slugs = await fixture("RADAR.rows.find(r=>r.group==='watchlist').slug='fixture-substitute';");
  for (const text of ['official','checksum','buckets']) assert(slugs.some(s=>s.includes(text)));
  await fixture(`RADAR.rows[0].name += ', "quoted"';`);
  console.log('Integrity fixtures:', dollars, slugs);
  await page.click('#scenario');
  async function download(id) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#'+id)]);
    return readFileSync(await dl.path(),'utf8');
  }
  const cases = [[5000,null,.10,50.43,27.51],[25000,null,.10,270.14,147.35],[5000,84,.10,7.07,2.02],[25000,84,.10,73.36,20.96],[5000,null,.035]];
  for (const [ticket,horizon,share,net,rate] of cases) {
    await page.click('#reset');
    for (const [id,v] of [['ticket',ticket],['drop',share],['horizon',horizon ?? '']]) {
      const button = page.locator(`#${id}ctl [data-v="${v}"]`);
      await button.click(); assert.equal(await button.getAttribute('aria-pressed'),'true');
    }
    await page.click('[data-slug="lofty"] .nm');
    const csv = parseCSV(await download('csv'));
    const {controls,rows} = JSON.parse(await download('json'));
    assert.equal(controls.ticket_usd,ticket); assert.equal(controls.drop_share,share); assert.equal(controls.horizon_days_override,horizon);
    assert.equal(rows.length,211); assert.equal(csv.length,rows.length);
    assert(csv[0].name.includes(', "quoted"'));
    const details = await page.evaluate(() => {
      const plans = {};
      for (const row of window.RADAR.rows) {
        document.querySelector(`[data-slug="${CSS.escape(row.slug)}"] .nm`).click();
        plans[row.slug] = Array.from(document.querySelectorAll('.plan li'),li => li.textContent);
      }
      document.querySelector('[data-slug="lofty"] .nm').click();
      return plans;
    });
    const defaultDays = new Map(JSON.parse(readFileSync('out/board.json')).rows.map(r=>[r.slug,r.horizon_days]));
    for (const [i,row] of rows.entries()) {
      if (ticket === 5000 && horizon === null && share === .10) sameSteps(baseline.get(row.slug).farm_steps,details[row.slug],row.slug,'detail vs board');
      sameSteps(details[row.slug],row.farm_steps,row.slug,'JSON vs detail');
      sameSteps(details[row.slug],JSON.parse(csv[i].farm_steps),row.slug,'CSV vs detail');
      const l = checkPlan(row,ticket,share,.04);
      assert.equal(row.horizon_days,horizon ?? defaultDays.get(row.slug));
      for (const [key,n] of Object.entries({gas_and_fees_usd:l.gasAndFeesUsd,capital_charge_usd:l.capitalChargeUsd,expected_drop_usd:l.expectedDropUsd,hours:l.hours,net_usd:l.netUsd,net_per_hour_usd:l.netPerHourUsd})) assert.equal(row[key],+n.toFixed(2));
      for (const key of ['slug','name','verdict','net_usd','net_per_hour_usd']) assert.equal(String(row[key]),String(typeof row[key] === 'number' ? +csv[i][key] : csv[i][key]));
      assert.equal(row.verdict,l.verdict);
    }
    const lofty = rows.find(r=>r.slug==='lofty');
    const shown = await page.locator('.ledger').innerText();
    const cash = n => '$' + n.toFixed(2);
    const netText = '+' + cash(lofty.net_usd), rateText = '+' + cash(lofty.net_per_hour_usd) + '/h';
    assert(shown.includes(`${cash(lofty.expected_drop_usd)} − ${cash(lofty.gas_and_fees_usd)} − ${cash(lofty.capital_charge_usd)} = ${netText}`));
    assert(shown.includes(rateText));
    const tableRow = page.locator('tr[data-slug="lofty"]');
    assert.equal(await tableRow.locator('.verdict + .sub2').textContent(), netText + ' net · ' + rateText);
    assert.equal(await page.locator('.plan li').count(), 9);
    assert.equal(await page.locator('#phases tr').count(), 5);
    if (net !== undefined) { assert.equal(lofty.net_usd,net); assert.equal(lofty.net_per_hour_usd,rate); }
    if (share === .035) { assert.equal(lofty.expected_drop_usd,25.41); assert((await page.locator('#detail').innerText()).includes('3.5% assumed allocation')); }
    if (horizon === 84 && ticket === 5000) assert.match(await page.locator('#controlline').innerText(),/26 \/ 81 \/ 104 · fixed 84 days 8 \/ 54 \/ 149/);
  }
  await page.locator('[data-key="name"]').press('Enter');
  assert.equal(await page.locator('th[aria-sort="ascending"] button').getAttribute('data-key'),'name');
  const board = page.locator('.tablewrap');
  await board.evaluate(el => { el.scrollTop = 3500; });
  assert.equal(await board.evaluate(el => el.scrollTop), 3500);
  await page.click('#reset');
  assert.equal(await page.locator('th[aria-sort="descending"] button').getAttribute('data-key'),'implied');
  assert.equal(await board.evaluate(el => el.scrollTop), 0);
  assert.equal(await page.locator('#rows tr').first().getAttribute('data-slug'), 'veda');
  await page.selectOption('#chain','Ethereum');
  const secondary = page.locator('[data-slug="usdd"]');
  assert.match(await secondary.innerText(),/Budget assumption: Tron/);
  await page.selectOption('#chain','');
  await page.fill('#q', 'no-matching-protocol');
  assert.deepEqual(parseCSV(await download('csv')), []);
  assert.deepEqual(JSON.parse(await download('json')).rows, []);
  await page.fill('#q', '');
  await page.locator('tr[data-slug="lightning-network"] .nm').press('Enter');
  assert.match(await page.locator('#detail').innerText(),/listing date unavailable/);
  await page.fill('#q','aera');
  await page.click('[data-slug="aera-v3"] .nm');
  assert.equal(await page.locator('#rows summary').count(),2);
  const related = page.locator('[data-slug="aera-v2"] summary');
  await related.click();
  const links = await page.locator('[data-slug="aera-v2"] details').innerText();
  for (const label of ['#35 aera-v3','#62 aera-v2','$7,329,025','$4,836,107','$12,165,132']) assert(links.includes(label));
  await related.click();
  assert.equal(await page.locator('#rows tr.sel').getAttribute('data-slug'),'aera-v3');
  const family = await page.locator('#detail').innerText();
  const evidence = page.locator('details').filter({has:page.locator('#peerquery')});
  await evidence.locator('summary').click();
  for (const [name,reason] of [['Across','Price training peer'],['Binance staked ETH','Out · liquid staking']]) {
    await page.fill('#peerquery',name);
    assert((await page.locator('#peerresults').innerText()).includes(reason));
  }
  await evidence.locator('summary').click();
  assert.equal(await page.inputValue('#q'),'aera');
  assert.equal(await page.locator('#rows tr').count(),2);
  assert.equal(await page.locator('#detail').innerText(),family);
  await page.fill('#q','Defi Saver Asset Management');
  await page.click('#rows .nm');
  assert.match(await page.locator('#detail').innerText(),/Missing age · substituted 0 days/);
  await page.click('#reset');
  await page.click('[data-tab="FARM"]');
  await page.click('[data-slug="lofty"] .nm');
  assert.match(await page.locator('#decision').innerText(),/−\$5\.49\/h/);
  assert.match(await page.locator('#planstats').innerText(),/107 positive net · 26 meet our fixed FARM bar of \$25 per active hour · 0 with linear accrual/);
  await page.getByText('Trial and exit quotes',{exact:true}).click();
  await page.fill('#quote-fees','5');
  assert.match(await page.locator('#quoted').innerText(),/\+\$45\.43 net · \+\$24\.78\/h/);
  await page.click('#applyquote');
  assert.match(await page.locator('#notice').innerText(),/MARGINAL.*24.78.*removed from FARM/);
  assert.equal(await page.locator('#rows tr').count(),25);
  assert(!(await download('csv')).includes('lofty'));
  assert(!(JSON.parse(await download('json')).rows.some(r=>r.slug==='lofty')));
  await page.click('[data-tab="all"]');
  await page.click('[data-slug="lofty"] .nm');
  assert.match(await page.locator('.ledger').innerText(),/24.78\/h · MARGINAL/);
  const exported = async () => JSON.parse(await download('json')).rows.find(r=>r.slug==='lofty');
  async function checkLoftyScenario(stored,verdict,rate) {
    const csv = parseCSV(await download('csv')).find(r=>r.slug==='lofty');
    const json = await exported();
    for (const record of [stored,csv,json]) {
      assert.equal(record.verdict,verdict);
      assert.equal(+record.net_per_hour_usd,rate);
    }
    sameSteps(stored.farm_steps,json.farm_steps,'lofty','JSON');
    sameSteps(stored.farm_steps,JSON.parse(csv.farm_steps),'lofty','CSV');
    sameSteps(stored.farm_steps,await page.locator('.plan li').allTextContents(),'lofty','detail');
    assert((await page.locator('.ledger').innerText()).includes(`${rate < 0 ? '−' : '+'}$${Math.abs(rate).toFixed(2)}/h · ${verdict}`));
  }
  await checkLoftyScenario(disk.scenarios.lofty.fee_5,'MARGINAL',24.78);
  assert.equal(parseCSV(await download('csv')).find(r=>r.slug==='lofty').verdict,'MARGINAL');
  await page.click('#ticketctl [data-v="25000"]');
  assert.equal((await exported()).net_per_hour_usd,147.35);
  await page.click('#ticketctl [data-v="5000"]');
  assert.equal((await exported()).net_per_hour_usd,24.78);
  await page.click('#modectl [data-v="linear"]');
  assert.match(await page.locator('#tabs').innerText(),/Farm 0\s*Marginal 49\s*Skip 162/);
  await checkLoftyScenario(disk.scenarios.lofty.linear,'SKIP',-5.49);
  assert.equal(parseCSV(await download('csv')).find(r=>r.slug==='lofty').net_per_hour_usd,'-5.49');
  await page.click('#modectl [data-v="full"]');
  assert.equal((await exported()).net_per_hour_usd,24.78);
  await page.getByText('Trial and exit quotes',{exact:true}).click();
  await page.fill('#quote-minutes','10');
  await page.click('#applyquote');
  await checkLoftyScenario(boardPlan(baseline.get('lofty'),'full',[0,5,0,10]),'MARGINAL',22.71);
  await page.click('#reset');
  await page.click('#modectl [data-v="linear"]');
  await page.click('#modectl [data-v="full"]');
  assert.match(await page.locator('#tabs').innerText(),/Farm 26\s*Marginal 81\s*Skip 104/);
  for (const r of JSON.parse(readFileSync('out/board.json')).rows.filter(r=>r.age_days==null || r.change_7d==null)) {
    await page.fill('#q',r.slug); await page.click('#rows .nm');
    const text = await page.locator('#detail').innerText();
    assert(text.includes('Zero-age / training-age average'));
    assert(text.includes(r.age_days==null ? 'substituted 0 days' : 'substituted 0%'));
  }
  console.log('Aera, nine missing inputs, 26/81/104 → 0/49/162, Lofty $5 → MARGINAL $24.78/h, filtered CSV/JSON and quote isolation passed');
  console.log('5 scenarios × 211 live plans and CSV/JSON rows passed; keyboard, Reset and missing age passed');
} finally { await browser.close(); }
