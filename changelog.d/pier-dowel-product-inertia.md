### Fixed

#### Pier dowels are lapped in tension wherever an L or T pier's corner is pulled (2026-12-01)

RC sheets: whether a pier's footing dowels needed tension laps was read from N/A − Mx·y/Ix − My·x/Iy, which ignores the product of inertia of an L, T or other unsymmetric pier. A corner pulled by bending about one axis could read as pressed and get a shorter compression lap. Each corner is now checked with the full unsymmetric bending formula, for both signs of each moment.
