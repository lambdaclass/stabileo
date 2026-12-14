### Fixed

#### A column pulling up on a combined or strip footing is no longer passed unchecked (2026-11-30)

A footing under several columns was refused only for combinations whose total load lifts it. Where one column pulls up while the others press the footing down, its dowels' tension, the bearing and the bending under it were not checked and the footing could pass. Those combinations now fail the footing with a line naming each lifting column as not verified.
