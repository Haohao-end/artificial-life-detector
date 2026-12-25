// Final live acceptance against the deployed GitHub Pages site.
// Validates: layout, presets, S1-S4 verification, intervention comparison, no console errors.

import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
import { join } from 'path';

const URL = 'https://haohao-end.github.io/artificial-life-detector/';
const OUT = '/tmp/ald-live-20261225';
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

  await page.goto(URL, { waitUntil: 'networkidle' });
  screen('default', page);
  pass('Site loads', true);
  pass('No console errors on load', consoleErrors.length === 0, consoleErrors.join('; '));

  // Layout check
  const layout = await page.evaluate(() => {
    const sidebar = document.querySelector('.sidebar')?.getBoundingClientRect();
    const viewport = document.querySelector('.viewport')?.getBoundingClientRect();
    const evidence = document.querySelector('.evidence-panel')?.getBoundingClientRect();
    const canvas = document.querySelector('canvas')?.getBoundingClientRect();
    return { sidebar: sidebar ? { x: Math.round(sidebar.x), w: Math.round(sidebar.width) } : null, viewport: viewport ? { x: Math.round(viewport.x), w: Math.round(viewport.width) } : null, evidence: evidence ? { x: Math.round(evidence.x), w: Math.round(evidence.width) } : null, canvas: canvas ? { x: Math.round(canvas.x), w: Math.round(canvas.width) } : null, gap: canvas && evidence ? Math.round(evidence.x - canvas.right) : null };
  });
  pass('Layout: sidebar 280px', layout.sidebar?.w === 280, `sidebar=${JSON.stringify(layout.sidebar)}`);
  pass('Layout: viewport after sidebar', layout.viewport?.x === 280, `viewport=${JSON.stringify(layout.viewport)}`);
  pass('Layout: evidence right of canvas', layout.gap && layout.gap >= -1, `gap=${layout.gap}`);

  // Preset evaluate
  await page.locator('#preset-select').selectOption('evaluate');
  await page.waitForTimeout(800);
  const pattern = await page.locator('#pattern').inputValue();
  pass('Preset evaluate: pattern=codechip', pattern === 'codechip', `pattern=${pattern}`);
  const density = await page.locator('#density').inputValue();
  pass('Preset evaluate: density=0', density === '0', `density=${density}`);
  const px = await page.locator('#px').inputValue();
  pass('Preset evaluate: px=10', px === '10', `px=${px}`);
  screen('after-evaluate-preset', page);

  // Run S1-S4
  await page.locator('.tab:has-text("Experiments")').click();
  await page.waitForTimeout(300);
  const cardsBefore = await page.locator('.evidence-card').count();
  await page.click('#run-verify');
  await page.waitForTimeout(8000);
  const cardsAfter = await page.locator('.evidence-card').count();
  if (cardsAfter === cardsBefore) {
    const jsErrors = consoleErrors.filter((e) => e.includes('pageerror') || e.includes('Error'));
    console.log('DEBUG: no evidence card produced. JS errors:', jsErrors.slice(-5).join(' | '));
    const verdict = await page.locator('#verdict').innerText().catch(() => '(no verdict element)');
    console.log('DEBUG: verdict element content:', verdict);
    const runBtn = await page.locator('#run-verify').isEnabled();
    console.log('DEBUG: run-verify enabled:', runBtn);
  }
  pass('S1-S4: evidence rendered', cardsAfter > cardsBefore, `before=${cardsBefore} after=${cardsAfter}`);
  screen('after-s1-s4', page);

  // Preset heritability
  await page.locator('#preset-select').selectOption('heritability');
  await page.waitForTimeout(800);
  const heritPattern = await page.locator('#pattern').inputValue();
  pass('Preset heritability: pattern=crystal', heritPattern === 'crystal', `pattern=${heritPattern}`);
  screen('after-heritability-preset', page);

  // Intervention comparison
  await page.click('#toggle-intervention');
  await page.waitForTimeout(500);
  pass('Intervention: view visible', await page.locator('#intervention-view').isVisible());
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
  screen('after-intervention', page);
  await page.click('#toggle-intervention');
  await page.waitForTimeout(500);

  // No console errors
  pass('No console/page errors', consoleErrors.length === 0, consoleErrors.join('; '));

  console.log(`\n=== LIVE ACCEPTANCE RESULTS: ${failures === 0 ? 'ALL PASS' : failures + ' FAILURES'} ===`);
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('Live acceptance crashed:', e);
  process.exit(1);
});
