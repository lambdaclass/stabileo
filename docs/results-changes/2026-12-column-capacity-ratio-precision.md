# Column capacity ratios at full precision

A concrete column's axial-and-moment and biaxial load-contour checks rounded the capacity-to-demand ratio to three decimals before inverting it into the utilisation and before deciding the status. The utilisation did not agree with the printed capacity and demand (the biaxial check of `design-rc-design-qa-row2` read 0.7027406887 = 1/1.423 against 225.9608797 / 321.44 kN·m), and a demand up to 0.05 % above the capacity rounded to a ratio of 1.000 and was reported as near the limit instead of failing. The ratio is now the full-precision quotient in every branch (axial overload, tension, zero moment, moment, load contour); the capacity is still printed to 0.01 kN·m.

Five results snapshots move, ratios and utilisations only, by at most 0.033 %; no status changes (`design-rc-design-qa-8`, `design-rc-design-qa-row2`, `design-rc-design-qa-seismic`, `design-rc-qa-diagnostic`, `design-footing-rc-footing-cad-poc`). Hand check: row2's new biaxial utilisation 0.7029701879 gives a capacity of 225.9608797 / 0.7029701879 = 321.4374 kN·m, printed 321.44; seismic's 0.7218252688 gives 103.2118618 / 0.7218252688 = 142.9873 kN·m, printed 142.99. In the flagship design frame five of 408 members (12, 14, 16, 20, 43) move their certified utilisation by 0.001; no outcome or limiting check changes.

Recheck columns whose utilisation is within 0.1 % of 1.
