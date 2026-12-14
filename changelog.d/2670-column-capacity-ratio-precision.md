### BREAKING (results)

#### Column capacity ratios at full precision (2026-12-03)

A concrete column's axial-and-moment and biaxial load-contour checks rounded the capacity-to-demand ratio to three decimals before deciding the status, so a demand up to 0.05 % above the capacity was reported as near the limit instead of failing, and the utilisation did not agree with the printed capacity and demand. The ratio is now the full-precision quotient. Utilisations move by at most 0.04 % in the results corpus; no status changes there. The printed capacity and demand give the utilisation of the biaxial check; the axial-and-moment check reads its moment capacity at the column's axial force, so its utilisation is not the quotient of printed fields. A column at its tensile limit under a moment below 0.01 kN·m read the axial ratio alone and passed with no moment capacity left; it now checks the moment and fails.
