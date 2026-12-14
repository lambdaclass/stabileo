### Fixed

#### A pier's walls and columns each belong to one storey, and a column shares only its own height (2026-11-30)

Walls a few centimetres apart in level could be counted in two storeys' piers at once, depending on the order they were listed in. Each wall and column now belongs to exactly one storey. The volume a column shares with its pier's walls now uses the height they actually share, not the tallest wall's height.
