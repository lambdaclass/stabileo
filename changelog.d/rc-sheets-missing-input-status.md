### Fixed

#### A sheet row that fails only for missing input says what is missing (2026-12-02)

A beam or slab whose only failing check is a deflection the sheets cannot read used to show "No reinforcement possible", although more steel cannot settle it. It now reads "Needs the load cases solved apart" or "Needs a service reading with the roof load". A cantilever slab, such as a balcony, in a model with a roof live load now names that reason instead of saying the load cases are not solved apart. The deflection is still refused in both cases.

A wall that fails only because it is one element along its base now reads "Needs a finer wall mesh".
