### Fixed

#### EC2 continuous-beam shear reads the depth of the bars present, and the report prints the project's aggregate (2026-11-29)

The shear check along a continuous beam under Eurocode 2 assumed the tension steel lay 10 mm inside the stirrup, so two layers of bars got a larger depth than they have. It now takes the depth from the bars at that station, as the single-span check does. The beam calculation report always printed dg = 20 mm; it now prints the aggregate size the bar spacing was checked with.
