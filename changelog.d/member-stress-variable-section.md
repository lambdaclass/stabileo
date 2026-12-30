### BREAKING (results)

#### Member stresses in members of variable section take the section at each point (2026-12-29)

In a member of variable section, the stress colour maps, the values written beside the members and the Stresses sheet of the exported workbook used the section at end I along the whole member. Where the section is smaller than at that end the stress was shown too small: 0.83 MPa for 7.5 at the 200 mm end of a beam 600 mm deep at end I. They now take the outline at each point, as the member stress table on screen already did, and the maps say that the largest value is the largest of the points read. Forces, reactions, displacements and the design checks do not change. Check again what was decided from the maps or the workbook. [Results change](../docs/results-changes/2026-12-member-stress-variable-section.md)
