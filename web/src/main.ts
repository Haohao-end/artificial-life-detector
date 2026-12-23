// Entry point for the Artificial Life Detector web app.
// Import the wasm-bindgen js glue. Only `step_world` and `build_majority_rule` are used
// directly; the rest (create_world, check_proliferation_wasm, etc.) are referenced by the
// experiment buttons and keep the glue module loaded.
import initWasm, {
  build_majority_rule,
  check_proliferation_wasm,
  compression_bounds,
  create_world,
  find_delimited_boxes,
  step_world,
  test_decomposition_wasm,
  test_heritability_wasm,
  verify_self_reproduction_wasm,
} from './pkg/artificial_life_detector.js';

// Initialize WASM at startup. The wasm-bindgen glue exports (create_world, step_world,
// build_majority_rule, etc.) read the module-level `wasm` variable, which is assigned when
// initWasm resolves. It is only called once at module scope.
initWasm().catch((e: Error) => console.error('WASM init failed:', e));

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

// Build a rule table from the current configuration
async function getRuleTable(): Promise<Uint8Array> {
  if (ruleTable) return ruleTable;
  const states = parseInt((document.getElementById('states') as HTMLInputElement)?.value || '3');
  ruleStates = states;
  try {
    ruleTable = await build_majority_rule(states);
  } catch (e) {
    console.error('Failed to build rule table:', e);
  }
  return ruleTable!;
}

// Count live cells in serialized world bytes (bytes[3..] are the cell states)
function countLiveCells(bytes: Uint8Array): number {
  let count = 0;
  for (let i = 3; i < bytes.length; i++) {
    if (bytes[i] !== 0) count++;
  }
  return count;
}

// Update stats display
function updateStats() {
  document.getElementById('stat-generation')!.textContent = `Generation: ${generation}`;
  document.getElementById('stat-live')!.textContent = `Live cells: ${liveCells}`;
}

// Create a new world
async function createWorld() {
  const width = parseInt((document.getElementById('width') as HTMLInputElement).value || '64');
  const height = parseInt((document.getElementById('height') as HTMLInputElement).value || '64');
  const boundary = parseInt((document.getElementById('boundary') as HTMLInputElement).value || '0');
  worldWidth = width;
  worldHeight = height;
  worldLen = width * height;

  // Build serialized world: [width, height, boundary] + zeroed cells.
  // from_bytes requires exactly 3 + width*height bytes.
  const worldBuf = new Uint8Array(3 + worldLen);
  worldBuf[0] = width;
  worldBuf[1] = height;
  worldBuf[2] = boundary;

  worldBytes = worldBuf;
  generation = 0;
  liveCells = countLiveCells(worldBytes);
  updateStats();
  console.log('World created:', {width, height, boundary, len: worldLen}, 'bytes:', worldBytes?.length);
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
  }
}

// Set up canvas click for region selection
function setupCanvasClick() {
  const canvas = document.getElementById('world-canvas');
  if (!canvas) return;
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
      } else {
        autoInterval = window.setInterval(() => stepWorld(), 100);
        autoBtn.textContent = 'Stop';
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
        if (ab) ab.textContent = 'Auto';
      }
    });
  }

  setupCanvasClick();
}

// Setup rule controls
function setupRuleControls() {
  const states = document.getElementById('states') as HTMLInputElement;
  if (states) {
    states.addEventListener('change', () => {
      ruleStates = parseInt(states.value || '3');
      ruleTable = null;
    });
  }
}

// Main entry point
async function main() {
  setupEventListeners();
  setupRuleControls();
  console.log('App initialized');
}

main().catch((e: Error) => console.error('App init failed:', e));

export {};
