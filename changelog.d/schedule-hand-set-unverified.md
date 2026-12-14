### Fixed

#### Hand-set bars that do not verify are marked in the bending schedule (2026-12-02)

The CSV schedule and the workbook's schedule sheets listed hand-set bars that do not verify like any other. Each such row now carries the Not verified mark in a Verification column, in every view, and no BVBS bending-machine file is written while the schedule holds them; the schedule says why.
