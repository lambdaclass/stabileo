### Fixed

#### A slab joint transfers the column moment difference in one set of axes (2026-12-01)

RC sheets: the moment a slab joint transfers is now the difference of the lower and upper columns' moments taken in the same physical axes, so an upper column that is rolled or modelled top-down no longer subtracts a moment about a different axis.
