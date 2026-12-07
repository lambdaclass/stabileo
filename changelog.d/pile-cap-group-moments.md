### Fixed

#### A pile group's loads include Σxy, and a diagonal line of piles fails its line check (2026-11-30)

The pile cap sheet split a group's moments over Σx² and Σy² as if every group were symmetric. An irregular group got loads that did not give back the applied moments, and two piles on a diagonal reported a moment across their line as held. The loads now solve both moments together, and the moment a single line of piles cannot take, in any direction, fails the line-of-piles check.
