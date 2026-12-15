### Fixed

#### A footing pulled up is held by its weight at the combination's own dead-load factor (2026-11-30)

The spread, combined and group footing sheets held a footing pulled up by 0,9 of its weight and the fill over it in every combination, so under a combination that factors the dead load below 0,9 (0,6D with wind, for one) a pull the weight cannot hold passed. The check now takes each combination's least dead-load factor, picks the combination that pulls past its weight the most, and prints the factor it used; a combination whose factors are unknown keeps 0,9.
