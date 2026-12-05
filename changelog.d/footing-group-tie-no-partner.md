### Fixed

#### A strip footing's ties at a property line no longer pass with nothing to take their pull (2026-11-30)

A strip held at a line by ties at its columns checked each tie's steel, load and sliding, but no tie had a footing inward to run to and no footing received its pull, so the ties passed with no load path. Each such tie now fails with the line already shown for a single footing's tie with no partner.
