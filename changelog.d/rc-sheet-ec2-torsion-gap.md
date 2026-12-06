### Fixed

#### Eurocode 2 beams check the largest gap between torsion bars (2026-11-29)

The Eurocode 2 beam sheet checked the longitudinal torsion bars' spacing as the hoop perimeter over their count, so four corner bars on a 200 × 450 mm beam passed although the long sides leave a gap over 350 mm. It now lays the bars around the hoop with one at each corner, as the ACI and CIRSOC sheets do, and checks the largest gap; the proposal asks for the bars that layout needs.
