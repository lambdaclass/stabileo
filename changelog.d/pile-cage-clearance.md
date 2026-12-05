### Fixed

#### A pile cage that does not fit fails its section check (2026-11-30)

A pile whose bars stood closer than the least clear spacing of §25.2.3 inside the hoop, for example 24 Ø25 in a 300 mm pile, passed its section check, and the bar search proposed that cage whenever no other carried the load. The section check now fails such a cage, and the search proposes only cages that fit.
