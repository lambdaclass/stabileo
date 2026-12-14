### Fixed

#### An EC2 beam no longer passes on a flange wider than EN 1992-1-1 allows (2026-12-01)

The slab flange of a beam is sized by the CIRSOC 201 rule (8 hf, half the clear distance, ln/8), and the EC2 sheet reported that width as if it came from EN 1992-1-1 5.3.2.1(3). Where the EN rule gives less, for example the interior span of a continuous line where l0 = 0.7 L, the beam now fails on a line that names both widths, and the data step states which rule set the width and what 5.3.2.1(3) allows.
