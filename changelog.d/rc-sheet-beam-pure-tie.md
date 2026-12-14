### Fixed

#### A beam under axial force and no moment is checked for that force (2026-11-29)

A beam in pure tension or compression kept no axial force in its design envelope, because the envelope recorded one only with a bending moment. In EC2, BS EN and TS 500 such a tie passed on any bars, and a combination with axial force and no moment was checked for nothing. The envelope now keeps the largest tension and compression where no combination bends a section, and every code's per-combination check fails a zero-moment section that cannot carry its axial force.
