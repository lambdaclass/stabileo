### Fixed

#### A monolithic stair's top steel reaches by its own bars and across the head riser (2026-11-30)

The top bars' reach past each support used the bottom bars' development length, so thicker top bars stopped short. At the head, the top bars stop at the last riser, and the landing bar crossing up the flight only ran its own development length into the flight even when the reach went farther. The reach now uses the top bars' development length, the crossing bar runs as far as the reach, and the top check fails when the crossing bars carry less steel than the top bars.
