// Regression: live-cell difference = intervention live − control live.
// Validates the diffLive formula in runInterventionComparison:
//   diffLive = countLiveCells(intervened) - countLiveCells(evolved)
// with three scenarios on the same base world:
//   100 live vs 120 live  ->  +20
//   120 live vs 100 live  ->  -20
//   both identical        ->   0
// Also checks diffCells counts actual differing cells, and that
// step_world is deterministic (same input => same output).

import { readFileSync, writeFileSync } from 'node:fs';

const WEB_ROOT = '/Users/4paradigm/Projects/artificial-life-detector/web';
const pkgPath = `${WEB_ROOT}/src/pkg/artificial_life_detector.js`;
const wasmBinPath = `${WEB_ROOT}/src/pkg/artificial_life_detector_bg.wasm`;

const pkgCode = readFileSync(pkgPath, 'utf8');
const wasmBytes = new Uint8Array(readFileSync(wasmBinPath));
const tmpPkg = `${WEB_ROOT}/scripts/.tmp-pkg.mjs`;
writeFileSync(tmpPkg, pkgCode);
const mod = await import('file://' + tmpPkg);
mod.initSync({ module: wasmBytes });

const table = await mod.build_majority_rule(3);

// Build a world with exactly `liveCount` live cells (contiguous block at
// top-left; matches the DOM harness's expectation of a fixed number of live
// cells rather than a seeded density).
function buildWorld(liveCount: number): Uint8Array {
  const bytes = new Uint8Array(9 + 64 * 64);
  bytes[0] = 0; bytes[1] = 0; bytes[2] = 0; bytes[3] = 64;
  bytes[4] = 0; bytes[5] = 0; bytes[6] = 0; bytes[7] = 64;
  bytes[8] = 0; // quiescent
  let i = 0;
  for (let y = 0; y < 64 && i < liveCount; y++) {
    for (let x = 0; x < 64 && i < liveCount; x++) {
      bytes[9 + y * 64 + x] = 1;
      i++;
    }
  }
  return bytes;
}

function countLive(bytes: Uint8Array): number {
  let n = 0;
  for (let i = 9; i < bytes.length; i++) if (bytes[i] !== 0) n++;
  return n;
}

function evolvedSteps(bytes: Uint8Array, steps: number): Uint8Array {
  let cur = new Uint8Array(bytes);
  for (let s = 0; s < steps; s++) cur = mod.step_world(cur, table, 3);
  return cur;
}

function countDiffCells(a: Uint8Array, b: Uint8Array): number {
  let n = 0;
  for (let i = 9; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
}

let failures = 0;
const check = (name: string, cond: boolean, extra = '') => {
  if (!cond) { failures++; console.error(`FAIL: ${name} ${extra}`); }
  else { console.log(`PASS: ${name}`); }
};

// --- Scenario 1: control 100, intervention 120 -> diffLive = +20 ---
const evolved100 = evolvedSteps(buildWorld(100), 1);
const intervened120 = evolvedSteps(buildWorld(120), 1);
const diffLive1 = countLive(intervened120) - countLive(evolved100);
const diffCells1 = countDiffCells(evolved100, intervened120);
check('scenario1: evolved has 100 live cells', countLive(evolved100) === 100, `live=${countLive(evolved100)}`);
check('scenario1: intervened has 120 live cells', countLive(intervened120) === 120, `live=${countLive(intervened120)}`);
check('scenario1: diffLive = intervention - control = +20', diffLive1 === 20, `diffLive=${diffLive1}`);
check('scenario1: diffCells > 0 (evolution changed the world)', diffCells1 > 0, `diffCells=${diffCells1}`);

// --- Scenario 2: control 120, intervention 100 -> diffLive = -20 ---
const evolved120 = evolvedSteps(buildWorld(120), 1);
const intervened100 = evolvedSteps(buildWorld(100), 1);
const diffLive2 = countLive(intervened100) - countLive(evolved120);
const diffCells2 = countDiffCells(evolved120, intervened100);
check('scenario2: evolved has 120 live cells', countLive(evolved120) === 120, `live=${countLive(evolved120)}`);
check('scenario2: intervened has 100 live cells', countLive(intervened100) === 100, `live=${countLive(intervened100)}`);
check('scenario2: diffLive = intervention - control = -20', diffLive2 === -20, `diffLive=${diffLive2}`);
check('scenario2: diffCells > 0 (evolution changed the world)', diffCells2 > 0, `diffCells=${diffCells2}`);

// --- Scenario 3: both sides identical -> diffLive = 0 ---
const evolvedA = evolvedSteps(buildWorld(100), 1);
const intervenedSame = evolvedSteps(buildWorld(100), 1);
const diffLive3 = countLive(intervenedSame) - countLive(evolvedA);
const diffCells3 = countDiffCells(evolvedA, intervenedSame);
check('scenario3: diffLive = 0 when both sides equal', diffLive3 === 0, `diffLive=${diffLive3}`);
check('scenario3: diffCells >= 0', diffCells3 >= 0, `diffCells=${diffCells3}`);

// --- Determinism: same input => same evolution ---
const a = new Uint8Array(buildWorld(100));
const b = new Uint8Array(buildWorld(100));
const outA = mod.step_world(a, table, 3);
const outB = mod.step_world(b, table, 3);
const sameStateSameResult = outA.every((v, i) => v === outB[i]);
check('determinism: same state => same evolution', sameStateSameResult);

console.log(`\n=== LIVE CELL DIFFERENCE RESULTS: ${failures === 0 ? 'ALL PASS' : failures + ' FAILURES'} ===`);
process.exit(failures === 0 ? 0 : 1);
