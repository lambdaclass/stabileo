### Changed

#### The load cases of a model with diaphragms or rigid links are solved on one worker's structure (2026-12-14)

Calcular sent each load case of a 3D model to its own worker, and each worker built and factored the whole structure for its one case. For a model with constraints the cases now go to a worker that builds the structure once and solves them on it; the other workers join only when the cases left would take longer than building the structure again. Models without constraints are dispatched as before, and every result is the one the case gives solved alone.
