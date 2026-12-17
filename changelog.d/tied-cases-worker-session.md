### Changed

#### Faster analysis of large models with diaphragms or rigid links (2026-12-17)

For constrained 3D models with at least 4,096 nodes and four load cases, workers can reuse the same assembled and factored structure across cases. Smaller models continue to run their cases independently.
