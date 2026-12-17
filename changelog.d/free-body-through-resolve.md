### Fixed
#### The free-body view stays open through a live re-solve (2026-11-30)

After an edit with live calculation on, the free-body view fell back to the moment
diagram in 2D, or to no diagram in 3D, when the new results arrived. It now stays open
and draws the new loads and reactions.
