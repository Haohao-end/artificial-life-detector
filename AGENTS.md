# Artificial Life Detector

It replicates. But is it alive?

## Mission

Build a lightweight, reproducible scientific laboratory for
investigating copying and self-construction in cellular automata.

Repository:
https://github.com/Haohao-end/artificial-life-detector

Project:
~/Projects/artificial-life-detector

Research:
~/Projects/.research/artificial-life-detector/paper.pdf
~/Projects/.research/artificial-life-detector/paper.txt

Paper:
https://arxiv.org/abs/2611.31293

## Scientific Integrity

Read the complete original paper before implementing scientific logic.

Map each mathematical definition, assumption, construction,
counterexample, and limitation to the implementation.

Inspect the PDF whenever extracted mathematical notation is ambiguous.

Distinguish:
- Mathematical proof.
- Finite experimental evidence.
- Computational approximation.
- Unresolved theoretical conditions.

Use SUPPORTED, REFUTED, and UNKNOWN for experimental evidence.

Never claim to compute exact Kolmogorov complexity.
Never substitute entropy or compression for its formal definition.
Never infer biological life from self-replication.
Never infer permanent impossibility from a finite experiment.
Never hardcode experimental classifications.

If the paper cannot be reproduced faithfully, explain the limitation.
Do not invent scientific results.

## Architecture

Rust stable + WebAssembly + TypeScript + Canvas.

One Cargo package.
One deterministic simulation engine.
One controlled experiment mechanism.
One evidence computation mechanism.
One browser laboratory.

Suggested modules:

- world.rs: state storage and synchronous evolution.
- rule.rs: published local transition rules.
- experiment.rs: controlled interventions and observations.
- evidence.rs: scientific evidence and uncertainty.
- wasm.rs: thin browser bindings.
- lib.rs: public API.

Combine modules when separation provides no meaningful benefit.

Keep the Rust scientific core independent of browser APIs.
Native Rust and WASM must execute the same scientific algorithms.

No backend, database, authentication, LLM, microservices,
custom framework, GPU requirement, or unnecessary abstractions.

## Engineering Philosophy

Occam's Razor, KISS, YAGNI, DRY.

The Tao gives birth to one.
One gives birth to two.
Two gives birth to three.
Three gives birth to all things.

Local rules produce a world.
A world and its intervention produce a controlled experiment.
Experiments produce evidence.
Evidence supports scientific understanding.

This is an architectural metaphor, not a scientific theorem.

Prefer simple data structures and explicit state transitions.
Complex behavior should emerge from rules, not complex architecture.

## Rust Standards

- Use idiomatic stable Rust.
- Enable forbid(unsafe_code) in project-owned Rust code.
- Prefer contiguous Vec storage and compact cellular states.
- Use double buffering for synchronous updates.
- Avoid unnecessary allocations and cloning.
- Prefer borrowing over shared ownership when appropriate.
- Introduce traits only when justified by real implementations.
- Use Result for genuinely fallible operations.
- Validate external inputs once at the appropriate boundary.
- Do not repeat validation inside trusted internal hot loops.
- Avoid speculative error variants and defensive branches.
- Avoid unnecessary generics, wrappers, factories, and managers.
- Do not introduce async runtimes or concurrency without measured need.
- Keep the WASM interface small and batch state updates.
- Use a Web Worker only when needed for responsiveness.

Security must be proportionate to actual risks.
Prevent invalid indexing, arithmetic overflow, and uncontrolled
resource allocation without building redundant protection layers.

Do not execute arbitrary user-supplied code.

## Language Standards

All source code comments must be professional English.

This includes:
- Inline comments.
- Rustdoc.
- TypeScript comments.
- Test descriptions.
- Identifiers.
- Error messages.
- Commit messages.
- Engineering documentation.

Explain scientific reasoning, invariants, and non-obvious decisions.
Do not narrate obvious code.
Do not add comments merely to increase documentation volume.

The user interface may support multiple languages.

## Resource Budget

This is a lightweight CPU-based scientific experiment.

Start with a small world, such as 128 x 128 cells,
unless the published construction requires another size.

Do not hardcode scientific world sizes unnecessarily.
Do not retain every generation by default.
Record only the observations needed for the experiment.

Measure runtime and memory before optimizing.

No GPU compute, distributed execution, or large-scale rule search
unless a demonstrated scientific requirement justifies it.

## Experiments

Prioritize the actual constructions and counterexamples in the paper.

Implement the smallest meaningful set of experiments demonstrating:

- Proliferation.
- Heritability.
- Genotype-phenotype relationships.
- Agency.
- Environment-assisted copying.
- Candidate code perturbation.
- Candidate machine perturbation and removal.

Use the paper's exact definitions as the authority.

Do not confuse illustrative examples with faithful reproductions.
Clearly label any abstract reference model.

Do not precompute or fabricate animation outcomes.

## Browser Laboratory

Display original and intervened worlds side by side.

Provide:
- Play, pause, step, reset.
- Experiment selection.
- Controlled interventions.
- Evidence comparison.
- Reproducible experiment import and export.

Use Canvas and a minimal TypeScript interface.

Prefer an accessible, clean scientific presentation.
Do not create unnecessary dashboards or decorative features.

## Acceptance

Test actual mathematical and behavioral results.

Use independently derived expected values.
Test positive examples, counterexamples, and unknown conditions.
Do not weaken tests to hide implementation defects.

Verify:
- Deterministic synchronous evolution.
- Published transition rules.
- Controlled intervention isolation.
- Scientific evidence and limitations.
- Native Rust and WASM parity.
- Actual browser interaction.
- Runtime and memory measurements.

Run:
cargo fmt --all -- --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --locked --all-targets --all-features
cargo test --locked --release
cargo build --locked --release

Build WASM and the frontend.
Run actual browser acceptance tests.

Audit dependencies without adding unnecessary runtime dependencies.

## Delivery

MIT license for original code.
Respect third-party licenses and cite original research.

README in professional English.
Include the research question, actual reproduced examples,
limitations, architecture, reproduction instructions, and live demo.

Do not commit research PDFs, virtual environments, binaries,
temporary reports, generated artifacts, or unrelated files.

Read the paper, produce a definition mapping and architecture flowchart,
then implement, test, review, and publish.

Automatically proceed between successful stages.

Push normally to main. Never force-push.
Configure GitHub Actions and GitHub Pages.
Verify the published commit using a fresh clone.

Report actual results and unresolved issues.
Never report unexecuted checks as PASS.
Stop expanding the project after acceptance.
