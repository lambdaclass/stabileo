### Fixed

#### A slab plan's top checks keep a failing sample (2026-11-30)

Where a support's or a panel's top steel is checked at several points, the plan kept the point with the least steel. A point with more steel but bars further apart than allowed was dropped, so the plan could pass. A failing point now always stands for the check.
