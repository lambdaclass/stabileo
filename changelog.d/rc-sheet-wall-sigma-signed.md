### Fixed

#### A wall's boundary-element stress counts axial tension with its sign (2026-11-29)

The extreme-fibre stress that decides whether a seismic wall needs special boundary elements dropped a tensile axial force before adding the bending stress, so a wall in tension and bending could be given boundary elements it does not need. The stress is now Pu/Ag + Mu·(lw/2)/Ig with Pu signed, the expression the sheet prints.
