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
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  await page.goto(pathToFileURL(join(process.cwd(), 'out/dashboard/index.html')).href);
  async function capture(name, anchor) {
    await page.locator(anchor).evaluate(el => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 12));
    const items = name.startsWith('1') ? ['[data-tab="FARM"]','#count','[aria-sort="descending"]','#decision','#rows tr.sel .nm','#rows tr:nth-child(4) .nm'] : name.startsWith('2') ? ['#checks','#coverline','#formula','[aria-sort="descending"]','#rows tr:nth-child(3) .nm'] : ['#detail h2','.ledger','.detailgrid table:nth-of-type(2)','.detailgrid strong','.plan li:last-child'];
    for (const selector of items) {
      const visible = await page.locator(selector).first().evaluate(el => {
        const r = el.getBoundingClientRect();
        const point = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
        return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && el.contains(point);
      });
      assert(visible, `${name}: clipped ${selector}`);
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
  const farm = () => page.click('[data-tab="FARM"]');
  const lofty = () => page.click('tr[data-slug="lofty"] .nm');
  const cleared = async () => assert(await page.locator('#detail').isHidden() && await page.locator('#decision').isHidden());
  await farm(); await lofty(); await page.click('[data-tab="SKIP"]'); await cleared();
  await farm(); await lofty(); await page.fill('#q', 'no-matching-protocol'); await cleared();
  assert.equal(await page.locator('#rows tr').count(), 0);
  await page.fill('#q', ''); await lofty(); await page.click('#dropctl [data-v="0.035"]'); await cleared();
  await page.click('#reset'); await farm(); await lofty();
  for (const amount of ['+$48.79', '+$26.61/h', '+$7.26/h', '+$1.55/h']) assert((await page.locator('#decision').innerText()).includes(amount));
  await capture('1-filtered.png', '#tabs');
  await page.click('#reset'); await capture('2-board.png', '.head');
  await page.click('tr[data-slug="usdd"] .nm'); await capture('3-detail.png', '#detail');
  console.log('Raw captures:', raw);
} finally { await browser.close(); }
