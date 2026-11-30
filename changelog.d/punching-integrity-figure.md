### Fixed

#### The punching figure draws the integrity bars the slab carries (2026-11-30)

Where the slab plan gives the bottom bars through a column, the punching figure drew the required count each way instead of what the slab carries. A slab with 3 bars in X and only 1 in Y was drawn with 2 and 2, beside a failing integrity check. The figure and its legend now draw the slab's own count in each direction. With no plan data the sheet still draws its proposal of two bars each way.
