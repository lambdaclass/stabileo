### Fixed

#### A footing turned a quarter is designed, and its property-line side turns with it (2026-11-30)

A modelled isolated footing turned 90° or 270° was refused as rotated, although its plan was already read in global axes. It is now designed like the same plan typed unturned. A footing turned a quarter also turns its property-line anchor. Before, a turned combined footing kept the anchor in its own axes, so the side it held against the line could be the wrong one. Oblique footings are still refused.
