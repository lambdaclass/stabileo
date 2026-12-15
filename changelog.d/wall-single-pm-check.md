### Fixed

#### Walls keep one in-plane axial-flexural check (2026-11-30)

A second, unused wall check summed Pu/φPn0 + Mu/φMn with no 0.80·Po limit on the axial load. It is removed, so the in-plane check is only the strain-compatibility one, which reads its axial cap from the design diagram.
