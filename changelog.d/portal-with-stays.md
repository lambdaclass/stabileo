### Added

#### Solid-web portals with stays to the inner flange (2027-01-01)

The steel frame generator and Stabileo AI can take the inner flange of a solid-web rafter as held at every purlin by stays. The stays are not in the model, so the rafters that count on them are never verified: the steel sheet, the review, the calculation report and the exported files say what is missing until the engineer designs the stays and states the bracing. For a short shed Stabileo AI now compares the portal as it stands with the same portal on stays. The one on stays never comes first, and the steel it saves is only claimed when the stays are all that is left to confirm.

### Fixed

#### Steel: a flange stated free is not held by a heavier purlin (2027-01-01)

Where a level member as heavy as a steel beam framed into it, such as a purlin on a light portal beam, a flange with its lateral bracing stated was read as held there. Lateral-torsional buckling was checked over a shorter length: in a 16 m portal with IPE 300 beams and purlins the ratio goes from 0.64 to 2.00. Verify such projects again.
