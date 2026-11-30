# Recheck planar ABS and SRSS combinations

The plane combination solver previously retained each factor but discarded the combination method. Both the batched and individual-case paths returned an ordinary signed sum. For two opposite nodal loads, this could produce a zero reaction for a combination requested as ABS or SRSS. Previously exported diagrams and reports of such combinations need independent recalculation.

A plane combination run now refuses ABS and SRSS before dispatch. Use the spatial workspace for these methods after checking that the spatial model represents the intended restraints. An existing magnitude result has no single applied load state, so its plane reaction view and figure omit the applied-load overlay. Linear plane combinations keep their signed factors.
