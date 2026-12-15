### Fixed

#### The reinforcement workbook no longer writes zeros for tension or absent results (2026-11-29)

The wall sheet wrote 0 kN as the largest axial force of a wall that is only in tension, and the footing sheet wrote 0 for a service load or bearing pressure it did not have. The wall column is now the signed largest axial force, and an absent result is written as a dash.
