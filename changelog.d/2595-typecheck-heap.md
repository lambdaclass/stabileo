### Fixed

#### Typecheck gate heap

The web typecheck gate runs the TypeScript compiler with an 8 GB heap, as svelte-check already does, so checking the full app with every published locale completes instead of running out of memory. (#2595)
