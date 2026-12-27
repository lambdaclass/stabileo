### Fixed
#### A slab at z = 0 stays flat through a change of mode (2026-12-27)

A slab or raft drawn at z = 0 in PRO, not meshed yet and without 3D supports, was taken for a plane
model on going to Basic 3D: its corners were stood up when it was next meshed and the solve refused it.
A model with a plate defined, meshed or not, now keeps its coordinates.
