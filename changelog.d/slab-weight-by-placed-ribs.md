### Fixed

#### Floors of planks, joists or composite deck weigh what their sheet says (2027-01-01)

The self weight of a hollow-core, joist, waffle or composite slab followed how many planks or ribs fitted in the panel. Where the width was not a whole number of planks, a hollow-core floor weighed too little or too much, more so the narrower the panel: up to 32 % too little at 3 m, and up to 18 % too little or 17 % too much near 5.4 m. Joists and waffles stayed within 3 %. The load that makes up the slab's weight now takes the difference before each analysis, also in projects saved before.

A slab of these copied after an analysis no longer keeps its planks twice, and one whose ribs are made wider after an analysis bends with them again. Solve those projects again and check their floors and what carries them.

#### A slab copied to other levels after an analysis can be analysed (2027-01-01)

**Copy to levels** left a slab that had already been solved without its outline, and the next analysis stopped with a message about its geometry. That covered solid slabs too. A waffle slab repeated in the plan after an analysis stopped it as well.
