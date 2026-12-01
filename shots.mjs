import assert from 'node:assert/strict';
import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const raw = mkdtempSync(join(tmpdir(), 'token-radar-captures-'));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1440 } });
  await page.goto(pathToFileURL(join(process.cwd(), 'out/dashboard/index.html')).href);
  async function capture(name, anchor, items) {
    await page.locator(anchor).evaluate(el => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 12));
    for (const selector of items) {
      const visible = await page.locator(selector).first().evaluate(el => {
        const r = el.getBoundingClientRect();
        const point = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
        return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && el.contains(point);
      });
      assert(visible, `${name}: clipped ${selector}`);
    }
    if (anchor !== '#detail') {
      const ranks = await page.locator('.board').evaluate(table => {
        const top = table.tHead.getBoundingClientRect().bottom;
        const bottom = Math.min(innerHeight,table.parentElement.getBoundingClientRect().bottom - 1);
        return [...table.tBodies[0].rows].flatMap(row => {
          if (row.classList.contains('gap')) return [];
          const r = row.getBoundingClientRect();
          if (Math.min(r.bottom,bottom) - Math.max(r.top,top) < 1) return [];
          if (r.top < top-1 || r.bottom > bottom+1) throw Error('Partial row: '+row.textContent);
          return Number(row.cells[0].childNodes[0].textContent);
        });
      });
      assert.deepEqual(ranks,anchor === '.head' ? Array.from({length:15},(_,i)=>i+1) : [88,93,97,76,68,79,99,117,94,39,20,127,169,58]);
    }
    const source = join(raw, name), dest = join('screenshots', name);
    await page.screenshot({ path: source });
    execFileSync('python3', ['-c', `
from PIL import Image
import struct, sys, zlib
im = Image.open(sys.argv[1]).convert('RGB')
w,h = im.size
pixels = im.tobytes()
def chunk(kind, data):
    return struct.pack('>I',len(data)) + kind + data + struct.pack('>I',zlib.crc32(kind+data))
rows = b''.join(b'\\0'+pixels[i:i+3*w] for i in range(0,len(pixels),3*w))
with open(sys.argv[2],'wb') as f:
    f.write(b'\\x89PNG\\r\\n\\x1a\\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(rows,9))+chunk(b'IEND',b''))
assert Image.open(sys.argv[2]).convert('RGB').tobytes() == pixels
`, source, dest]);
    assert(statSync(dest).size <= 512 * 1024, name + ' exceeds cap');
    console.log(name, statSync(source).size, '→', statSync(dest).size, 'bytes, RGB verified');
  }
  assert(await page.locator('#validation details').first().getAttribute('open') !== null);
  await capture('1-board.png', '.head', ['h1','#coverage','#split','#checks','#controlline','#scenario','#rows tr:nth-child(1) td:last-child','#rows tr:nth-child(15) .nm','#rows tr:nth-child(15) td:last-child','[aria-sort="descending"]','#prices tr:last-child','#bands','#probability','#oddsladder tr:nth-child(2)','#oddsladder tr:last-child']);
  await page.click('tr[data-slug="lofty"] .nm');
  await page.getByText('Stress tests and break-even allocation', {exact:true}).click();
  await capture('2-detail.png', '#detail', ['#detail h2','#wallet','.ledger','.detailgrid table:nth-of-type(2) tr:last-child','#phases tr:last-child','#phases + p','#senshead + table tr:last-child','.fitline']);
  await page.click('#scenario'); await page.click('#reset');
  const farm = () => page.click('[data-tab="FARM"]');
  const lofty = () => page.click('tr[data-slug="lofty"] .nm');
  const cleared = async () => assert(await page.locator('#detail').isHidden() && await page.locator('#decision').isHidden());
  await farm(); await lofty(); await page.click('[data-tab="SKIP"]'); await cleared();
  await farm(); await lofty(); await page.fill('#q', 'no-matching-protocol'); await cleared();
  assert.equal(await page.locator('#rows tr').count(), 0);
  await page.fill('#q', ''); await lofty(); await page.click('#dropctl [data-v="0.035"]'); await cleared();
  await page.click('#reset'); await farm(); await lofty();
  for (const amount of ['+$50.43', '+$27.51/h', '+$7.71/h', '+$2.02/h']) assert((await page.locator('#decision').innerText()).includes(amount));
  await page.click('#scenario');
  const rates = await page.locator('#rows .verdict + .sub2').allTextContents();
  const hourly = rates.map(text => Number(text.match(/\+\$([\d,.]+)\/h/)[1].replaceAll(',', '')));
  assert.deepEqual(hourly, hourly.slice().sort((a,b) => b-a));
  const result = page.locator('#matrix output');
  for (const [name,value,expected] of [['fee','5','+$24.78/h · MARGINAL'],['share','50','+$7.71/h · MARGINAL'],['days','84','+$2.02/h · MARGINAL · 210 active minutes']]) {
    await page.fill(`#matrix [name=${name}]`,value);
    assert((await result.innerText()).includes(expected));
    await page.click('#matrix button');
    assert((await result.innerText()).includes('+$27.51/h · FARM · 110 active minutes'));
  }
  await page.check('#matrix [name=linear]');
  assert((await result.innerText()).includes('−$5.49/h · SKIP'));
  await page.click('#matrix button');
  assert.equal(await page.locator('#decision .ladder').nth(1).locator('tr').first().innerText(),'MetalX Swap\t+$121.94/h');
  await capture('3-filtered.png', '#board', ['[data-tab="FARM"]','#count','#scenario','[aria-sort="descending"]','#matrix output','#decision .ladder:last-child tr:last-child','#rows tr:nth-child(10) .nm','#rows tr:nth-child(15) td:last-child','#rows tr.gap','#rows tr.sel .nm','#rows tr.sel + tr .nm']);
  await page.click('[data-tab="all"]'); await page.click('#scenario');
  await page.fill('#q','a');
  const board = page.locator('.tablewrap');
  await board.evaluate(el => { el.scrollTop = 420; });
  await farm(); await page.fill('#q','lofty'); await lofty();
  await page.click('[data-tab="all"]');
  assert.equal(await page.inputValue('#q'),'a');
  assert.equal(await page.locator('th[aria-sort="descending"] button').getAttribute('data-key'),'implied');
  assert.equal(await board.evaluate(el => el.scrollTop),420);
  console.log('Raw captures:', raw);
} finally { await browser.close(); }
