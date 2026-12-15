### Fixed

#### Eurocode 2 beam shear reads the bars each section holds (2026-11-29)

Where an adopted beam lists its own bars at a support or at mid-span, the Eurocode 2 sheet still took VRd,c from the beam's global bars, so a curtailed section was credited steel it does not have. Shear now reads the least tension steel the bars give at any section, as its depth already did.
