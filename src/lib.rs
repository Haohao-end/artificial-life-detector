//! Artificial Life Detector — a scientific laboratory for investigating
//! copying versus self-construction in cellular automata.
//!
//! The library provides a finite two-dimensional cellular automaton engine
//! (`world`, `rule`), Kolmogorov-complexity upper bounds via compression
//! (`compress`), and the experiment-and-evidence machinery for the
//! algorithmic-information definition of self-reproduction
//! (`experiment`). The engine is compiled to WebAssembly so the same
//! scientific code runs in the browser lab and in command-line tests.
//!
//! The `wasm_bindgen` attribute macro emits `cfg(wasm_bindgen_unstable_test_coverage)`,
//! which is not an expected cfg name on stable Rust toolchains. It is harmless
//! test-coverage instrumentation from the macro, so the lint is suppressed.

#![allow(unexpected_cfgs)]

pub mod compress;
pub mod error;
pub mod experiment;
pub mod rule;
pub mod wasm_api;
pub mod world;

pub use rule::Rule;
/// A re-export of the engine so consumers of the crate get a single entry
/// point.
pub use world::World;
