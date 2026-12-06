### Fixed

#### Eurocode 2 columns read the full creep coefficient (2026-11-29)

The Eurocode 2 column sheet scaled the creep coefficient by the permanent share of the axial force, where 5.8.4(2) asks for the ratio of the quasi-permanent to the design first-order moment. A column with mostly permanent bending under a large live axial load got too little creep and too small a second-order moment. The sheets do not carry the quasi-permanent moments, so the column now reads φef = φ(∞,t0), the conservative limit of that ratio.
