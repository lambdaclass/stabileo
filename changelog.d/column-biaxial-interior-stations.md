### Fixed

#### A column checks interior stations with large moments about both axes (2026-12-01)

RC sheets: a column's design cases now keep every interior station whose pair of bending moments no end of the column covers, so a station with large moments about both axes is checked even when neither moment alone exceeds an end's.
