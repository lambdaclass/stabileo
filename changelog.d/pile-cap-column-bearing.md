### Fixed

#### A pile cap checks bearing and dowels under every column, and fails when it has no dowels (2026-11-30)

The pile cap sheet read bearing and dowels under the first column only, so the second column of a combined cap was never checked, and a cap adopted without dowels printed no dowel line at all. Each column now gets its own bearing and dowel lines, and a column with no dowels fails its dowel line. The spread, combined and pile-cap sheets now read dowels through one shared calculation, so a combined footing also takes a pier's own minimum dowel area.
