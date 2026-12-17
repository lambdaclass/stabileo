### Fixed

#### Each BVBS record of the bar schedule names one fabricated bar (2026-11-30)

The bending-machine export named each record's plan by the element's display name, so two columns called C1 on different levels both wrote plan C1, mark A, for different bars. The plan is now the level and the names, made unique among the schedule's element groups after the format's 30-character, ASCII-only cleaning.
