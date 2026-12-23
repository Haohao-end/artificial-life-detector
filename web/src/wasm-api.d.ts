declare module './pkg/artificial_life_detector.js' {
  export function api_error(error: string): any;
  export function create_world(width: number, height: number, boundary: number): any;
  export function build_majority_rule(states: number): Uint8Array;
  export function build_parity_rule(): Uint8Array;
  export function step_world(world_bytes: Uint8Array, rule_table: Uint8Array, rule_states: number): Uint8Array;
  export function find_delimited_boxes(world_bytes: Uint8Array): any;
  export function check_proliferation_wasm(world_bytes: Uint8Array, px: number, py: number, pw: number, ph: number, rule_table: Uint8Array, rule_states: number, k: number, max_descendants: number, max_time: number): any;
  export function test_decomposition_wasm(world_bytes: Uint8Array, parent_x: number, parent_y: number, parent_w: number, parent_h: number, rule_table: Uint8Array, rule_states: number, k: number, perturbations: number): any;
  export function test_heritability_wasm(world_bytes: Uint8Array, parent_x: number, parent_y: number, parent_w: number, parent_h: number, rule_table: Uint8Array, rule_states: number, region_x: number, region_y: number, region_w: number, region_h: number, shift_dx: bigint, shift_dy: bigint, desc_time: number, k: number, perturbations: number): any;
  export function verify_self_reproduction_wasm(world_bytes: Uint8Array, parent_x: number, parent_y: number, parent_w: number, parent_h: number, t_x: number, t_y: number, t_w: number, t_h: number, m_x: number, m_y: number, m_w: number, m_h: number, rule_table: Uint8Array, rule_states: number, k: number, c: number, perturbations: number, max_descendants: number, max_time: number): any;
  export function compression_bounds(data: Uint8Array): any;
}
