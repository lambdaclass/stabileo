### Fixed

#### The reinforcement sheets check covers against the CIRSOC table in every build (2026-12-02)

In builds without the unified plates, the sheets' covers notice and its button took the design data panel's older minimums (40 mm for beams and columns, 20 mm for slabs and walls, 75 mm for footings) while the same notice explained the CIRSOC 201 Table 20.5.1.3.1 arithmetic, so a beam read "less than 35 mm. Minimum: 40 mm", a 20 mm slab passed under a table that asks 25 mm, and the button raised covers past the table. The notice, the row note and the button now take the table's minimum for the largest bar the rows of each kind choose among.
