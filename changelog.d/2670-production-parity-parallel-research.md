### Fixed
#### Production parity builds the research bundles a few at a time (2026-12-05)

Both production parity sides build the research WASM through the research job's builder, three bundles at a time with the slowest first, instead of one after another or all ten at once. The reference side no longer runs past its time limit, and the hosted runner is no longer shut down for running out of memory. A bundle that fails no longer stops the others; the build then fails and names it.
