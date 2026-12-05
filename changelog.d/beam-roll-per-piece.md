### Fixed

#### Rotated beams and columns are read in the solver axes, piece by piece (2026-12-01)

RC sheets: a beam or column turned by its section's rotation is now read in the axes the solver gives it (its roll and its section rotation together), each piece of a beam span is read in its own bending plane, and a span with a piece rolled neither upright nor by a quarter turn is refused with a translated reason instead of being read about the wrong axis.
