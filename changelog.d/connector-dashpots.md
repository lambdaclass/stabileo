### Added
#### Connector dashpots in the harmonic and time-history analyses (2026-12-14)

Connectors take viscous dashpots beside their springs (`cAxial`, `cShear`, `cMoment`, and in 3D `cShearZ`, `cBendY`, `cBendZ`), acting on the same deformations. The harmonic and time-history analyses add them to the Rayleigh damping, so a tuned mass damper or a discrete viscous damper can be modelled; a damped model is solved directly rather than by modal superposition. The response spectrum, model reduction and the dynamic certificates refuse dashpots by name, and static, buckling and modal analyses do not depend on them. No existing result changes.
