// Re-export the decoded wasm API surface from the wasm-bindgen glue module.
export {
  api_error,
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
