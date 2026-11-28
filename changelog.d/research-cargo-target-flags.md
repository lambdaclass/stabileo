### Fixed

#### Research WASM builds retain the flags selected by Cargo

The staged compiler receives the original package’s effective WASM flags together with the checkout and staging path maps. The reproducibility check uses independently named staging directories and requires one dependency artifact from each build.
