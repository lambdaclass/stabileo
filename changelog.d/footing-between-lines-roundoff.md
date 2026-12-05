### Fixed

#### A footing flush with a property line is between the lines (2026-11-30)

A footing whose edge is exactly a property line could fail "between the lines" because its corner, computed from the column's position and the footing's offset, read a few 1e-16 m past the line. The seven-storey example's mat held at all four lines failed this way. The check now holds within 1e-9 m, as the other geometric checks do; a footing 1 mm past still fails.
