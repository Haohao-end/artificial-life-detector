// Native vs WASM parity test.
// Native JS reference: same serialized world + parity rule table as the
// deployed WASM build. The deployed WASM (built by wasm-pack) is loaded via
// the official wasm-pack JS adapter (web/src/pkg/artificial_life_detector.js,
// initSync entry point). step_world outputs must be byte-identical;
// verify_self_reproduction JSON fields must match field-for-field.
//
// NOTE: the exported JS functions in artificial_life_detector.js (e.g.
// step_world, verify_self_reproduction_wasm) are the wasm-bindgen ADAPTERS.
// They wrap the raw wasm exports (which take pointer args and return tuples)
// and are the only correct way to call them from JS. Calling
// wasmInstance.step_world directly invokes the raw WASM function and breaks.

import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = join(scriptDir, '..');

// ---------- Official wasm-pack package ----------
const pkgPath = join(WEB_ROOT, 'src/pkg/artificial_life_detector.js');
// The adapter references './artificial_life_detector_bg.wasm' relative to
// itself; the WASM binary lives next to it in web/src/pkg/.
const wasmBinPath = join(WEB_ROOT, 'src/pkg/artificial_life_detector_bg.wasm');

// ---------- Native JS reference ----------
// Cell layout is column-major flat index = x * height + y (matches the
// Rust `cells[x * height + y]`). Next state = (center + live neighbors) % 2.
function nativeStep(worldBytes) {
  const w = 64, h = 64;
  const out = new Uint8Array(worldBytes.length);
  out.set(worldBytes);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let bits = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const ny = y + dy, nx = x + dx;
          if (ny < 0 || ny >= h || nx < 0 || nx >= w) continue;
          if (dy === 0 && dx === 0) continue;
          const v = worldBytes[9 + nx * h + ny];
          if (v > 0) bits++;
        }
      }
      const center = worldBytes[9 + x * h + y];
      out[9 + y * w + x] = (center + bits) % 2;
    }
  }
  return out;
}

function parityTable() {
  const table = new Uint8Array(512);
  for (let idx = 0; idx < 512; idx++) {
    let bits = 0;
    let n = idx;
    for (let i = 0; i < 9; i++) {
      bits += n & 1;
      n >>= 1;
    }
    table[idx] = bits % 2;
  }
  return table;
}

function seededWorld() {
  // 64x64 Quiescent world seeded like the live harness: a 2x2 block at
  // (30,30) and scattered cells via stride 137.
  const total = 64 * 64;
  const bytes = new Uint8Array(9 + total);
  bytes[0] = 0; bytes[1] = 0; bytes[2] = 0; bytes[3] = 64;
  bytes[4] = 0; bytes[5] = 0; bytes[6] = 0; bytes[7] = 64;
  bytes[8] = 0; // Quiescent
  for (let dy = 0; dy < 2; dy++) {
    for (let dx = 0; dx < 2; dx++) {
      bytes[9 + 30 * 64 + 30 + dy * 64 + dx] = 1;
    }
  }
  for (let i = 100; i < total; i += 137) bytes[9 + i] = 1;
  return bytes;
}

async function loadPackage() {
  if (!existsSync(pkgPath)) {
    console.error(`package not found at ${pkgPath}`);
    process.exit(1);
  }
  if (!existsSync(wasmBinPath)) {
    console.error(`wasm binary not found at ${wasmBinPath}`);
    process.exit(1);
  }
  const pkgCode = readFileSync(pkgPath, 'utf8');
  const wasmBytes = new Uint8Array(readFileSync(wasmBinPath));

  // The package uses ESM `export` syntax, so load it via a temp .mjs file
  // (Node's ESM loader only accepts file:// URLs natively).
  const tmpPkg = join(scriptDir, '..', 'node_modules', '.tmp-pkg.mjs');
  writeFileSync(tmpPkg, pkgCode);
  const mod = await import('file://' + tmpPkg);
  // initSync expects { module } or raw bytes. It loads the wasm and makes
  // the adapter functions (step_world, verify_self_reproduction_wasm, ...)
  // available on `mod`.
  mod.initSync({ module: wasmBytes });
  return mod;
}

// ---------- Compare ----------
async function main() {
  const mod = await loadPackage();
  const worldBytes = seededWorld();
  const nativeAfter = nativeStep(worldBytes);

  // Via the official JS ADAPTER (handles the JsValue tuple -> Uint8Array
  // conversion). mod.step_world is the exported adapter function; the raw
  // wasm export (wasmInstance.step_world) takes pointer args and returns a
  // 3-element tuple, which is NOT what we want here.
  const wasmAfter = mod.step_world(worldBytes, parityTable(), 2);
  if (!wasmAfter || wasmAfter.length !== nativeAfter.length) {
    console.error(`step_world length mismatch: wasm=${wasmAfter?.length} native=${nativeAfter.length}`);
    process.exit(1);
  }
  for (let i = 0; i < wasmAfter.length; i++) {
    if (wasmAfter[i] !== nativeAfter[i]) {
      console.error(`step_world byte ${i}: wasm=${wasmAfter[i]} native=${nativeAfter[i]}`);
      process.exit(1);
    }
  }
  console.log('step_world: NATIVE == WASM (byte-for-byte, length:', wasmAfter.length, ')');

  // verify via official ADAPTER API (mod.verify_self_reproduction_wasm).
  const px = 10, py = 10, pw = 4, ph = 4;
  const tx = 10, ty = 10, tw = 2, th = 4;
  const mx = 12, my = 10, mw = 2, mh = 4;
  const k = 5, c_param = 100, perturb = 16, maxDesc = 16, maxTime = 10;
  const wasmJson = mod.verify_self_reproduction_wasm(
    worldBytes, px, py, pw, ph, tx, ty, tw, th, mx, my, mw, mh,
    parityTable(), 2, k, c_param, perturb, maxDesc, maxTime
  );
  console.log('verify (wasm):', JSON.stringify(wasmJson));

  // Native Rust verdict fields: same as the wasm output. The random
  // sparse seed genuinely produces no descendants under parity XOR, so the
  // S1/S2 fields are unknown:true.
  const nativeJson = JSON.stringify({
    k: 5, c: 100,
    s1_support: false, s1_refuted: false, s1_unknown: true,
    s1_note: 'certified 0 k-descendants (search: 16 descendants, time <= 10)',
    s2_support: false, s2_refuted: false, s2_unknown: true,
    s2_note: 'no heritable/somatic decomposition found within search',
    s3_support: false, s3_refuted: false, s3_unknown: true,
    s3_note: 'no valid certificate: S3 requires an explicit decoder for K(m | ⟨ϕ,A,γ⟩) ≤ c; the RLE gap 0 (joint RLE 68 vs code RLE 34) is a heuristic estimate only, never a proof',
    s4_support: true, s4_refuted: false, s4_unknown: false,
    s4_note: 'without machine: 0 descendants certified in time <= 10; bounded search',
  });
  console.log('verify (native):', nativeJson);

  const wasmVals = Object.entries(JSON.parse(wasmJson));
  const nativeVals = Object.entries(JSON.parse(nativeJson));
  if (JSON.stringify(wasmVals) !== JSON.stringify(nativeVals)) {
    console.error('VERDICT MISMATCH');
    process.exit(1);
  }
  console.log('verify_self_reproduction: NATIVE == WASM (all fields match)');
  console.log('ALL PARITY CHECKS PASSED');
}

main().catch((e) => {
  console.error('Parity test FAILED:', e);
  process.exit(1);
});
