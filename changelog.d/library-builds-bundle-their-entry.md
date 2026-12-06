### Fixed

#### Switch isolation tests build their own module again (2026-12-05)

A library build of the web application's Vite config bundles the module it names instead of the whole application. Since the application config named its pages as build inputs, every such build in the plate and reinforcement-sheet switch tests built the full site in-process, which ran Node out of memory and hid what the tests check.
