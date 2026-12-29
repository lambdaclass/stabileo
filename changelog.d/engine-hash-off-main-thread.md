### Changed
#### The editor no longer freezes while it identifies the calculation engine (2026-12-10)

When the engine arrived, the page computed the SHA-256 of its 19.5 MB binary in JavaScript on the main thread, and nothing responded meanwhile: about 0.1 s on a desktop and 0.4 s on a processor four times slower. The browser now computes that digest in the background while it prepares the engine. The hash recorded with each result is the same.
