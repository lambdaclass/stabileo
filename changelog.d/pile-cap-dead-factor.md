### Fixed

#### A pile cap's weight takes each combination's own dead-load factor (2026-11-30)

The pile cap sheet added the cap's weight at 1,2 in every factored combination, with a separate 0,9 reading that only fed the least pile load, so a 1,4D combination under-read the piles and a 0,9D combination's reactions never reached the cap's flexure, shear or punching. The footing demands now carry each combination's dead-load factors from where the loads are combined, and the cap's weight takes them in every reading. A combination whose factors are unknown keeps the 1,2 and 0,9 readings.
