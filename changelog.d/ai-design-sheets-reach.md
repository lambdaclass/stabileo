### Fixed

#### Stabileo AI: the design sheets' commands are one step to undo, name commands that exist on stabileo.com, and the review reads every sheet (2026-12-29)

On stabileo.com, where PRO's Design stage is not offered, a change the assistant could not write with `edit_model` sent it to `use_app design`, `detailing` or `connections`, which are not there: it now names `design_concrete`, `design_joints`, `set_composite` and `set_timber`, and it is told what the site does not have (the detailing workspace, drawing sheets, listings, design notes, budget, collaboration and published versions) so it says so instead of offering them. A timber class given with its service condition, an infill placed with its struts and a floor's settings for walking on several levels were two, three and one-per-level steps to undo: each is one now, and the solve stays where the stiffness did not change. Every number the assistant is told to give says its unit.

The review after a model now reads the other design sheets too (timber, aluminium, composite members, ribbed and hollow-core slabs, post-tensioning, particular elements, fire, the steel joints once some are designed, and floors under walking): what fails is a finding to fix on its members, what a sheet could not read is left as pending, and what passes carries the notice that the sheets are a module in testing; the assistant's own reading is told not to call those members verified. The steel reading says so as well.

A reading now says what it stands on: the code with its edition, how many combinations and whether their analysis is first or second order, the check that governs each of the worst members, and why the members held back are not verified (second-order moments to run, data to declare, outside the checks' scope, left out). A steel correction ends in words, not in a key that reads as «verified». Fire is read at the ratio of the steel sheet without the steel having to be asked for first: before, `set_fire` followed by `check_sheet` answered with no elements. A floor read while the person moves to another project no longer writes its settings on the project that came.

A reading is told to the assistant even when it asked for nothing after the steps: with real models, one in six conversations ended in «Done: Connections» with the unresolved joints never said. The reasons a steel member is held now include the checks it could not read, and they send the assistant to the analysis the sheet reads (P-Δ on each combination), not to the second-order study, which the sheet does not read.

### Added

#### Stabileo AI: more of what the design sheets hold (2026-12-29)

The assistant sets the steel's fire protection, the least concrete sizes and timber's charring (`set_fire`), the capacity design of the concrete frame and its inertia factors (`set_seismic_design`), what a proposed steel profile must meet and the steel's seismic system (`steel_criteria`), a coupling beam's diagonals and a timber dowel connection (`set_element`), a composite beam's slab steel and the load cases cast before the concrete hardens (`set_composite`), gives lighter profiles to steel far under its capacity (`lighten_steel`), shows any sheet full screen on its tab (`open_sheet`) and downloads it as its workbook (`export_sheet`). Each uses the sheet's own editor and check: the assistant calculates nothing of its own.
