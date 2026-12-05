### Fixed

#### A strip on springs is not taken as solved when a load is missing (2026-11-29)

A footing strip too long to be rigid is read on Winkler springs. When a column had no service load, the reading gave zero settlement and zero pressure and still counted as the spring solution, so the rigidity check passed. Combinations were also read from the first column only, so one that another column had was never solved. Now the spring reading exists only when the service load and every combination reach every column and the solve is finite; otherwise the strip fails its rigidity check.
