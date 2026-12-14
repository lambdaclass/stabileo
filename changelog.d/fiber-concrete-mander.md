### Added
#### Mander confined-concrete fibers (2026-12-14)

Fiber sections take a `concrete_mander` material: Mander, Priestley and Park's (1988) curve for concrete confined by transverse steel, given its confined strength and, optionally, the strain at first hoop fracture, and their unconfined cover with spalling. Its tangent is the exact derivative, so softening sections converge; in 2D it triggers the same load refinement as Hognestad concrete. In compression it is nonlinear elastic, for monotonic analyses. Fiber solvers now refuse Mander parameters that have no curve. No existing result changes.
