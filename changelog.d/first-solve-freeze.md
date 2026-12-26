### Fixed

#### The first calculation of a braced model no longer freezes the page now and then (2026-12-26)

Models with members that only pull are solved in several workers at once, and those could all start
cold in the same instant, which the browser does not always survive: the page stopped with the first
calculation. Each worker now runs a tiny solve on its own first, as in every other analysis.
