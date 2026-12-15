### Fixed

#### The envelope probe flips moment bounds to sagging positive once

Hovering or clicking a moment envelope converted the solver's hogging-positive bounds to sagging positive twice, so a cantilever with a downward tip load read its hogging moment as the maximum. The bounds are now converted in one place and read with the diagram's sign.
