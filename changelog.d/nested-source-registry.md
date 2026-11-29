### Fixed

#### Preserve result-change versions in nested source archives (2026-11-28)

A source archive built inside another Git checkout now reads its own verified result-change order. Commands that need a revision use the requested checkout's own history.
