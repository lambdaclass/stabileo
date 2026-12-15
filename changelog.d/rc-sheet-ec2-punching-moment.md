### Fixed

#### Eurocode 2 punching reads a transferred moment with no net punching shear (2026-11-29)

Where the column above and below carried the same axial force, the Eurocode 2 punching check fell back to the minimum β and reported zero stress, whatever moment the slab transferred. It now checks β·VEd in force units, VEd + 1.8·|MEd|/(c + 4d) inside the slab and VEd + k·|MEd|·u1/W1 at an edge or a corner, which is the same check as before wherever there is punching shear.
