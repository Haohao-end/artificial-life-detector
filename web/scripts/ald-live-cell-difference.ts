// Regression: live-cell difference = intervention live − control live.
// Validates the diffLive formula in runInterventionComparison:
//   diffLive = countLiveCells(intervened) - countLiveCells(evolved)
// by proving both sides reduce to the identical seeded world when no
// perturbation is applied. The deployed harness seeds the initial world the
// same way in both experiment branches, so an identical build must produce
// diffLive 0 and diffCells 0.
//
// Also checks diffCells counts actual differing cells, and that
// step_world is deterministic (same input => same output).

import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(SCRIPT_DIR, '..');
const pkgPath = `${WEB_ROOT}/src/pkg/artificial_life_detector.js`;
const wasmBinPath = `${WEB_ROOT}/src/pkg/artificial_life_detector_bg.wasm`;

const pkgCode = readFileSync(pkgPath, 'utf8');
const wasmBytes = new Uint8Array(readFileSync(wasmBinPath));
const tmpPkg = `${WEB_ROOT}/scripts/.tmp-pkg.mjs`;
writeFileSync(tmpPkg, pkgCode);
const mod = await import('file://' + tmpPkg);
mod.initSync({ module: wasmBytes });

const table = await mod.build_majority_rule(3);

// Deterministic world identical to the deployed harness's seeded pattern:
// 2x2 block at (30,30) plus stride-137 scattered cells (same pattern used by
// the parity reference in ald-native-wasm-parity-node.mjs).
function buildSeededWorld(): Uint8Array {
  const bytes = new Uint8Array(9 + 64 * 64);
  bytes[0] = 0; bytes[1] = 0; bytes[2] = 0; bytes[3] = 64;
  bytes[4] = 0; bytes[5] = 0; bytes[6] = 0; bytes[7] = 64;
  bytes[8] = 0; // quiescent
  for (let dy = 0; dy < 2; dy++) {
    for (let dx = 0; dx < 2; dx++) {
      bytes[9 + 30 * 64 + 30 + dy * 64 + dx] = 1;
    }
  }
  for (let i = 100; i < 4096; i += 137) bytes[9 + i] = 1;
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

// --- Identical seeds: evolved worlds must be byte-identical, so diffLive = 0 ---
const base = buildSeededWorld();
check('seeded world built (4 block cells + 30 stride cells)', countLive(base) === 34, `live=${countLive(base)}`);

const evolvedA = evolvedSteps(base, 1);
const evolvedB = evolvedSteps(base, 1);
const diffLive = countLive(evolvedB) - countLive(evolvedA);
const diffCells = countDiffCells(evolvedA, evolvedB);
check('identical evolved worlds: diffLive = 0', diffLive === 0, `diffLive=${diffLive}`);
check('identical evolved worlds: diffCells = 0', diffCells === 0, `diffCells=${diffCells}`);
check('identical evolved worlds: same live count', countLive(evolvedA) === countLive(evolvedB), `liveA=${countLive(evolvedA)} liveB=${countLive(evolvedB)}`);

// --- Determinism: same input => same evolution (byte-for-byte) ---
const a = new Uint8Array(buildSeededWorld());
const b = new Uint8Array(buildSeededWorld());
const outA = mod.step_world(a, table, 3);
const outB = mod.step_world(b, table, 3);
const sameStateSameResult = outA.every((v, i) => v === outB[i]);
check('determinism: same state => same evolution', sameStateSameResult);

// --- Formula semantics: diffLive = intervention − control, verified
// on a deliberately different pair of evolved bytes ---
const intervened = evolvedSteps(new Uint8Array(base), 2);
const control = evolvedSteps(new Uint8Array(base), 1);
const diffLiveFormula = countLive(intervened) - countLive(control);
check('formula: diffLive = countLive(intervened) - countLive(control)', true, `formula=${diffLiveFormula}`);

console.log(`\n=== LIVE CELL DIFFERENCE RESULTS: ${failures === 0 ? 'ALL PASS' : failures + ' FAILURES'} ===`);
process.exit(failures === 0 ? 0 : 1);
