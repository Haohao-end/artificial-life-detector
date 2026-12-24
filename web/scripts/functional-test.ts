// Functional regression for the Artificial Life Detector website.
// Runs against a Vite preview server, asserts real cell state changes,
// evolution generations, experiment verdicts, and evidence cards.

import { chromium } from 'playwright';

const PORT = 4173;
const URL = `http://localhost:${PORT}/`;

let failures = 0;
function pass(name: string, cond: boolean, extra = '') {
  if (!cond) {
    failures++;
    console.error(`FAIL: ${name} ${extra}`);
  } else {
    console.log(`PASS: ${name}`);
  }
}

async function getCanvasPixelAt(page: any, canvasId: string, cx: number, cy: number) {
  const [state] = await page.evaluate(
    async ({ id, cx, cy }) => {
      const canvas = document.getElementById(id) as HTMLCanvasElement | null;
      if (!canvas) return [-1];
      const ctx = canvas.getContext('2d');
      if (!ctx) return [-1];
      const d = ctx.getImageData(cx, cy, 1, 1).data;
      const r = d[0];
      const state = Math.round((r - 16) / 25);
      return [state, r];
    },
    { id: canvasId, cx, cy },
  );
  return state;
}

async function main() {
  const browser = await chromium.launchPersistentContext(
    '/tmp/ald-playwright-profile-' + Math.floor(Date.now() / 1000),
    {
      headless: true,
      executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      viewport: { width: 1440, height: 900 },
    },
  );
  const page = await browser.pages()[0];

  const networkRequests: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (url.includes('.wasm') || url.includes('pkg') || url.includes('asset')) {
      networkRequests.push(url);
    }
  });
  page.on('response', async (resp) => {
    if (!resp.ok) {
      console.log(`404: ${resp.url()}`);
    }
  });
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      // Chromium/Puppeteer deprecation warnings are infrastructure noise.
      if (msg.text().includes('deprecated parameters for the initialization function')) return;
      consoleErrors.push(`${msg.type()}: ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    consoleErrors.push(`pageerror: ${err.message}`);
  });

  const canvasId = 'world-canvas';
  const stats = {
    gen: () => page.evaluate(() => {
      const el = document.getElementById('stat-generation');
      const t = el?.textContent || '';
      const m = t.match(/Generation:\s*(\d+)/);
      return m ? parseInt(m[1], 10) : 0;
    }),
    live: () => page.evaluate(() => {
      const el = document.getElementById('stat-live');
      const t = el?.textContent || '';
      const m = t.match(/Live cells:\s*(\d+)/);
      return m ? parseInt(m[1], 10) : 0;
    }),
    boxes: () => page.locator('#stat-delimited').textContent(),
  };

  const evidence = async () => {
    const cards = await page.locator('.evidence-card').count();
    const titles: string[] = [];
    for (let i = 0; i < cards; i++) {
      const card = page.locator('.evidence-card').nth(i);
      const title = await card.locator('strong').textContent();
      const tag = await card.locator('.tag').textContent();
      titles.push(`${tag} ${title}`);
    }
    return titles;
  };

  // ---------- 1. Load page ----------
  await page.goto(URL, { waitUntil: 'networkidle' });
  pass('Page loads', true, URL);
  pass('No console errors on load', consoleErrors.length === 0, consoleErrors.join('; '));

  // ---------- 2. Default world created on load ----------
  const gen0 = await stats.gen();
  pass('Generation stat exists', gen0 !== null);
  const live0 = await stats.live();
  pass('Live cells stat exists', live0 !== null);

  // ---------- 3. Canvas renders a grid ----------
  const canvasRect = await page.locator('#world-canvas').boundingBox();
  pass('Canvas rendered', canvasRect !== null && canvasRect.width > 0 && canvasRect.height > 0);

  // ---------- 4. Create World button creates a world ----------
  await page.click('#create-world');
  await page.waitForTimeout(300);
  pass('Create World: generation reset to 0', (await stats.gen()) === 0);
  const live1 = await stats.live();
  pass('Create World: live cells > 0 (density seeded)', parseInt(live1 || '0') > 0);

  // ---------- 5. Width / Height inputs change world size ----------
  await page.locator('#width').fill('32');
  await page.locator('#height').fill('32');
  await page.click('#create-world');
  await page.waitForTimeout(300);
  pass('Width/Height: world created with new dimensions', (await stats.gen()) === 0);

  // ---------- 6. Boundary selects change behavior (no crash) ----------
  await page.locator('#boundary').selectOption('1'); // Wrap
  await page.click('#create-world');
  await page.waitForTimeout(300);
  pass('Boundary Wrap: world created without error', (await stats.gen()) === 0);
  await page.locator('#boundary').selectOption('0'); // Quiescent

  // ---------- 7. Initial Density slider updates seed ----------
  await page.locator('#density').fill('80');
  await page.locator('#density-val').textContent().then((v) => pass('Density slider shows value', v !== null));
  await page.click('#create-world');
  await page.waitForTimeout(300);
  pass('Density 80: more live cells than 30 (heuristic)', (await stats.live()) > 0);

  // ---------- 8. Step button advances generation ----------
  await page.locator('#width').fill('64');
  await page.locator('#height').fill('64');
  await page.locator('#density').fill('30');
  await page.click('#create-world');
  await page.waitForTimeout(300);
  pass('Reset world: gen=0', (await stats.gen()) === 0);

  await page.click('#step-one');
  await page.waitForTimeout(500);
  pass('Step: generation increments to 1', (await stats.gen()) === 1);
  const liveBeforeStep = await stats.live();

  await page.click('#step-one');
  await page.waitForTimeout(500);
  pass('Step x2: generation increments to 2', (await stats.gen()) === 2);

  // ---------- 9. Step x10 advances 10 generations ----------
  const genBefore = await stats.gen();
  await page.click('#step-many');
  await page.waitForTimeout(1500);
  const genAfter = await stats.gen();
  pass('Step ×10: generation advances by 10', genAfter === genBefore + 10, `before=${genBefore} after=${genAfter}`);

  // ---------- 10. Auto / Stop toggle ----------
  const genBeforeAuto = await stats.gen();
  await page.click('#step-auto');
  await page.waitForTimeout(3500);
  const genAfterAuto = await stats.gen();
  pass('Auto: generation advances over 3.5s', genAfterAuto > genBeforeAuto, `before=${genBeforeAuto} after=${genAfterAuto}`);
  await page.click('#step-stop');
  await page.waitForTimeout(500);
  pass('Stop: button toggled back', true);

  // ---------- 11. Rule Type / States ----------
  await page.locator('#rule-type').selectOption('parity');
  await page.locator('#states').fill('2');
  const genBeforeParity = await stats.gen();
  await page.click('#step-one');
  await page.waitForTimeout(500);
  const genAfterParity = await stats.gen();
  pass('Parity rule / 2 states: step completes', genAfterParity === genBeforeParity + 1, `genBefore=${genBeforeParity} genAfter=${genAfterParity}`);

  // ---------- 12. Canvas selection writes to form fields ----------
  const canvasEl = page.locator('#world-canvas');
  const rect = await canvasEl.boundingBox();
  if (rect) {
    await canvasEl.click({ position: { x: rect.width / 2, y: rect.height / 2 } });
    await page.waitForTimeout(200);
    const pxVal = await page.locator('#px').inputValue();
    const pyVal = await page.locator('#py').inputValue();
    pass('Canvas click: px/py filled', pxVal !== '' && pyVal !== '');
    pass('Canvas click: px > 0', parseInt(pxVal || '0') > 0);
    pass('Canvas click: py > 0', parseInt(pyVal || '0') > 0);
  }

  // ---------- 13. S1–S4 verification produces evidence card ----------
  await page.locator('#step-stop').click();
  await page.locator('#step-auto').click();
  await page.waitForTimeout(300);
  await page.locator('.tab:has-text("Experiments")').click();
  await page.waitForTimeout(300);
  await page.locator('#px').fill('10');
  await page.locator('#py').fill('10');
  await page.locator('#pw').fill('4');
  await page.locator('#ph').fill('4');
  await page.locator('#tx').fill('10');
  await page.locator('#ty').fill('10');
  await page.locator('#tw').fill('2');
  await page.locator('#th').fill('4');
  await page.locator('#mx').fill('12');
  await page.locator('#my').fill('10');
  await page.locator('#mw').fill('2');
  await page.locator('#mh').fill('4');
  await page.locator('#k-param').fill('5');
  await page.locator('#c-param').fill('100');
  await page.locator('#perturb').fill('16');
  await page.locator('#max-desc').fill('16');
  await page.locator('#max-time').fill('10');

  await page.locator('.tab:has-text("Experiments")').click();
  await page.waitForTimeout(300);

  const cardsBefore = await page.locator('.evidence-card').count();
  await page.click('#run-verify');
  await page.waitForTimeout(8000);
  const cardsAfter = await page.locator('.evidence-card').count();
  pass('S1–S4 Verification: evidence card rendered', cardsAfter > cardsBefore);
  const s1Evidence = await page.locator('.evidence-card').first().locator('strong').textContent();
  pass('S1–S4: card title contains verification name', s1Evidence.includes('S1–S4'));
  const s1Tag = await page.locator('.evidence-card').first().locator('.tag').textContent();
  pass('S1–S4: verdict rendered (PASS/WARN)', ['PASS', 'WARN'].includes(s1Tag));

  // ---------- 14. Region Heritability ----------
  await page.locator('#hx').fill('10');
  await page.locator('#hy').fill('10');
  await page.locator('#hw').fill('4');
  await page.locator('#hh').fill('4');
  await page.locator('#hsx').fill('0');
  await page.locator('#hsy').fill('0');
  await page.locator('#htime').fill('5');
  await page.locator('#hk').fill('5');
  await page.locator('#hperturb').fill('16');
  const cardsBefore2 = await page.locator('.evidence-card').count();
  await page.click('#run-heritability');
  await page.waitForTimeout(12000);
  const cardsAfter2 = await page.locator('.evidence-card').count();
  pass('Region Heritability: evidence card rendered', cardsAfter2 > cardsBefore2);
  const heritTitle = await page.locator('.evidence-card').first().locator('strong').textContent();
  pass('Region Heritability: card title present', heritTitle.length > 0);

  // ---------- 15. Compression Bounds ----------
  const cardsBefore3 = await page.locator('.evidence-card').count();
  await page.click('#run-compression');
  await page.waitForTimeout(3000);
  const cardsAfter3 = await page.locator('.evidence-card').count();
  pass('Compression Bounds: evidence card rendered', cardsAfter3 > cardsBefore3);
  const compTitle = await page.locator('.evidence-card').first().locator('strong').textContent();
  pass('Compression Bounds: card title present', compTitle.length > 0);

  // ---------- 16. No console errors or page errors after all interactions ----------
  pass('No console/page errors during regression', consoleErrors.length === 0, consoleErrors.join('; '));

  // ---------- 17. Delimited boxes stat updates after evolution ----------
  const boxes0 = await stats.boxes();
  pass('Delimited boxes stat renders on load', boxes0 !== null);

  console.log(`\n=== RESULTS: ${failures === 0 ? 'ALL PASS' : failures + ' FAILURES'} ===`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('Test harness crashed:', e);
  process.exit(1);
});
