### Fixed

#### Application build heap (2026-12-05)

Every build of the web application, including the ones the build tests start themselves, runs Vite with the 8 GB heap the typecheck gate and svelte-check already use, so the production and VITE_E2E=1 builds complete instead of running out of memory at Node's default limit of about 4 GB.
