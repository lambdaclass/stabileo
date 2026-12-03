# Column capacity ratios at full precision

A concrete column's axial-and-moment and biaxial load-contour checks rounded the capacity-to-demand ratio to three decimals before inverting it into the utilisation and before deciding the status. The utilisation did not agree with the printed capacity and demand (the biaxial check of `design-rc-design-qa-row2` read 0.7142857 = 1/1.400 against 225.9608797 / 316.32 kN·m), and a demand up to 0.05 % above the capacity rounded to a ratio of 1.000 and was reported as near the limit instead of failing. The ratio is now the full-precision quotient; the capacity is still printed to 0.01 kN·m.

Five results snapshots move, utilisations only, by at most 0.04 %; no status changes (`design-rc-design-qa-8`, `design-rc-design-qa-row2`, `design-rc-design-qa-seismic`, `design-rc-qa-diagnostic`, `design-footing-rc-footing-cad-poc`). Hand check: row2's new biaxial utilisation 0.7143349856 gives a capacity of 225.9608797 / 0.7143349856 = 316.3234 kN·m, printed 316.32; seismic's 0.7312269273 gives 103.2118618 / 0.7312269273 = 141.1489 kN·m, printed 141.15.

Recheck columns whose utilisation is within 0.1 % of 1.
