### Fixed

#### Solve pressed as the page opens waits for the engine (2026-12-28)

In Basic 2D, pressing Solve in the first moment after the page opened, while the calculation engine
was still downloading, ended in "WASM solver not initialized". The calculation now waits for the
engine and then runs, and so do the live calculation and the 2D advanced analyses. A first
calculation asked for at that moment, in 2D or 3D, now takes the section properties computed from
the section's shape, as every later one does; before, it could use the declared ones. In PRO, the
advanced analyses opened in that moment become available as soon as the engine arrives.
