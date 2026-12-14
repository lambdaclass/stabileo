### Fixed

#### A proposed beam line takes one stirrup diameter (2026-11-30)

When the stirrups of some spans of a continuous beam had to grow, the line proposed a thicker diameter there and kept the thinner one elsewhere. Its cage check only reads lines with one stirrup diameter, so such a proposal failed its own fit check. The line now takes the largest diameter in every span, and the whole proposal is checked again with it.
