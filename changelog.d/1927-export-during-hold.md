### Fixed

#### An image exported while a re-solve is pending no longer mixes old envelopes into the new model

While live calculation keeps the previous picture on screen for a pending re-solve, an exported image draws the edited model. Its envelope curves and mode shapes now come from the same live state, so the export never combines old envelope or mode data with the new geometry.
