### Fixed

#### EN 1992 crack control reads the hogging face of continuous beams (2026-12-02)

Under EN 1992-1-1 every continuous beam line was refused for crack control, because only the span's sagging service moment was stored and the top face over the supports had none. Each span now keeps the moment of every load group along it, and the top face reads σs from the quasi-permanent hogging moment over its supports (7.3.3), the same combination the bottom face reads. Where the roof live loads have no service combination to split them, both faces are now refused instead of the bottom face reading σs = 0 and passing.

The bottom face of a continuous beam now reads σs at the largest quasi-permanent sagging moment along the span, instead of at the station where the total moment peaks, which could lie where the sustained moment is smaller.

Where the solve of a load group lacks the forces of some element of a beam span or slab, that member now gets no service state (its crack check is refused and its deflection reads the depth tables alone) instead of reading that group's moments as zero. The same holds where a dead or live load case has no result of its own, or where a group's cases cannot be summed (among them cases that list different shells, which the engine refuses to sum rather than rebuild): the members get no service state instead of reading σs from the groups that remain.

Under EN 1992-1-1 the crack check of a slab thicker than 200 mm now reads every face, the top faces over continuous supports among them, from that face's quasi-permanent moment (7.3.3): the load groups' moments combined as dead + ψ2·live at each element before Wood–Armer gives the face's moment, the largest over the panel then read, or the project's solved sustained service combination read the same way. A dead-load peak and a live-load peak at different places are therefore not added. Before, only the face the deflection reads was checked and every other face in tension was refused. A cantilever still reads its root strip, and a face is still refused where a service alternative carries no face moments or the service state is unsolved.
