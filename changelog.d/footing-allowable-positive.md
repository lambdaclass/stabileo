### Fixed

#### Footing bearing needs a positive allowable pressure (2026-11-29)

A footing's bearing line passed when the soil's allowable pressure was zero, negative or missing, because the pressure ratio came out as zero or negative. Bearing now passes only against a positive allowable pressure, in the footing rows and in the sizing of single, combined and group footings.
