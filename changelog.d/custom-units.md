### Added

#### Custom units: a length, a force, and any magnitude on its own (2026-12-30)

The four unit systems stay as quick options, with the same values and labels. A project can now also be read in any length (mm, cm, m, in, ft) and any force (N, kN, MN, kgf, tf, lbf, kip), which give the rest of the units, and each magnitude can be changed on its own, for example line loads in kgf/m with moments in kN·m. The decimals of each magnitude are set in the same place, and a load that exists never reads as 0 with automatic decimals.

The choice reaches fields, tables, the drawing, diagrams, colour scales, results, the load generators, reports, Excel and CSV files, listings and what Stabileo AI reads and says. The model, the results and the saved file stay in SI. Design sheets of each code keep the units the code is written in.

### Changed

#### One source of conversion factors (2026-12-30)

Every unit is built from the exact definitions of the pound-force, the kilogram-force, the inch and the foot. Two of the readers of other programs' files used 1 kip = 4.4482216 kN and 1 ksi = 6.894757 MPa: an imported value now differs by up to 4 parts in 100 million.
