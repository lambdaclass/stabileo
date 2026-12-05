### Fixed

#### A stirrup zone shorter than its first offset keeps its stirrup inside it (2026-11-30)

A zone shorter than the distance to its first stirrup still counted one stirrup but placed it past the zone's end, in the elevation, the 3D view and the schedule alike. That stirrup now stands at the zone's middle; longer zones are set out as before.
