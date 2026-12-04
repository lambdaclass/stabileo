### BREAKING (results)

#### Column capacity ratios at full precision

A concrete column's axial-and-moment and biaxial load-contour checks rounded the capacity-to-demand ratio to three decimals before deciding the status, so a demand up to 0.05 % above the capacity was reported as near the limit instead of failing, and the utilisation did not agree with the printed capacity and demand. The ratio is now the full-precision quotient. Utilisations move by at most 0.033 % in the results corpus; no status changes there. A column at its tensile limit with any moment, or above φPn,max by less than 0.1 kN with a moment, now fails instead of reading near the limit or passing. See the [results change](../docs/results-changes/2026-12-column-capacity-ratio-precision.md#column-capacity-ratios-at-full-precision).
