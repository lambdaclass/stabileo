### Fixed

#### A strap over a modelled beam keeps the beam's whole envelope (2026-11-30)

A strap designed over a modelled beam sampled the beam's envelope only at its own stations, so a peak between them was cut down. Past the beam's last station, it read the beam's first value. The strap now reads the beam at the beam's own stations as well, and holds the last value past the end.
