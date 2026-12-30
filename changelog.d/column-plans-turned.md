### Fixed

#### Rectangular columns turned a quarter in the formwork and setting-out plans (2026-12-29)

The exported formwork and setting-out plans, and the column plans of the concrete sheets, drew a rectangular column with b along global X and h along Y. The solver and the 3D view have them the other way round: with no roll, h runs along X. The plans now match the model. They also place columns, beams and walls at their offsets, where they were drawn on their nodes. In a project with no levels of its own, a meshed wall no longer adds one formwork plan for each row of its mesh. Check plans already issued with rectangular columns, or with members flush with the slab's edge, against the 3D view.
