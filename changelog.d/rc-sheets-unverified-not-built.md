### Fixed

#### Reinforcement that does not verify is not drawn or scheduled (2026-12-02)

A beam, column, wall, footing or stair whose proposed bars do not verify, including one that fails only for a missing input such as a wall that is one element along its base, is left out of the exported plans, the bending schedule (CSV and BVBS) and the IFC bars, and the schedule names the rows it leaves out. A wall in that state shows "Not verified" instead of its bar drawing. Bars set by hand are still drawn and scheduled.
