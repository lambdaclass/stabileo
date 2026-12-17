### Fixed

#### TS 500 beam stirrup limits checked for every combination (2026-11-30)

A TS 500 beam's stirrup spacing limit, longitudinal torsion steel and combined shear and torsion section check read only the peak shear and the peak torque. A combination with less shear but axial tension can lower the cracking shear enough to ask for the dense spacing, or to make the torque crack the section, and that combination was never checked against those limits. Every combination is now checked, the row shows the governing one, and the combinations table counts these limits in each combination's ratio.
