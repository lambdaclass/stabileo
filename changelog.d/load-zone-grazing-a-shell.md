### Fixed

#### A load zone that grazes a shell no longer stops the analysis

An area load on a zone whose edge went into a shell by less than about 0.1 mm made the whole analysis be refused ("Analysis refused. Load case…"): the share of load on that sliver is mostly rounding. It happened with a zone's corner typed as 0.833 m beside a mesh at 0.8333 m. A shell that a zone enters by less than 1 mm is now left out. Nothing that already solved needs re-checking.
