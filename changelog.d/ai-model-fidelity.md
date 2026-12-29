### Fixed

#### Stabileo AI: sizes out of range are shown, the project's steel is used, and unknown fields are refused (2026-12-27)

A draft now shows, before it is applied, members longer than 200 m or shorter than 0.1 m, line loads above 1000 kN/m and point loads above 10 000 kN: a length in millimeters or a load in N is seen, and nothing is rescaled. A generated model, or a material written with its id alone, takes the steel of the project's codes instead of Steel A36. `edit_model` refuses a material or a section written with a field it does not have, naming it, instead of dropping the field and reporting the change as done. In Basic 2D a roof truss is drawn as a plane model that solves there, and the generators of sheds, footbridges and space structures are refused as a call or as text. A stair written under a closed slab is a problem of the draft also when no plan reading was confirmed, with the slab, its level and the area it covers; nothing is cut that was not written.
