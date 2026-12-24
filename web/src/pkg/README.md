# Artificial Life Detector

A scientific laboratory for investigating **copying versus self-construction**
in cellular automata, based on the algorithmic-information framework of
[Doubrovinski (2026)](https://arxiv.org/abs/2611.31293).

**Live demo:** [haohao-end.github.io/artificial-life-detector](https://haohao-end.github.io/artificial-life-detector/)

## Overview

The project asks a precise question: when a pattern in a cellular automaton
gives rise to offspring, is the offspring a *copy* of the parent (its content
is determined by the parent, with the environment supplying the rest), or is
it *self-constructed* (the parent's internal code carries a description of
the offspring that is independent of the environment)?

The framework defines **self-reproduction** through four algorithmic
conditions on the parent's content `x`, the offspring's content `v`, and the
environment `y`:

| Condition | Requirement | Meaning |
|-----------|-------------|---------|
| (D1) | σ ≤ k | Offspring determined by parent |
| (D2) | κ ≥ K(v\|θ) − k | Environment does not account for it |
| (D3) | K(x\|θ, v) ≤ k | Parent recoverable from offspring |
| (S1) | k-proliferation | Many disjoint certified descendants |
| (S2) | Heritability decomposition | Code region heritable, machine region somatic |
| (S3) | K(m\|φ, A, γ) ≤ c | Machine decodable from code |
| (S4) | Agency | Code does not proliferate without machine |

The library certifies these conditions using **compression-based upper
bounds on Kolmogorov complexity**:

- K(x) ≤ l(x) + 2·log₂(l(x)) + c via raw byte length
- K(x) ≤ l(RLE(x)) + c via run-length encoding
- K(x) ≤ l(LZ77(x)) + c via LZ77-style dictionary encoding

Because K is uncomputable, these are always *upper bounds*. A bound crossing
a threshold certifies "not simple"; a bound below a threshold supports the
corresponding clause. The system never claims a lower bound on K.

## Architecture

```
src/
├── lib.rs          # Re-exports the public API
├── world.rs        # Finite 2D CA world, double-buffered synchronous update
├── rule.rs         # Total CA rules, majority and parity rules
├── compress.rs     # Compression-based K upper bounds (RLE, LZ77)
├── experiment.rs   # Evidence pipeline: D1-D3, S1-S4 verification
├── wasm_api.rs     # wasm-bindgen API for the browser lab
└── error.rs        # Error types
```

The core is compiled to WebAssembly (`cdylib`) with `wasm-bindgen`, so the
same scientific code runs in the browser laboratory and in command-line
tests.

## Usage

### Rust

```rust
use artificial_life_detector::{World, Rule, Boundary};

// Create a world and a rule.
let mut world = World::new(64, 64, Boundary::Quiescent)?;
let rule = Rule::from_table(3, vec![0u8; 3usize.pow(9)])?;

// Step the world.
world.step_with_rule(&rule);

// Find delimited objects.
let boxes = World::find_all(&world);

// Run experiments.
use artificial_life_detector::experiment::*;
let prolif = check_proliferation(&parent_box, &world, &rule, 5, 16, 10)?;
let verdict = verify_self_reproduction(
    &world, &parent_rect, &t_rect, &m_rect,
    &rule, 5, 100, 16, 16, 10,
)?;
```

### Browser

Open `web/index.html` in a browser. The lab provides:

1. **World creation** — configurable size, boundary, initial density.
2. **Rule selection** — majority rule, parity rule (XOR), or custom rule table.
3. **Simulation** — step, step ×10, auto-play with adjustable speed.
4. **Region selection** — click on the canvas to select a parent region.
5. **Experiments**:
   - **S1–S4 verification** — full self-reproduction proof.
   - **Heritability test** — region heritability vs. somatic test.
   - **Compression bounds** — compare algorithmic complexity upper bounds.

The interface uses TypeScript, Vite, and Canvas rendering. The simulation
runs on the WASM-compiled Rust core.

## Experiments

The paper's framework includes both *positive* results and *counterexamples*:

- **Infection automaton counterexample** — a rule where the parent does not
  k-proliferate, so the naive approach fails.
- **Parity rule counterexample** — an environment-assisted copying case where
  the parent does not k-proliferate in the strict sense.
- **Von Neumann-Burks reference model** — the abstract reference model for
  self-reproduction in cellular automata.

These are implemented and tested in the Rust core.

## Acceptance

The project is verified with:

```bash
cargo fmt --all -- --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-targets --all-features
cargo test --release --all-targets --all-features
cargo build --release
cargo build --release --target wasm32-unknown-unknown
npm run build   # frontend
```

## Scientific Limitations

- **Finite worlds only.** The paper considers infinite worlds; this
  implementation uses finite worlds with configurable boundary conditions.
- **Upper bounds only.** All Kolmogorov complexity values are upper bounds
  via compression. A low score means "simple", but a high score only means
  "not simple by this bound".
- **Constants are calibrated conservatively.** The constants c_rle, c_lz, and
  c_raw absorb the fixed cost of the decompressor. They are chosen to be
  safe upper bounds, not precise measurements.
- **The "environment" is approximated.** The environment y is taken as the
  part of the parent's dilated neighborhood outside the parent box. This is
  a conservative choice that may over-estimate the environment's influence.
- **Search is finite.** Proliferation and heritability tests search over a
  finite set of shifts, times, and decompositions. A positive result is a
  *witness*; a negative result is *not* a refutation.

## License

MIT
