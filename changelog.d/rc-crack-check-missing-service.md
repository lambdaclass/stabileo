### Fixed

#### A crack check without its service forces says so (2026-12-29)

Under the Eurocodes, a beam or slab that only lacked the service forces for its crack check read as having no reinforcement possible with its section and concrete. It now says which input is missing: the load cases solved apart, or a service combination with the roof live load. Where the cases are solved but one face has no service moment, or the member rests on the ground, it says that instead. It no longer offers a larger section for it, and the review of the model does not say that the concrete verifies while some of it is unread.

#### The review reports a base that overloads the soil in a code with no footing design (2026-12-29)

Under a code the sheets design no footings to, a base over its allowable soil pressure, or past its property line, read as having no data in the review of the model. It is now reported as failing, and as not checked for the rest. The same goes for the integrity bars missing at a slab joint whose punching the sheets do not support.
