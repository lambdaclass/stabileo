### Fixed

#### A combined footing no longer ignores a property line at its second column (2026-11-30)

A combined footing taken from the model read the property lines only at its first column, so its second column could stand at a line the footing then crossed. Such a footing now carries a failing line naming the column whose line is not verified.
