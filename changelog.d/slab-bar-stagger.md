### Fixed

#### A slab plan's bent bars lie between the straight ones, and spacing is checked as laid (2026-11-30)

Bent and straight bars of one strip were drawn at the same positions, while the plan's check reported them as alternating at half the spacing. Bent bars are now shifted half a spacing, and the check measures the gap the placed bars actually leave. Top bars added over a support beside bent bars sit between them, or meet the spacing limit on their own.
