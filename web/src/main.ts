// Import the site stylesheet (plain CSS, copied to dist by Vite).
import '../style.css';

// Entry point for the Artificial Life Detector web app.
// Imports the wasm-bindgen glue. Only `step_world` and `build_majority_rule` are
// used directly; the rest (create_world, check_proliferation_wasm, etc.) are
// referenced by the experiment buttons and keep the glue module loaded.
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

// Initialize WASM at startup. The wasm-bindgen glue exports (create_world,
// step_world, build_majority_rule, etc.) read the module-level `wasm` variable,
// which is assigned when initWasm resolves. Only called once at module scope.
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
let canvasSelection: { x: number; y: number; w: number; h: number } | null =
  null;

// Build a rule table from the current configuration
async function getRuleTable(): Promise<Uint8Array> {
  if (ruleTable) return ruleTable;
  const states = parseInt(
    (document.getElementById('states') as HTMLInputElement)?.value || '3',
  );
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

// Create a new world
async function createWorld() {
  const width = parseInt(
    (document.getElementById('width') as HTMLInputElement).value || '64',
  );
  const height = parseInt(
    (document.getElementById('height') as HTMLInputElement).value || '64',
  );
  const boundary = parseInt(
    (document.getElementById('boundary') as HTMLInputElement).value || '0',
  );
  worldWidth = width;
  worldHeight = height;
  worldLen = width * height;

  // Build serialized world: [width<u16>, height<u16>, boundary] + zeroed cells.
  // from_bytes requires 5 + width*height bytes (16-bit width/height).
  const worldBuf = new Uint8Array(5 + worldLen);
  worldBuf[0] = width & 0xff;
  worldBuf[1] = (width >> 8) & 0xff;
  worldBuf[2] = height & 0xff;
  worldBuf[3] = (height >> 8) & 0xff;
  worldBuf[4] = boundary;

  worldBytes = worldBuf;
  generation = 0;
  liveCells = countLiveCells(worldBytes);
  updateStats();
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
  }
}

// Set up canvas click for region selection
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

  // Hover overlay: show selection coordinates while dragging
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
        autoInterval = window.setInterval(() => stepWorld(), 100);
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

  const canvas = document.getElementById('world-canvas') as HTMLCanvasElement | null;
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

// Main entry point
async function main() {
  setupEventListeners();
  setupRuleControls();
  console.log('App initialized');

  // Create a default world on load so the canvas isn't blank
  await createWorld();
}

main().catch((e: Error) => console.error('App init failed:', e));

export {};
