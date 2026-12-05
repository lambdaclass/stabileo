### Fixed
#### Production parity builds every research bundle at once (2026-12-05)

Both production parity sides build the research WASM through the parallel builder the research job uses, instead of one bundle after another. The reference side no longer runs past its time limit when every bundle compiles from scratch.
