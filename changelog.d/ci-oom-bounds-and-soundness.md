### Fixed

#### Bound self-hosted CI concurrency and add CI memory budget soundness checks

Bound `RESEARCH_BUILD_JOBS` to `2` on every runner (splitting both `CARGO_BUILD_JOBS` and `BINARYEN_CORES` across parallel research WASM bundles so total per-job compiler and `wasm-opt` concurrency never exceeds `4`), cap `PRERENDER_CONCURRENCY` and `PRECOMPRESS_CONCURRENCY` to `3` in CI workflows, bound `web/scripts/precompress.mjs` to a worker pool instead of buffering all `dist/` files across 8 Brotli threads at once, move the multi-pass 8 GB `route-size` job to `ubuntu-24.04`, and enforce these limits in `scripts/tests/test_ci_memory_budget.py`.
