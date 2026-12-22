### Changed
#### A yielding weld no longer costs an unsymmetric factorization (2026-12-07)

A weld scaled back along its own force has a symmetric tangent when its stiffness times its yield shape is the same on every axis. The welds with the elliptical criterion now take their stiffness that way (the shear along the weld as stiff as the normal over the square of the transverse factor), so a connection whose welds yield stays on Cholesky: an end plate of 12 670 equations went from 39.5 s to 8.2 s in WASM with the same result. The directional criterion couples two axes and keeps the general factorization.
