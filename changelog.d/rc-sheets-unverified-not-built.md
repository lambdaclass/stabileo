### Fixed

#### Reinforcement that does not verify is not drawn or scheduled (2026-12-02)

A beam, column, wall, footing or stair whose proposed bars do not verify, including one that fails only for a missing input such as a wall with fewer than two elements along its base, is left out of the exported plans, the bending schedule (CSV and BVBS) and the IFC bars, and the schedule names the rows it leaves out. A wall in that state shows "Not verified" instead of its bar drawing. A row with no verdict, or whose pier fails its combined check, counts as not verified, and a punching joint whose stirrups do not verify has its stirrup legs left out of the slab plans and the schedule. Bars set by hand are still drawn and scheduled; where their row fails they carry the "Not verified" mark in the figures, footing and stair details, the 3D bar view and the workbook's beam bar schedule, which also leaves out and names the automatic beam lines that do not verify. The structure plans keep every member's outline, and draw the bars only of those that verify.

A slab panel whose proposal does not verify, such as a balcony whose deflection cannot be read, has every bar package that reaches into it left out of the plans, the schedule and the IFC bars. A panel that shares a package with it, such as the top bars over their common support, is left out and named as not drawn with it, since its drawing would carry the unverified panel's bars. A column, slab or beam line whose proposal does not verify is marked "Not verified" over its drawing. In the 3D bar view, the bars of a proposal that does not verify stay visible, drawn in magenta, and the view names those members; verified and hand-set bars keep their colours.

A row that fails only for a missing input keeps the failing ✕ mark, with the missing input as its reason. A pier built from walls refused for their mesh reads "Needs a finer wall mesh", and its zone columns, designed from the same forces, are left out of the plans and the schedule.

Under TS 500, the deflection refused for the roof live load keeps the note that the check is still to be confirmed against the text of TS 500.
