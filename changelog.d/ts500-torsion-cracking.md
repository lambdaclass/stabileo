### Fixed

#### TS 500 beams design torsion steel whenever the section cracks (2026-11-30)

When axial tension left a beam with no cracking shear capacity, its shear dropped out of the shear–torsion cracking check, and compatibility torsion was capped at the cracking torque before that check, so it landed exactly at the limit. Either way the beam got no torsion steel. Shear over no cracking capacity now always triggers the design, and cracking is judged on the applied torque; compatibility torsion is still designed for the cracking torque.
