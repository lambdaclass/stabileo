### Fixed

#### The reinforcement sheets forget the last project's rows when another opens with results (2026-12-01)

Opening another project, or another tab, whose model already had results left the previous project's reinforcement rows on screen, marked out of date. They are now dropped as soon as another project is opened, with or without results. Undoing a view change in the same project keeps them.
