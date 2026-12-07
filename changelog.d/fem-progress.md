### Added
#### An analysis of the ground or of a joint tells how far it has got (2026-12-07)

`analyze_soil` and `analyze_joint` take an optional second argument, an object with a `progress(json)` method, and call it as they work. For the ground it is the stage under way, the part of its change applied so far and, while a factor of safety is looked for, the factor the ground has held at and the step being tried. For a joint it is the combination under way and the multiple of its forces carried, which goes on past one when the limit is looked for. Called with one argument they behave as before, and watching changes nothing in what they return.
