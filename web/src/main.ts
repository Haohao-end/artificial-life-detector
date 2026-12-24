// Import the site stylesheet (plain CSS, copied to dist by Vite).
import '../style.css';

// Entry point for the Artificial Life Detector web app.
// Imports the wasm-bindgen glue. `step_world`, `create_world`, `build_majority_rule`
// and `build_parity_rule` are used directly; the rest are referenced by the
// experiment buttons and keep the glue module loaded.
import initWasm, {
  build_majority_rule,
  build_parity_rule,
  check_proliferation_wasm,
  compression_bounds,
  create_world,
  find_delimited_boxes,
  step_world,
  test_decomposition_wasm,
  test_heritability_wasm,
  verify_self_reproduction_wasm,
} from './pkg/artificial_life_detector.js';

// Preset experiments: auto-fill form fields so first-time users can start
// immediately without filling out many coordinates.
const PRESETS: Record<string, Record<string, string>> = {
  custom: {},
  evaluate: {
    px: '10', py: '10', pw: '4', ph: '4',
    tx: '10', ty: '10', tw: '2', th: '4',
    mx: '12', my: '10', mw: '2', mh: '4',
    'k-param': '5', 'c-param': '100',
    perturb: '16', 'max-desc': '16', 'max-time': '10',
  },
  heritability: {
    hx: '10', hy: '10', hw: '4', hh: '4',
    hsx: '0', hsy: '0', htime: '5',
    hk: '5', hperturb: '16',
  },
  compression: {},
};

const PRESET_HINTS: Record<string, string> = {
  custom: 'Pick a preset to start, or configure your own experiment below.',
  evaluate: 'Fill in the parent, code, and machine regions — or accept the defaults and run S1–S4 verification.',
  heritability: 'Fill in the region and shift — or accept the defaults and test heritability.',
  compression: 'No parameters needed. Click "Run Compression Bounds" to test algorithmic complexity upper bounds.',
};

function fillPreset(preset: string): void {
  const defaults = PRESETS[preset];
  Object.keys(defaults).forEach((id) => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
    if (el && el.type !== 'select-one') {
      el.value = defaults[id];
    } else if (el && el.tagName === 'SELECT') {
      (el as HTMLSelectElement).value = defaults[id];
    }
  });
  // Update the hint to reflect the selected preset.
  const hint = document.getElementById('preset-hint');
  if (hint) {
    hint.textContent = PRESET_HINTS[preset] || PRESET_HINTS.custom;
  }
  // Switch to the appropriate tab for the preset.
  const experimentTab = document.querySelector('.tab[data-tab="experiments"]');
  const simulationTab = document.querySelector('.tab[data-tab="simulation"]');
  if (preset === 'experiments' || preset === 'evaluate' || preset === 'heritability') {
    if (experimentTab) (experimentTab as HTMLElement).click();
  } else if (preset === 'custom') {
    if (simulationTab) (simulationTab as HTMLElement).click();
  }
}

function setupPresetSelect(): void {
  const el = document.getElementById('preset-select');
  if (!el) return;
  el.addEventListener('change', () => {
    const value = (el as HTMLSelectElement).value;
    fillPreset(value);
  });
}

// Global state
let worldBytes: Uint8Array | null = null;
let worldWidth = 64;
let worldHeight = 64;
let worldLen = 4096;
let ruleTable: Uint8Array | null = null;
let ruleStates = 3;
let autoInterval: number | null = null;
let generation = 0;
let liveCells = 0;
let canvasSelection: { x: number; y: number; w: number; h: number } | null =
  null;

// Seeded PRNG (mulberry32) for reproducible density-based world seeding.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Seed the world bytes (already zeroed) at the given density, using
// deterministic pseudo-random states in [1, states-1].
// The serialization header is 9 bytes (u32 width + u32 height + boundary),
// so the PRNG starts after it: density initialization must not overwrite
// the width/height/boundary bytes.
function seedWorldWithDensity(bytes: Uint8Array, density: number) {
  const rng = mulberry32(density * 1000 + bytes.length);
  const maxState = Math.max(1, ruleStates - 1);
  for (let i = 9; i < bytes.length; i++) {
    if (rng() < density / 100) {
      bytes[i] = 1 + (rng() * maxState | 0);
    }
  }
}

// Build a rule table from the current configuration. Respects the rule-type
// selector: majority (default), parity (F2 XOR), or a custom table pasted as
// comma-separated values.
async function getRuleTable(): Promise<Uint8Array> {
  if (ruleTable) return ruleTable;
  const states = parseInt(
    (document.getElementById('states') as HTMLInputElement)?.value || '3',
  );
  const ruleType = (document.getElementById('rule-type') as HTMLSelectElement)?.value || 'majority';
  ruleStates = states;
  try {
    if (ruleType === 'parity') {
      ruleTable = await build_parity_rule();
    } else if (ruleType === 'custom') {
      const raw = (document.getElementById('custom-table') as HTMLTextAreaElement)?.value || '';
      const entries = raw
        .split(',')
        .map((s: string) => parseInt(s.trim(), 10))
        .filter((n: number) => !Number.isNaN(n));
      ruleTable = new Uint8Array(entries);
    } else {
      ruleTable = await build_majority_rule(states);
    }
  } catch (e) {
    console.error('Failed to build rule table:', e);
  }
  return ruleTable!;
}

// Count live cells in serialized world bytes (bytes[9..] are the cell states).
function countLiveCells(bytes: Uint8Array): number {
  let count = 0;
  for (let i = 9; i < bytes.length; i++) {
    if (bytes[i] !== 0) count++;
  }
  return count;
}

// Update stats display in the pill elements
function updateStats() {
  const genEl = document.getElementById('stat-generation');
  const liveEl = document.getElementById('stat-live');
  const boxEl = document.getElementById('stat-delimited');
  if (genEl) genEl.textContent = `${generation}`;
  if (liveEl) liveEl.textContent = `${liveCells}`;
  if (boxEl && worldBytes) {
    const boxes = find_delimited_boxes(worldBytes);
    boxEl.textContent = boxes.length > 0 ? `${boxes.length}` : '0';
  }
}

// Format a JSON result as a human-readable evidence card
function renderEvidenceCard(
  title: string,
  tagClass: 'pass' | 'fail' | 'warn',
  tagLabel: string,
  note?: string,
): void {
  const evidence = document.getElementById('evidence');
  if (!evidence) return;

  const card = document.createElement('div');
  card.className = 'evidence-card';

  const tag = document.createElement('span');
  tag.className = `tag ${tagClass}`;
  tag.textContent = tagLabel;
  card.appendChild(tag);

  const strong = document.createElement('strong');
  strong.textContent = title;
  card.appendChild(strong);

  if (note) {
    const noteEl = document.createElement('span');
    noteEl.className = 'note';
    noteEl.textContent = note;
    card.appendChild(noteEl);
  }

  // Prepend so newest evidence appears first
  evidence.insertBefore(card, evidence.firstChild);
}

// Parse a JSON string into an object, returning null on any error
function parseJsonSafe(raw: string): Record<string, unknown> | null {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// Draw the world to the canvas: each cell is one pixel, colored by state.
function renderCanvas() {
  const canvas = document.getElementById("world-canvas") as HTMLCanvasElement | null;
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx || !worldBytes) return;

  canvas.width = worldWidth;
  canvas.height = worldHeight;

  const imgData = ctx.createImageData(worldWidth, worldHeight);
  const d = imgData.data;
  for (let i = 0; i < worldLen; i++) {
    const v = worldBytes[9 + i];
    if (v > 0) {
      d[i * 4] = 80 + v * 30;
      d[i * 4 + 1] = 140 + v * 20;
      d[i * 4 + 2] = 200 + v * 10;
    } else {
      d[i * 4] = 10;
      d[i * 4 + 1] = 12;
      d[i * 4 + 2] = 14;
    }
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
}

// Create a new world: validate with WASM, then seed the zeroed world at the
// requested density. Uses the 32-bit width/height serialization protocol
// aligned with World::to_bytes / World::from_bytes (9-byte header).
async function createWorld() {
  const width = parseInt(
    (document.getElementById('width') as HTMLInputElement)?.value || '64',
  );
  const height = parseInt(
    (document.getElementById('height') as HTMLInputElement)?.value || '64',
  );
  const boundary = parseInt(
    (document.getElementById('boundary') as HTMLInputElement)?.value || '0',
  );
  const density = parseInt(
    (document.getElementById('density') as HTMLInputElement)?.value || '30',
  );

  worldWidth = width;
  worldHeight = height;
  worldLen = width * height;

  // Validate with WASM; it returns metadata only, not the byte payload.
  const meta = await create_world(width, height, boundary);
  const json = parseJsonSafe(meta) as Record<string, unknown> | null;
  if (!json || typeof json.width !== 'number') {
    throw new Error(
      `WASM create_world rejected: ${typeof meta === 'string' ? meta : JSON.stringify(meta)}`,
    );
  }

  // Build serialized world: [width<u32BE>, height<u32BE>, boundary] + zeroed cells.
  // Matches World::to_bytes / World::from_bytes (9-byte header).
  const worldBuf = new Uint8Array(9 + worldLen);
  worldBuf[0] = (width >> 24) & 0xff;
  worldBuf[1] = (width >> 16) & 0xff;
  worldBuf[2] = (width >> 8) & 0xff;
  worldBuf[3] = width & 0xff;
  worldBuf[4] = (height >> 24) & 0xff;
  worldBuf[5] = (height >> 16) & 0xff;
  worldBuf[6] = (height >> 8) & 0xff;
  worldBuf[7] = height & 0xff;
  worldBuf[8] = boundary;

  worldBytes = worldBuf;

  // Seed cells at the requested density.
  seedWorldWithDensity(worldBytes, density);

  generation = 0;
  liveCells = countLiveCells(worldBytes);
  updateStats();
  renderCanvas();
  console.log(
    'World created:',
    { width, height, boundary, len: worldLen },
    'bytes:',
    worldBytes?.length,
  );
}

// Step the world by one generation
async function stepWorld() {
  const rule = await getRuleTable();
  if (!rule) return;

  if (!worldBytes) {
    // No world yet — create a default 64x64 world first
    await createWorld();
    return;
  }

  const result = await step_world(worldBytes, rule, ruleStates);
  if (result instanceof Uint8Array) {
    worldBytes = result;
    generation++;
    liveCells = countLiveCells(worldBytes);
    updateStats();
    renderCanvas();
  }
}

// Set up canvas click for region selection. Removes any previous overlay
// coordinate span so repeated clicks do not accumulate duplicate DOM nodes.
function setupCanvasClick(canvas: HTMLCanvasElement) {
  canvas.addEventListener('click', (e: MouseEvent) => {
    if (!canvas || !worldWidth) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = worldWidth / rect.width;
    const scaleY = worldHeight / rect.height;
    const x = Math.floor((e.clientX - rect.left) * scaleX);
    const y = Math.floor((e.clientY - rect.top) * scaleY);
    const pw = Math.max(2, Math.floor(worldWidth / 16));
    const ph = Math.max(2, Math.floor(worldHeight / 16));
    const pxInput = document.getElementById('px') as HTMLInputElement;
    const pyInput = document.getElementById('py') as HTMLInputElement;
    const pwInput = document.getElementById('pw') as HTMLInputElement;
    const phInput = document.getElementById('ph') as HTMLInputElement;
    if (pxInput) pxInput.value = String(Math.max(0, x));
    if (pyInput) pyInput.value = String(Math.max(0, y));
    if (pwInput) pwInput.value = String(Math.min(worldWidth - x, pw));
    if (phInput) phInput.value = String(Math.min(worldHeight - y, ph));
  });

  // Hover overlay: show selection coordinates while dragging. Removes any
  // previously appended overlay-coords span before adding a fresh one.
  let isDragging = false;
  canvas.addEventListener('mousedown', (e: MouseEvent) => {
    isDragging = true;
    const rect = canvas.getBoundingClientRect();
    const scaleX = worldWidth / rect.width;
    const scaleY = worldHeight / rect.height;
    canvasSelection = {
      x: Math.floor((e.clientX - rect.left) * scaleX),
      y: Math.floor((e.clientY - rect.top) * scaleY),
      w: Math.max(2, Math.floor(worldWidth / 16)),
      h: Math.max(2, Math.floor(worldHeight / 16)),
    };
    const overlay = document.getElementById('overlay');
    if (overlay) {
      overlay.classList.add('coords');
      const label = document.getElementById('overlay-label');
      if (label) label.remove();
      const existing = document.getElementById('overlay-coords');
      if (existing) existing.remove();
      const span = document.createElement('span');
      span.id = 'overlay-coords';
      span.textContent = `select: (${canvasSelection.x}, ${canvasSelection.y})`;
      overlay.appendChild(span);
    }
  });

  canvas.addEventListener('mousemove', (e: MouseEvent) => {
    if (!isDragging || !canvasSelection) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = worldWidth / rect.width;
    const scaleY = worldHeight / rect.height;
    const mx = Math.floor((e.clientX - rect.left) * scaleX);
    const my = Math.floor((e.clientY - rect.top) * scaleY);
    canvasSelection.w = Math.max(
      2,
      Math.min(worldWidth - canvasSelection.x, mx - canvasSelection.x),
    );
    canvasSelection.h = Math.max(
      2,
      Math.min(worldHeight - canvasSelection.y, my - canvasSelection.y),
    );
    const overlay = document.getElementById('overlay');
    if (overlay) {
      const span = document.getElementById('overlay-coords');
      if (span) {
        span.textContent = `select: (${canvasSelection.x}, ${canvasSelection.y})  w=${canvasSelection.w} h=${canvasSelection.h}`;
      }
    }
  });

  canvas.addEventListener('mouseup', () => {
    isDragging = false;
    const overlay = document.getElementById('overlay');
    if (overlay) overlay.classList.remove('coords');
  });

  canvas.addEventListener('mouseleave', () => {
    isDragging = false;
    const overlay = document.getElementById('overlay');
    if (overlay) overlay.classList.remove('coords');
  });
}

// Auto-evolution interval mapped from the Speed slider: speed 100 → 100ms,
// speed 10 → 1000ms. The slider value is re-read at each tick.
function getAutoInterval(): number {
  const speed = parseInt(
    (document.getElementById('speed') as HTMLInputElement)?.value || '50',
  );
  return Math.max(100, 1100 - speed * 10);
}

// Set up event handlers
function setupEventListeners() {
  const createBtn = document.getElementById('create-world');
  if (createBtn) {
    createBtn.addEventListener('click', createWorld);
  }

  const stepBtn = document.getElementById('step-one');
  if (stepBtn) {
    stepBtn.addEventListener('click', stepWorld);
  }

  const stepManyBtn = document.getElementById('step-many');
  if (stepManyBtn) {
    stepManyBtn.addEventListener('click', async () => {
      for (let i = 0; i < 10; i++) {
        await stepWorld();
      }
    });
  }

  const autoBtn = document.getElementById('step-auto');
  if (autoBtn) {
    autoBtn.addEventListener('click', () => {
      if (autoInterval !== null) {
        clearInterval(autoInterval);
        autoInterval = null;
        autoBtn.textContent = 'Auto';
        autoBtn.classList.remove('stop');
      } else {
        autoInterval = window.setInterval(() => stepWorld(), getAutoInterval());
        autoBtn.textContent = 'Stop';
        autoBtn.classList.add('stop');
      }
    });
  }

  const stopBtn = document.getElementById('step-stop');
  if (stopBtn) {
    stopBtn.addEventListener('click', () => {
      if (autoInterval !== null) {
        clearInterval(autoInterval);
        autoInterval = null;
        const ab = document.getElementById('step-auto');
        if (ab) {
          ab.textContent = 'Auto';
          ab.classList.remove('stop');
        }
      }
    });
  }

  const runVerifyBtn = document.getElementById('run-verify');
  if (runVerifyBtn) {
    runVerifyBtn.addEventListener('click', runVerification);
  }

  const runHeritabilityBtn = document.getElementById('run-heritability');
  if (runHeritabilityBtn) {
    runHeritabilityBtn.addEventListener('click', runHeritabilityTest);
  }

  const runCompressionBtn = document.getElementById('run-compression');
  if (runCompressionBtn) {
    runCompressionBtn.addEventListener('click', runCompressionTest);
  }

  const canvas = document.getElementById("world-canvas") as HTMLCanvasElement | null;
  if (canvas) setupCanvasClick(canvas);
}

// Setup rule controls
function setupRuleControls() {
  const densityInput = document.getElementById('density') as HTMLInputElement;
  const densityVal = document.getElementById('density-val');
  if (densityInput) {
    densityInput.addEventListener('input', () => {
      if (densityVal) densityVal.textContent = `${densityInput.value}%`;
    });
  }

  const states = document.getElementById('states') as HTMLInputElement;
  if (states) {
    states.addEventListener('change', () => {
      ruleStates = parseInt(states.value || '3');
      ruleTable = null;
    });
  }

  // Tab switching
  const tabs = document.querySelectorAll('.tab');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = (tab as HTMLElement).dataset.tab;
      if (!target) return;
      tabs.forEach((t) => {
        t.classList.remove('active');
        if ((t as HTMLElement).dataset.tab === target) t.classList.add('active');
      });
      document.querySelectorAll('.tab-content').forEach((content) => {
        content.classList.remove('active');
        if (content.id === `tab-${target}`) content.classList.add('active');
      });
    });
  });
}

// S1–S4 verification experiment. Parses the verdict JSON into an evidence card.
async function runVerification() {
  if (!worldBytes || !ruleTable) return;
  const px = parseInt((document.getElementById('px') as HTMLInputElement)?.value || '20');
  const py = parseInt((document.getElementById('py') as HTMLInputElement)?.value || '20');
  const pw = parseInt((document.getElementById('pw') as HTMLInputElement)?.value || '4');
  const ph = parseInt((document.getElementById('ph') as HTMLInputElement)?.value || '4');
  const tx = parseInt((document.getElementById('tx') as HTMLInputElement)?.value || '20');
  const ty = parseInt((document.getElementById('ty') as HTMLInputElement)?.value || '20');
  const tw = parseInt((document.getElementById('tw') as HTMLInputElement)?.value || '2');
  const th = parseInt((document.getElementById('th') as HTMLInputElement)?.value || '4');
  const mx = parseInt((document.getElementById('mx') as HTMLInputElement)?.value || '22');
  const my = parseInt((document.getElementById('my') as HTMLInputElement)?.value || '20');
  const mw = parseInt((document.getElementById('mw') as HTMLInputElement)?.value || '2');
  const mh = parseInt((document.getElementById('mh') as HTMLInputElement)?.value || '4');
  const k = parseInt((document.getElementById('k-param') as HTMLInputElement)?.value || '5');
  const c = parseInt((document.getElementById('c-param') as HTMLInputElement)?.value || '100');
  const perturb = parseInt((document.getElementById('perturb') as HTMLInputElement)?.value || '16');
  const maxDesc = parseInt((document.getElementById('max-desc') as HTMLInputElement)?.value || '16');
  const maxTime = parseInt((document.getElementById('max-time') as HTMLInputElement)?.value || '10');

  const json = await verify_self_reproduction_wasm(
    worldBytes, px, py, pw, ph, tx, ty, tw, th, mx, my, mw, mh,
    ruleTable, ruleStates, k, c, perturb, maxDesc, maxTime,
  );
  const parsed = parseJsonSafe(json) as Record<string, unknown> | null;
  if (!parsed) {
    renderEvidenceCard('S1–S4 Verification', 'warn', 'ERROR', 'invalid verdict JSON');
    return;
  }
  // Show the UNKNOWN / REFUTED / SUPPORTED per-condition table.
  const statuses = [
    ['S1 (k-proliferation)', parsed.s1_support, parsed.s1_refuted, parsed.s1_unknown],
    ['S2 (heritable decomposition)', parsed.s2_support, parsed.s2_refuted, parsed.s2_unknown],
    ['S3 (machine decodable)', parsed.s3_support, parsed.s3_refuted, parsed.s3_unknown],
    ['S4 (no machine, no proliferation)', parsed.s4_support, parsed.s4_refuted, parsed.s4_unknown],
  ];
  const anyRefuted = parsed.s1_refuted || parsed.s2_refuted || parsed.s3_refuted || parsed.s4_refuted;
  const anyUnknown = statuses.some(([, , , u]) => u);
  const tagClass: 'pass' | 'fail' | 'warn' =
    anyRefuted
      ? 'fail'
      : statuses.filter(([, s]) => s).length === 3
        ? 'pass'
        : 'warn';
  renderEvidenceCard(
    'Self-Reproduction S1–S4 Verification',
    tagClass,
    `${statuses.filter(([, s]) => s).length}/3 supported`,
    `S1: ${statuses[0][1] ? 'SUPPORTED' : statuses[0][2] ? 'REFUTED' : statuses[0][3] ? 'UNKNOWN' : '—'}; S2: ${statuses[1][1] ? 'SUPPORTED' : statuses[1][2] ? 'REFUTED' : statuses[1][3] ? 'UNKNOWN' : '—'}; S3: ${statuses[2][1] ? 'SUPPORTED' : statuses[2][2] ? 'REFUTED' : statuses[2][3] ? 'UNKNOWN' : '—'}; S4: ${statuses[3][1] ? 'SUPPORTED' : statuses[3][2] ? 'REFUTED' : statuses[3][3] ? 'UNKNOWN' : '—'}` +
      (anyRefuted ? ' (refuted)' : anyUnknown ? ' (evidence inconclusive — re-run with larger k/c search horizons)' : ''),
  );
}

// Region heritability experiment.
async function runHeritabilityTest() {
  if (!worldBytes || !ruleTable) return;
  const hx = parseInt((document.getElementById('hx') as HTMLInputElement)?.value || '20');
  const hy = parseInt((document.getElementById('hy') as HTMLInputElement)?.value || '20');
  const hw = parseInt((document.getElementById('hw') as HTMLInputElement)?.value || '4');
  const hh = parseInt((document.getElementById('hh') as HTMLInputElement)?.value || '4');
  const hsx = parseInt((document.getElementById('hsx') as HTMLInputElement)?.value || '0');
  const hsy = parseInt((document.getElementById('hsy') as HTMLInputElement)?.value || '0');
  const htime = parseInt((document.getElementById('htime') as HTMLInputElement)?.value || '5');
  const hk = parseInt((document.getElementById('hk') as HTMLInputElement)?.value || '5');
  const hperturb = parseInt((document.getElementById('hperturb') as HTMLInputElement)?.value || '16');

  const json = await test_heritability_wasm(
    worldBytes, hx, hy, hw, hh, ruleTable, ruleStates,
    hx, hy, hw, hh, hsx, hsy, htime, hk, hperturb,
  );  const parsed = parseJsonSafe(json) as Record<string, unknown> | null;
  if (!parsed) {
    renderEvidenceCard('Region Heritability', 'warn', 'ERROR', 'invalid result JSON');
    return;
  }
  const heritable = Boolean(parsed.heritable);
  renderEvidenceCard(
    'Region Heritability Test',
    heritable ? 'pass' : 'warn',
    heritable ? 'heritable' : 'somatic / inconclusive',
    typeof parsed.note === 'string' ? parsed.note : '',
  );
}

// Compression bounds experiment on a deterministic pseudo-random byte stream.
async function runCompressionTest() {
  const data = new Uint8Array(200);
  let seed = 42;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const json = await compression_bounds(data as Uint8Array);
  const parsed = parseJsonSafe(json) as Record<string, unknown> | null;
  if (!parsed) {
    renderEvidenceCard('Compression Bounds', 'warn', 'ERROR', 'invalid result JSON');
    return;
  }
  const raw = Number(parsed.raw_length_bound);
  const rle = Number(parsed.rle_bound);
  renderEvidenceCard(
    'Compression Bounds (Kolmogorov upper bounds)',
    'pass',
    `raw bound: ${raw} bits, RLE bound: ${rle} bits`,
    'Both values are genuine bit-length upper bounds on K(data). A large value means "not simple by this bound", never a lower bound on K.',
  );
}

// Main entry point
async function main() {
  await initWasm();
  setupEventListeners();
  setupRuleControls();
  setupPresetSelect();
  await createWorld();
}

main().catch((e: Error) => console.error('App init failed:', e));

export {};
