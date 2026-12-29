### Fixed

#### Withhold a plastic history built on a solve with missing member forces

The step-by-step plastic history now requires a force row for every active member piece after each solve. A missing row marks the history unavailable instead of reading that member's demands as zero.
