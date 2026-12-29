# Concrete bar rows, turned columns and tube joints (2026-12-28)

PR **#3132**. Results-change entry `design-soundness-audit`. Found by property tests that run every
design code on the same sampled members.

- **EN 1992 beams** (and BS EN 1992, Código Estructural, NTC 2018). `faceLayers` took each group of
  bars as a row. Seven Ø20 written as one group in a 25 cm web are drawn in two rows but were read in
  one, with too large an effective depth. The rows are now those of the layout that is drawn, for
  bars proposed and adopted.
- **Storey stability.** Q = ΣPu·Δo/(Vus·lc) read the columns' shear with axes that ignored the
  section's rotation and the member's own local y. Turned 90°, the shear landed on the other
  direction and a sway storey could pass as non-sway.
- **Tube joints.** T, Y, X, gapped K and now overlapped K joints read every combination instead of
  one, and the chord's bending enters its stress function.
- **Cracking by bar spacing** (ACI 318-19, EN 1992). When the thinnest bar of the list still stood too
  far apart, the proposal failed its own check. It now adds a bar.
- **Wall proposals.** The five copies of the loop that sizes a wall's bars stopped after 12 or 24 steps
  and could hand over bars that failed their own checks (EN 1992, IS 456). One loop now goes on until
  the bars verify or no larger bar fits, and a larger bar opens its spacing so the steel grows a
  little at a time.
- **EN 1993 shear on slender webs.** Past h/t = 72ε/η the web needs EN 1993-1-5, which is not read. The
  member was already held as incomplete, but its shear row, read at midspan where V = 0, showed as
  verified. The row now says it is not evaluated.
- **IRAM MC channels** had no torsion constant, and a 3D solve with one stopped. They take the J the
  AISC Shapes Database gives the same sections.

Values that do not change, but are now given: NBR 8800 beams with non-compact or slender flanges
(FLM), which were held; the summary of seismic loads, which named the X base shear when Y governed.
