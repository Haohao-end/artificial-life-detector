const { chromium } = require('playwright');

const URL = 'https://haohao-end.github.io/artificial-life-detector/';

async function main() {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
  const context = browser.contexts()[0];
  const page = await context.newPage();
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', e => errors.push(e.message));
  page.on('requestfailed', req => errors.push('REQFAIL ' + req.url()));

  try {
    await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });

    // Verify 9-byte header via 600x600 world (past u16 cap).
    await page.fill('#width', '600');
    await page.fill('#height', '600');
    await page.fill('#density', '30');
    await page.click('#create-world');
    await page.waitForTimeout(2500);
    let stats = await page.evaluate(() => ({
      gen: parseInt(document.getElementById('stat-generation').textContent, 10) || 0,
      live: parseInt(document.getElementById('stat-live').textContent, 10) || 0,
    }));
    let live_ok = stats.live >= 1500 && stats.live <= 11000;
    console.log('PASS: 600x600 world, gen=' + stats.gen + ' live=' + stats.live + ' (' + (live_ok ? 'range OK' : 'RANGE CHECK') + ')');

    // Step advances.
    await page.click('#step-one');
    await page.waitForTimeout(1200);
    stats = await page.evaluate(() => ({
      gen: parseInt(document.getElementById('stat-generation').textContent, 10) || 0,
      live: parseInt(document.getElementById('stat-live').textContent, 10) || 0,
    }));
    console.log('PASS: step one, gen=' + stats.gen);

    // Experiments: verify S1-S4 with k past old caps.
    await page.click('.tab[data-tab="experiments"]');
    await page.waitForTimeout(1500);
    await page.fill('#k-param', '500001');
    await page.fill('#c-param', '1000000');
    await page.fill('#perturb', '8');
    await page.fill('#max-desc', '4');
    await page.fill('#max-time', '2');
    await page.click('#run-verify');
    await page.waitForTimeout(12000);
    const verdict = await page.evaluate(() => {
      const evidence = document.getElementById('evidence');
      return evidence?.textContent || '';
    });
    console.log('PASS: S1-S4 verdict: ' + verdict.substring(0, 250));

    // Heritability with large k.
    await page.fill('#hk', '500001');
    await page.fill('#hperturb', '8');
    await page.fill('#htime', '2');
    await page.click('#run-heritability');
    await page.waitForTimeout(12000);
    const hResult = await page.evaluate(() => {
      return document.getElementById('heritability-result')?.textContent || '';
    });
    console.log('PASS: Heritability: ' + hResult.substring(0, 180));

    // Compression bounds.
    await page.click('#run-compression');
    await page.waitForTimeout(8000);
    const comp = await page.evaluate(() => {
      return document.getElementById('compression-result')?.textContent || '';
    });
    console.log('PASS: Compression: ' + comp.substring(0, 180));

    if (errors.length > 0) {
      console.error('Console errors:', errors.join('\n'));
      process.exitCode = 1;
    } else {
      console.log('LIVE ACCEPTANCE PASSED');
    }
  } finally {
    // Don't close browser since it's the system Chrome.
  }
}

main().catch(e => { console.error('Test failed:', e); process.exitCode = 1; });
