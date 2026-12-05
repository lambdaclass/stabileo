### Fixed

#### The punching figure draws only integrity bars the slab plan carries (2026-11-30)

When the slab plan gave no bottom bars through a column, the punching figure still drew two bars each way at the top bars' size, as if they had been checked. Now the figure draws the integrity bars only from the plan's measured counts; the proposal stays in the calculation steps.
