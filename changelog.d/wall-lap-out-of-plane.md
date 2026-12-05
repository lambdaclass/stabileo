### Fixed

#### Wall vertical laps account for out-of-plane bending (2026-11-29)

A wall's vertical bars were lapped as in compression whenever the axial force and the in-plane moment left both ends compressed, even when the out-of-plane moment pulled one face. The lap is now the tension lap wherever either face of an end strip is in tension.
