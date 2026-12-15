### Fixed

#### Bar spacings in the reinforcement sheets print without float noise (2026-12-01)

A spacing reached by arithmetic, such as half of 35 cm, printed as "c/17,500000000000004" on the slab plan and wherever else a spacing is written in centimetres. It now reads "c/17,5". Every real digit is kept: 12,5 cm still reads 12,5.
