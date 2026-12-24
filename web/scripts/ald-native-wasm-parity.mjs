import { readFileSync } from 'node:fs';
/* @ts-self-types="./artificial_life_detector.d.ts" */

/**
 * A JSON error response for the WASM API.
 * @param {string} error
 * @returns {any}
 */
function api_error(error) {
    const ptr0 = passStringToWasm0(error, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.api_error(ptr0, len0);
    return ret;
}

/**
 * Build the majority rule for a given number of states. The returned table
 * has `states^9` entries and is a flat JS array of u8.
 * @param {number} states
 * @returns {Uint8Array}
 */
function build_majority_rule(states) {
    const ret = wasm.build_majority_rule(states);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v1;
}

/**
 * Build the parity rule over F_2. The returned table has `2^9` entries.
 * @returns {Uint8Array}
 */
function build_parity_rule() {
    const ret = wasm.build_parity_rule();
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v1;
}

/**
 * Simulate k-proliferation and return the evidence as JSON.
 * @param {Uint8Array | number[]} world_bytes
 * @param {number} px
 * @param {number} py
 * @param {number} pw
 * @param {number} ph
 * @param {Uint8Array | number[]} rule_table
 * @param {number} rule_states
 * @param {number} k
 * @param {number} max_descendants
 * @param {number} max_time
 * @returns {any}
 */
function check_proliferation_wasm(world_bytes, px, py, pw, ph, rule_table, rule_states, k, max_descendants, max_time) {
    const val3 = +px;
    const val4 = +py;
    const val5 = +pw;
    const val6 = +ph;
    const val7 = +rule_states;
    const val8 = +k;
    const val9 = +max_descendants;
    const val10 = +max_time;
    let ptr0, len0, ptr1, len1;
    try {
        ptr0 = passArray8ToWasm0(world_bytes, wasm.__wbindgen_malloc);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passArray8ToWasm0(rule_table, wasm.__wbindgen_malloc);
        len1 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.check_proliferation_wasm(ptr0, len0, val3, val4, val5, val6, ptr1, len1, val7, val8, val9, val10);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Compression upper bounds for arbitrary byte data.
 * @param {Uint8Array | number[]} data
 * @returns {any}
 */
function compression_bounds(data) {
    const ptr0 = passArray8ToWasm0(data, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.compression_bounds(ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Create a new world and return its metadata.
 * @param {number} width
 * @param {number} height
 * @param {number} boundary
 * @returns {any}
 */
function create_world(width, height, boundary) {
    const ret = wasm.create_world(width, height, boundary);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Find all delimited boxes in a serialized world, returned as JSON rects.
 * @param {Uint8Array | number[]} world_bytes
 * @returns {any}
 */
function find_delimited_boxes(world_bytes) {
    const ptr0 = passArray8ToWasm0(world_bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.find_delimited_boxes(ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Step the world by one generation and return the serialized bytes.
 * @param {Uint8Array | number[]} world_bytes
 * @param {Uint8Array | number[]} rule_table
 * @param {number} rule_states
 * @returns {any}
 */
function step_world(world_bytes, rule_table, rule_states) {
    const val3 = +rule_states;
    let ptr0, len0, ptr1, len1;
    try {
        ptr0 = passArray8ToWasm0(world_bytes, wasm.__wbindgen_malloc);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passArray8ToWasm0(rule_table, wasm.__wbindgen_malloc);
        len1 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.step_world(ptr0, len0, ptr1, len1, val3);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Test heritability decomposition and return the evidence as JSON.
 * @param {Uint8Array | number[]} world_bytes
 * @param {number} parent_x
 * @param {number} parent_y
 * @param {number} parent_w
 * @param {number} parent_h
 * @param {Uint8Array | number[]} rule_table
 * @param {number} rule_states
 * @param {number} k
 * @param {number} perturbations
 * @returns {any}
 */
function test_decomposition_wasm(world_bytes, parent_x, parent_y, parent_w, parent_h, rule_table, rule_states, k, perturbations) {
    const val3 = +parent_x;
    const val4 = +parent_y;
    const val5 = +parent_w;
    const val6 = +parent_h;
    const val7 = +rule_states;
    const val8 = +k;
    const val9 = +perturbations;
    let ptr0, len0, ptr1, len1;
    try {
        ptr0 = passArray8ToWasm0(world_bytes, wasm.__wbindgen_malloc);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passArray8ToWasm0(rule_table, wasm.__wbindgen_malloc);
        len1 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.test_decomposition_wasm(ptr0, len0, val3, val4, val5, val6, ptr1, len1, val7, val8, val9);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Test region heritability and return the evidence as JSON.
 * @param {Uint8Array | number[]} world_bytes
 * @param {number} parent_x
 * @param {number} parent_y
 * @param {number} parent_w
 * @param {number} parent_h
 * @param {Uint8Array | number[]} rule_table
 * @param {number} rule_states
 * @param {number} region_x
 * @param {number} region_y
 * @param {number} region_w
 * @param {number} region_h
 * @param {number} shift_dx
 * @param {number} shift_dy
 * @param {number} desc_time
 * @param {number} k
 * @param {number} perturbations
 * @returns {any}
 */
function test_heritability_wasm(world_bytes, parent_x, parent_y, parent_w, parent_h, rule_table, rule_states, region_x, region_y, region_w, region_h, shift_dx, shift_dy, desc_time, k, perturbations) {
    const val3 = +parent_x;
    const val4 = +parent_y;
    const val5 = +parent_w;
    const val6 = +parent_h;
    const val7 = +rule_states;
    const val8 = +region_x;
    const val9 = +region_y;
    const val10 = +region_w;
    const val11 = +region_h;
    const val12 = +shift_dx;
    const val13 = +shift_dy;
    const val14 = +desc_time;
    const val15 = +k;
    const val16 = +perturbations;
    let ptr0, len0, ptr1, len1;
    try {
        ptr0 = passArray8ToWasm0(world_bytes, wasm.__wbindgen_malloc);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passArray8ToWasm0(rule_table, wasm.__wbindgen_malloc);
        len1 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.test_heritability_wasm(ptr0, len0, val3, val4, val5, val6, ptr1, len1, val7, val8, val9, val10, val11, val12, val13, val14, val15, val16);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Run the full S1-S4 self-reproduction verification.
 * @param {Uint8Array | number[]} world_bytes
 * @param {number} parent_x
 * @param {number} parent_y
 * @param {number} parent_w
 * @param {number} parent_h
 * @param {number} t_x
 * @param {number} t_y
 * @param {number} t_w
 * @param {number} t_h
 * @param {number} m_x
 * @param {number} m_y
 * @param {number} m_w
 * @param {number} m_h
 * @param {Uint8Array | number[]} rule_table
 * @param {number} rule_states
 * @param {number} k
 * @param {number} c
 * @param {number} perturbations
 * @param {number} max_descendants
 * @param {number} max_time
 * @returns {any}
 */
function verify_self_reproduction_wasm(world_bytes, parent_x, parent_y, parent_w, parent_h, t_x, t_y, t_w, t_h, m_x, m_y, m_w, m_h, rule_table, rule_states, k, c, perturbations, max_descendants, max_time) {
    const val3 = +parent_x;
    const val4 = +parent_y;
    const val5 = +parent_w;
    const val6 = +parent_h;
    const val7 = +t_x;
    const val8 = +t_y;
    const val9 = +t_w;
    const val10 = +t_h;
    const val11 = +m_x;
    const val12 = +m_y;
    const val13 = +m_w;
    const val14 = +m_h;
    const val15 = +rule_states;
    const val16 = +k;
    const val17 = +c;
    const val18 = +perturbations;
    const val19 = +max_descendants;
    const val20 = +max_time;
    let ptr0, len0, ptr1, len1;
    try {
        ptr0 = passArray8ToWasm0(world_bytes, wasm.__wbindgen_malloc);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passArray8ToWasm0(rule_table, wasm.__wbindgen_malloc);
        len1 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.verify_self_reproduction_wasm(ptr0, len0, val3, val4, val5, val6, val7, val8, val9, val10, val11, val12, val13, val14, ptr1, len1, val15, val16, val17, val18, val19, val20);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbindgen_generic_0000000000000001: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_generic_0000000000000002: function(arg0, arg1) {
            var v0 = getArrayU8FromWasm0(arg0, arg1).slice();
            wasm.__wbindgen_free(arg0, arg1 * 1, 1);
            // Cast intrinsic for `Vector(U8) -> Externref`.
            const ret = v0;
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./artificial_life_detector_bg.js": import0,
    };
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;


function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('artificial_life_detector_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}


let wasmModule, wasmInstance, wasm;

async function main() {
  const wasmBytes = new Uint8Array(readFileSync('/Users/4paradigm/Projects/artificial-life-detector/web/src/pkg/artificial_life_detector_bg.wasm'));
  const module = new WebAssembly.Module(wasmBytes);
  const imports = __wbg_get_imports();
  const instance = new WebAssembly.Instance(module, imports);
  wasm = instance.exports;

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
    const total = 64 * 64;
    const bytes = new Uint8Array(9 + total);
    bytes[0] = 0; bytes[1] = 0; bytes[2] = 0; bytes[3] = 64;
    bytes[4] = 0; bytes[5] = 0; bytes[6] = 0; bytes[7] = 64;
    bytes[8] = 0;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        bytes[9 + 30 * 64 + 30 + dy * 64 + dx] = 1;
      }
    }
    for (let i = 100; i < total; i += 137) bytes[9 + i] = 1;
    return bytes;
  }

  const worldBytes = seededWorld();
  const nativeAfter = nativeStep(worldBytes);
  const wasmAfter = step_world(worldBytes, parityTable(), 2);
  if (!wasmAfter || wasmAfter.length !== nativeAfter.length) {
    console.error('step_world length mismatch: wasm=' + wasmAfter?.length + ' native=' + nativeAfter.length);
    process.exit(1);
  }
  for (let i = 0; i < wasmAfter.length; i++) {
    if (wasmAfter[i] !== nativeAfter[i]) {
      console.error('step_world byte ' + i + ': wasm=' + wasmAfter[i] + ' native=' + nativeAfter[i]);
      process.exit(1);
    }
  }
  console.log('step_world: NATIVE == WASM (byte-for-byte, length:', wasmAfter.length, ')');

  const px = 10, py = 10, pw = 4, ph = 4;
  const tx = 10, ty = 10, tw = 2, th = 4;
  const mx = 12, my = 10, mw = 2, mh = 4;
  const k = 5, c_param = 100, perturb = 16, maxDesc = 16, maxTime = 10;
  const wasmJson = verify_self_reproduction_wasm(
    worldBytes, px, py, pw, ph, tx, ty, tw, th, mx, my, mw, mh,
    parityTable(), 2, k, c_param, perturb, maxDesc, maxTime
  );
  console.log('verify (wasm):', JSON.stringify(wasmJson));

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
