### Added
#### Friction between pressed plates, and under a base plate (2026-12-10)

A contact can now hold its two faces from sliding while it is pressed, up to a coefficient of friction times the push, past which they slip (Coulomb, `LinkLaw::Friction`). Open, it holds nothing, and the faces stick again where they close. `options.friction` gives the coefficient between plates pressed on each other, and `FoundationInput.friction` the one of a base plate on its concrete; without them plates slide freely, as before and as the usual method takes them. A base plate pushed sideways by a third of its load stays put with a coefficient of one half, and slides beyond it; two plates pressed together hold each other the same way.
