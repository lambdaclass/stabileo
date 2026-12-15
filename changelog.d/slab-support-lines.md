### Fixed

#### A slab plan's supports keep each beam's width, and include beams inside a panel (2026-11-30)

Beams of different widths meeting along one panel edge were merged into one support of the widest width, so a narrow beam was credited with its neighbour's anchorage room. A beam crossing a panel with no column on its line was not found as a support. Each stretch of a support line now keeps the width of the beam on it, and beams and walls inside a panel are found from their own lines.
