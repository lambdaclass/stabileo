### Added
#### Certified bounds on shell forces in every load case and combination (2026-12-27)

`certify_multi_case_3d` gives `shellUnitBounds`: for each plate and quad, the bound on its stresses,
moments and shears per unit of displacement error. Times the displacement bound of a case or a
combination it is that result's bound. Until now only a solve of one load set certified shell forces.
The Stabileo MCP server reads it in `plate_results`.
