### Fixed

#### Beam cut-offs no longer read solver round-off as torsion (2026-11-29)

A 3D frame beam's torsion and minor-axis moment come out of the solver as 1e-15 kN·m rather than exactly zero, and the cut-off check treated them as real actions, so every cut-off of such a beam was reported unverified and the beam could not reach a constructible state. Values within floating-point round-off of the member's own force scale are now read as zero; any real torsion or minor moment is kept.
