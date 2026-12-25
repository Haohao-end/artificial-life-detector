// Visual acceptance for the updated live site.
// Loads the site and checks: layout integrity, preset behavior,
// intervention comparison, and no console errors.

import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

const URL = 'http://localhost:5173/?v=20261225-viz';
const OUT = '/tmp/ald-viz-20261225';
mkdirSync(OUT, { recursive: true });

let failures = 0;
function pass(name: string, cond: boolean, extra = '') {
  if (!cond) { failures++; console.error(`FAIL: ${name} ${extra}`); }
  else { console.log(`PASS: ${name}`); }
}

function screen(name: string, page: any) {
  page.screenshot({ path: join(OUT, `${name}.png`) });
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

  // 1. Default load
  await page.goto(URL, { waitUntil: 'networkidle' });
  screen('default', page);
  pass('Default load: no console errors', consoleErrors.length === 0, consoleErrors.join('; '));

  // 2. Layout check
  const layout = await page.evaluate(() => {
    const sidebar = document.querySelector('.sidebar')?.getBoundingClientRect();
    const viewport = document.querySelector('.viewport')?.getBoundingClientRect();
    const evidence = document.querySelector('.evidence-panel')?.getBoundingClientRect();
    const canvas = document.querySelector('canvas')?.getBoundingClientRect();
    return {
      sidebar: sidebar ? { x: Math.round(sidebar.x), w: Math.round(sidebar.width) } : null,
      viewport: viewport ? { x: Math.round(viewport.x), w: Math.round(viewport.width) } : null,
      evidence: evidence ? { x: Math.round(evidence.x), w: Math.round(evidence.width) } : null,
      canvas: canvas ? { x: Math.round(canvas.x), w: Math.round(canvas.width), h: Math.round(canvas.height) } : null,
      gapCanvasToEvidence: canvas && evidence ? Math.round(evidence.x - canvas.right) : null,
    };
  });
  pass('Layout: sidebar visible (280px)', layout.sidebar?.w === 280, `sidebar=${JSON.stringify(layout.sidebar)}`);
  pass('Layout: viewport after sidebar', layout.viewport?.x === 280, `viewport=${JSON.stringify(layout.viewport)}`);
  pass('Layout: evidence right of canvas', layout.gapCanvasToEvidence && layout.gapCanvasToEvidence >= -1, `gap=${layout.gapCanvasToEvidence}`);

  // 3. Default world created with random density
  const stats = await page.evaluate(() => ({
    gen: parseInt(document.getElementById('stat-generation')?.textContent || '0') || 0,
    live: parseInt(document.getElementById('stat-live')?.textContent || '0') || 0,
    boxes: parseInt(document.getElementById('stat-delimited')?.textContent || '0') || 0,
  }));
  pass('Default: gen=0', stats.gen === 0, `gen=${stats.gen}`);
  pass('Default: live cells > 0', stats.live > 0, `live=${stats.live}`);
  pass('Default: boxes stat renders', stats.boxes !== null, `boxes=${stats.boxes}`);

  // 4. Step
  await page.click('#step-one');
  await page.waitForTimeout(500);
  pass('Step: gen=1', (await page.locator('#stat-generation').textContent()).includes('1'));

  // 5. Step x10
  const before = await page.locator('#stat-generation').textContent();
  await page.click('#step-many');
  await page.waitForTimeout(1500);
  const after = await page.locator('#stat-generation').textContent();
  pass('Step x10: advances 10 generations', parseInt(after) >= parseInt(before) + 10, `before=${before} after=${after}`);

  // 6. Preset evaluate (real pattern + pre-selected regions)
  await page.locator('#preset-select').selectOption('evaluate');
  await page.waitForTimeout(800);
  const patternEval = await page.locator('#pattern').inputValue();
  pass('Preset evaluate: pattern=codechip', patternEval === 'codechip', `pattern=${patternEval}`);
  const densityEval = await page.locator('#density').inputValue();
  pass('Preset evaluate: density=0', densityEval === '0', `density=${densityEval}`);
  const pxEval = await page.locator('#px').inputValue();
  pass('Preset evaluate: px=10', pxEval === '10', `px=${pxEval}`);
  screen('after-evaluate-preset', page);

  // 7. Run S1-S4 from preset
  await page.locator('.tab:has-text("Experiments")').click();
  await page.waitForTimeout(300);
  const cardsBefore = await page.locator('.evidence-card').count();
  await page.click('#run-verify');
  await page.waitForTimeout(8000);
  const cardsAfter = await page.locator('.evidence-card').count();
  pass('S1-S4 from preset: evidence rendered', cardsAfter > cardsBefore, `before=${cardsBefore} after=${cardsAfter}`);
  screen('after-s1-s4-preset', page);

  // 8. Preset heritability
  await page.locator('#preset-select').selectOption('heritability');
  await page.waitForTimeout(800);
  const patternHerit = await page.locator('#pattern').inputValue();
  pass('Preset heritability: pattern=crystal', patternHerit === 'crystal', `pattern=${patternHerit}`);
  const hxVal = await page.locator('#hx').inputValue();
  pass('Preset heritability: hx=20', hxVal === '20', `hx=${hxVal}`);
  screen('after-heritability-preset', page);

  // 9. Custom block pattern
  await page.locator('#preset-select').selectOption('custom');
  await page.waitForTimeout(500);
  await page.locator('#pattern').selectOption('block');
  await page.locator('#pattern-x').fill('5');
  await page.locator('#pattern-y').fill('5');
  await page.click('#create-world');
  await page.waitForTimeout(300);
  const liveAfterBlock = await page.locator('#stat-live').textContent();
  pass('Custom block: live cells > 0', parseInt(liveAfterBlock) > 0, `live=${liveAfterBlock}`);
  screen('after-block-pattern', page);

  // 10. Intervention comparison
  const view = await page.locator('#intervention-view').isVisible();
  pass('Intervention view hidden by default', !view);
  await page.click('#toggle-intervention');
  await page.waitForTimeout(500);
  pass('Compare Intervention: view visible', await page.locator('#intervention-view').isVisible());
  screen('after-intervention-toggle', page);

  await page.locator('#interv-x').fill('5');
  await page.locator('#interv-y').fill('5');
  await page.locator('#interv-w').fill('4');
  await page.locator('#interv-h').fill('4');
  await page.locator('#interv-steps').fill('3');
  await page.click('#run-intervention');
  await page.waitForTimeout(3000);
  const origCanvas = await page.locator('#orig-canvas').boundingBox();
  const intervCanvas = await page.locator('#interv-canvas').boundingBox();
  pass('Intervention: both canvases rendered', origCanvas !== null && intervCanvas !== null, `orig=${JSON.stringify(origCanvas)} interv=${JSON.stringify(intervCanvas)}`);
  const diffCells = await page.locator('#stat-diff-cells').textContent();
  const diffLive = await page.locator('#stat-diff-live').textContent();
  pass('Intervention: diff stats render', diffCells !== '' && diffLive !== '', `cells=${diffCells} live=${diffLive}`);
  screen('after-intervention-run', page);
  await page.click('#toggle-intervention');
  await page.waitForTimeout(500);

  // 11. No console errors
  pass('No console/page errors during visual acceptance', consoleErrors.length === 0, consoleErrors.join('; '));

  console.log(`\n=== VISUAL RESULTS: ${failures === 0 ? 'ALL PASS' : failures + ' FAILURES'} ===`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('Visual test crashed:', e);
  process.exit(1);
});
