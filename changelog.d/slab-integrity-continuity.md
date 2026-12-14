### Fixed

#### A slab's integrity bars are continuous only where bars actually lap (2026-11-30)

Bottom bars through a column core counted as continuous when two runs merely met end to end, or when another package's strip covered the bar's line without a bar on it. The bars added to make up the count were counted as given rather than recounted. Continuity now follows the bars on the same line and requires a full lap between runs, and the count is taken from the finished layout.
