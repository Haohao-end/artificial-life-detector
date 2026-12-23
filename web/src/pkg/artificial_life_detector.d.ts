/* tslint:disable */
/* eslint-disable */
/**
* A JSON error response for the WASM API.
* @param {string} error
* @returns {any}
*/
export function api_error(error: string): any;
/**
* Build the majority rule for a given number of states. The returned table
* has `states^9` entries and is a flat JS array of u8.
* @param {number} states
* @returns {Uint8Array}
*/
export function build_majority_rule(states: number): Uint8Array;
/**
* Build the parity rule over F_2. The returned table has `2^9` entries.
* @returns {Uint8Array}
*/
export function build_parity_rule(): Uint8Array;
/**
* Create a new world and return its metadata.
* @param {number} width
* @param {number} height
* @param {number} boundary
* @returns {any}
*/
export function create_world(width: number, height: number, boundary: number): any;
/**
* Simulate k-proliferation and return the evidence as JSON.
* @param {Uint8Array} world_bytes
* @param {number} px
* @param {number} py
* @param {number} pw
* @param {number} ph
* @param {Uint8Array} rule_table
* @param {number} rule_states
* @param {number} k
* @param {number} max_descendants
* @param {number} max_time
* @returns {any}
*/
export function check_proliferation_wasm(world_bytes: Uint8Array, px: number, py: number, pw: number, ph: number, rule_table: Uint8Array, rule_states: number, k: number, max_descendants: number, max_time: number): any;
/**
* Test region heritability and return the evidence as JSON.
* @param {Uint8Array} world_bytes
* @param {number} parent_x
* @param {number} parent_y
* @param {number} parent_w
* @param {number} parent_h
* @param {Uint8Array} rule_table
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
export function test_heritability_wasm(world_bytes: Uint8Array, parent_x: number, parent_y: number, parent_w: number, parent_h: number, rule_table: Uint8Array, rule_states: number, region_x: number, region_y: number, region_w: number, region_h: number, shift_dx: number, shift_dy: number, desc_time: number, k: number, perturbations: number): any;
/**
* Test heritability decomposition and return the evidence as JSON.
* @param {Uint8Array} world_bytes
* @param {number} parent_x
* @param {number} parent_y
* @param {number} parent_w
* @param {number} parent_h
* @param {Uint8Array} rule_table
* @param {number} rule_states
* @param {number} k
* @param {number} perturbations
* @returns {any}
*/
export function test_decomposition_wasm(world_bytes: Uint8Array, parent_x: number, parent_y: number, parent_w: number, parent_h: number, rule_table: Uint8Array, rule_states: number, k: number, perturbations: number): any;
/**
* Run the full S1-S4 self-reproduction verification.
* @param {Uint8Array} world_bytes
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
* @param {Uint8Array} rule_table
* @param {number} rule_states
* @param {number} k
* @param {number} c
* @param {number} perturbations
* @param {number} max_descendants
* @param {number} max_time
* @returns {any}
*/
export function verify_self_reproduction_wasm(world_bytes: Uint8Array, parent_x: number, parent_y: number, parent_w: number, parent_h: number, t_x: number, t_y: number, t_w: number, t_h: number, m_x: number, m_y: number, m_w: number, m_h: number, rule_table: Uint8Array, rule_states: number, k: number, c: number, perturbations: number, max_descendants: number, max_time: number): any;
/**
* Compression upper bounds for arbitrary byte data.
* @param {Uint8Array} data
* @returns {any}
*/
export function compression_bounds(data: Uint8Array): any;
/**
* Step the world by one generation and return the serialized bytes.
* @param {Uint8Array} world_bytes
* @param {Uint8Array} rule_table
* @param {number} rule_states
* @returns {any}
*/
export function step_world(world_bytes: Uint8Array, rule_table: Uint8Array, rule_states: number): any;
/**
* Find all delimited boxes in a serialized world, returned as JSON rects.
* @param {Uint8Array} world_bytes
* @returns {any}
*/
export function find_delimited_boxes(world_bytes: Uint8Array): any;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
  readonly memory: WebAssembly.Memory;
  readonly api_error: (a: number, b: number) => number;
  readonly build_majority_rule: (a: number, b: number) => void;
  readonly build_parity_rule: (a: number) => void;
  readonly check_proliferation_wasm: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
  readonly compression_bounds: (a: number, b: number, c: number) => void;
  readonly create_world: (a: number, b: number, c: number, d: number) => void;
  readonly find_delimited_boxes: (a: number, b: number, c: number) => void;
  readonly step_world: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
  readonly test_decomposition_wasm: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => void;
  readonly test_heritability_wasm: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number) => void;
  readonly verify_self_reproduction_wasm: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number, u: number, v: number, w: number) => void;
  readonly __wbindgen_free: (a: number, b: number, c: number) => void;
  readonly __wbindgen_malloc: (a: number, b: number) => number;
  readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
  readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;
/**
* Instantiates the given `module`, which can either be bytes or
* a precompiled `WebAssembly.Module`.
*
* @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
*
* @returns {InitOutput}
*/
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
* If `module_or_path` is {RequestInfo} or {URL}, makes a request and
* for everything else, calls `WebAssembly.instantiate` directly.
*
* @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
*
* @returns {Promise<InitOutput>}
*/
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
