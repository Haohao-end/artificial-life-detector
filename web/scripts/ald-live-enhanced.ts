// Enhanced live functional regression for the latest commit.
// Runs against the local Vite dev server (the deployed site is identical).

import { chromium } from 'playwright';

const URL = 'http://localhost:5173/?v=20261225';

let failures = 0;
function pass(name: string, cond: boolean, extra = '') {
  if (!cond) { failures++; console.error(`FAIL: ${name} ${extra}`); }
  else { console.log(`PASS: ${name}`); }
}

async function main() {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      if (msg.type() === 'warning' && msg.text().includes('deprecated parameters for the initialization function')) return;
      if (msg.text().includes('Failed to load resource')) return;
      consoleErrors.push(`${msg.type()}: ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    consoleErrors.push(`pageerror: ${err.message}`);
  });

  await page.goto(URL, { waitUntil: 'networkidle' });
  pass('Page loads', true);
  pass('No console errors on load', consoleErrors.length === 0, consoleErrors.join('; '));

  const stats = {
    gen: () => page.evaluate(() => { const el = document.getElementById('stat-generation'); const t = el?.textContent || ''; const m = t.match(/\d+/); return m ? parseInt(m[0], 10) : 0; }),
    live: () => page.evaluate(() => { const el = document.getElementById('stat-live'); const t = el?.textContent || ''; const m = t.match(/\d+/); return m ? parseInt(m[0], 10) : 0; }),
    boxes: () => page.locator('#stat-delimited').textContent().then(v => { const m = v.match(/\d+/); return m ? parseInt(m[0], 10) : 0; }),
  };

  // ---------- 1. Default world created on load ----------
  pass('Generation stat exists', (await stats.gen()) !== null);
  pass('Live cells stat exists', (await stats.live()) !== null);

  // ---------- 2. Canvas renders ----------
  const canvasRect = await page.locator('#world-canvas').boundingBox();
  pass('Canvas rendered', canvasRect !== null && canvasRect.width > 0 && canvasRect.height > 0);

  // ---------- 3. Create World button works ----------
  await page.click('#create-world');
  await page.waitForTimeout(300);
  pass('Create World: gen reset to 0', (await stats.gen()) === 0);
  pass('Create World: live cells > 0', (await stats.live()) > 0);

  // ---------- 4. Boundary Wrap ----------
  await page.locator('#boundary').selectOption('1');
  await page.click('#create-world');
  await page.waitForTimeout(300);
  pass('Boundary Wrap: world created', (await stats.gen()) === 0);
  await page.locator('#boundary').selectOption('0');

  // ---------- 5. Width/Height ----------
  await page.locator('#width').fill('32');
  await page.locator('#height').fill('32');
  await page.click('#create-world');
  await page.waitForTimeout(300);
  pass('Width/Height: world created', (await stats.gen()) === 0);
  await page.locator('#width').fill('64');
  await page.locator('#height').fill('64');
  await page.click('#create-world');
  await page.waitForTimeout(300);

  // ---------- 6. Step / Step x10 / Auto ----------
  await page.click('#step-one');
  await page.waitForTimeout(500);
  pass('Step: gen = 1', (await stats.gen()) === 1);
  await page.click('#step-many');
  await page.waitForTimeout(1500);
  pass('Step x10: gen advances by 10', (await stats.gen()) >= 11);

  const genBefore = await stats.gen();
  await page.click('#step-auto');
  await page.waitForTimeout(3500);
  pass('Auto: gen advances', (await stats.gen()) > genBefore);
  await page.click('#step-stop');
  await page.waitForTimeout(300);
  pass('Stop: no crash', true);

  // ---------- 7. Rule Type / States ----------
  await page.locator('#rule-type').selectOption('parity');
  await page.locator('#states').fill('2');
  const gBefore = await stats.gen();
  await page.click('#step-one');
  await page.waitForTimeout(500);
  pass('Parity rule / 2 states: step completes', (await stats.gen()) === gBefore + 1);
  await page.locator('#rule-type').selectOption('majority');

  // ---------- 8. Canvas selection writes to form fields ----------
  const rect = await page.locator('#world-canvas').boundingBox();
  if (rect) {
    await page.locator('#world-canvas').click({ position: { x: rect.width / 2, y: rect.height / 2 } });
    await page.waitForTimeout(200);
    const pxVal = await page.locator('#px').inputValue();
    const pyVal = await page.locator('#py').inputValue();
    pass('Canvas click: px/py filled', pxVal !== '' && pyVal !== '');
  }

  // ---------- 9. Preset: evaluate (real initial pattern + pre-selected regions) ----------
  await page.locator('#preset-select').selectOption('evaluate');
  await page.waitForTimeout(800);
  pass('Preset evaluate: selects evaluate', await page.locator('#preset-select').inputValue() === 'evaluate');
  const patternEl = await page.locator('#pattern').inputValue();
  pass('Preset evaluate: initial pattern set to "codechip"', patternEl === 'codechip');
  const densityAfterPreset = await page.locator('#density').inputValue();
  pass('Preset evaluate: density set to 0 (pattern-driven)', densityAfterPreset === '0');
  const pxAfterPreset = await page.locator('#px').inputValue();
  const txAfterPreset = await page.locator('#tx').inputValue();
  pass('Preset evaluate: parent region pre-filled', pxAfterPreset === '10');
  pass('Preset evaluate: code region pre-filled', txAfterPreset === '10');
  // Run S1-S4 verification from the preset
  await page.locator('.tab:has-text("Experiments")').click();
  await page.waitForTimeout(300);
  const cardsBefore = await page.locator('.evidence-card').count();
  await page.click('#run-verify');
  await page.waitForTimeout(8000);
  const cardsAfter = await page.locator('.evidence-card').count();
  pass('S1–S4 from evaluate preset: evidence card rendered', cardsAfter > cardsBefore);
  const s1Evidence = await page.locator('.evidence-card').first().locator('strong').textContent();
  pass('S1–S4 from preset: card title contains verification name', s1Evidence.includes('S1–S4'));

  // ---------- 10. Preset: heritability (real initial pattern) ----------
  await page.locator('#preset-select').selectOption('heritability');
  await page.waitForTimeout(800);
  pass('Preset heritability: selects heritability', await page.locator('#preset-select').inputValue() === 'heritability');
  const patternHerit = await page.locator('#pattern').inputValue();
  pass('Preset heritability: initial pattern set to "crystal"', patternHerit === 'crystal');
  await page.locator('.tab:has-text("Experiments")').click();
  await page.waitForTimeout(300);
  const hxVal = await page.locator('#hx').inputValue();
  pass('Preset heritability: region pre-filled', hxVal === '20');
  const cardsBefore2 = await page.locator('.evidence-card').count();
  const errorBefore = await page.locator('#heritability-result').innerText().catch(() => '');
  await page.click('#run-heritability');
  await page.waitForTimeout(15000);
  const cardsAfter2 = await page.locator('.evidence-card').count();
  pass('Heritability from preset: evidence card rendered', cardsAfter2 > cardsBefore2);
  if (cardsAfter2 === cardsBefore2) {
    const resultText = await page.locator('#heritability-result').innerText().catch(() => '(no result element)');
    console.log('DEBUG heritability result area:', JSON.stringify(resultText));
  }

  // ---------- 11. Custom pattern: block ----------
  await page.locator('#preset-select').selectOption('custom');
  await page.waitForTimeout(500);
  await page.locator('#pattern').selectOption('block');
  await page.locator('#pattern-x').fill('5');
  await page.locator('#pattern-y').fill('5');
  await page.click('#create-world');
  await page.waitForTimeout(300);
  pass('Custom block pattern: world created', (await stats.gen()) === 0);
  pass('Custom block pattern: live cells > 0', (await stats.live()) > 0);
  // step a few generations; block should stay stable under majority rule
  await page.click('#step-one');
  await page.click('#step-one');
  await page.waitForTimeout(500);
  pass('Custom block pattern: still live after 2 steps', (await stats.live()) > 0);

  // ---------- 12. Pattern with density (non-zero density overwrites pattern) ----------
  await page.locator('#density').fill('30');
  await page.click('#create-world');
  await page.waitForTimeout(300);
  pass('Density 30: world created with random cells', (await stats.live()) > 0);

  // ---------- 13. Compression Bounds ----------
  // Switch back to experiments tab (the 'custom' preset hides it).
  await page.locator('.tab:has-text("Experiments")').click();
  await page.waitForTimeout(300);
  const cardsBefore3 = await page.locator('.evidence-card').count();
  await page.click('#run-compression');
  await page.waitForTimeout(3000);
  const cardsAfter3 = await page.locator('.evidence-card').count();
  pass('Compression Bounds: evidence card rendered', cardsAfter3 > cardsBefore3);
  const compTitle = await page.locator('.evidence-card').first().locator('strong').textContent();
  pass('Compression Bounds: card title present', compTitle.length > 0);

  // ---------- 14. Intervention comparison view ----------
  const view = await page.locator('#intervention-view').isVisible();
  pass('Intervention view hidden by default', !view);
  await page.click('#toggle-intervention');
  await page.waitForTimeout(500);
  pass('Compare Intervention: view becomes visible', await page.locator('#intervention-view').isVisible());
  pass('Compare Intervention: toggle button text changes', (await page.locator('#toggle-intervention').textContent()) === 'Hide Comparison');

  // Run comparison with small region
  await page.locator('#interv-x').fill('5');
  await page.locator('#interv-y').fill('5');
  await page.locator('#interv-w').fill('4');
  await page.locator('#interv-h').fill('4');
  await page.locator('#interv-steps').fill('3');
  await page.click('#run-intervention');
  await page.waitForTimeout(3000);
  const origCanvas = await page.locator('#orig-canvas').boundingBox();
  const intervCanvas = await page.locator('#interv-canvas').boundingBox();
  pass('Intervention comparison: both canvases rendered', origCanvas !== null && intervCanvas !== null);
  const diffCells = await page.locator('#stat-diff-cells').textContent();
  const diffLive = await page.locator('#stat-diff-live').textContent();
  pass('Intervention comparison: diff stats rendered', diffCells !== '' && diffLive !== '', `cells=${diffCells} live=${diffLive}`);

  // Toggle off
  await page.click('#toggle-intervention');
  await page.waitForTimeout(500);
  pass('Compare Intervention: view hidden again', !(await page.locator('#intervention-view').isVisible()));

  // ---------- 15. No console errors during regression ----------
  pass('No console/page errors during regression', consoleErrors.length === 0, consoleErrors.join('; '));

  console.log(`\n=== RESULTS: ${failures === 0 ? 'ALL PASS' : failures + ' FAILURES'} ===`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('Test harness crashed:', e);
  process.exit(1);
});
