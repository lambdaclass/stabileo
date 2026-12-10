### Changed
#### Joint welds checked by their stress over segments of the seam (2026-12-10)

A weld's stress is now averaged over segments of its seam before it is held to its strength, as the usual check spreads the forces along a weld once plasticity has cut its peaks. A segment is a twelfth of the widest wall of the member whose edge is welded, or a twentieth of the longer side of a plate, from 8 to 50 mm (`WeldInput.segment` states another). Each weld reports its most loaded segment on each side with its stresses, the peak at a point (`peakUtilization`, which depends on the mesh) and the mean along the seam (`capacityUtilization`). `options.weldStress: "peak"` checks the peak instead. `WeldRule.perpendicular` holds the stress normal to the throat to its own limit (EN 1993-1-8 4.5.3.2(6)) in a new `weldNormal` check, which decides. Against 237 welded joints of a program in use, the median weld utilization went from 28 % above its values to 5 % below them, with the same verdict on 256 of 275 joints as before. The check that decides a weld is still its averaged plastic strain: the stress of a segment never passes the strength the throat yields at.

#### Plates a bolt clamps start in contact across a hair of gap (2026-12-10)

Plates a bolt clamps are drawn together as it is tightened, so a gap between them of half a millimetre or less, left by how the plates were placed, now starts closed. A plate held out of its plane only by those it is clamped between was a mechanism from the first step when its faces stood a twentieth of a millimetre off theirs.

#### A tube a plate is slotted into turns its facets to the plate (2026-12-10)

A circular hollow section is a ring of sixteen flat facets with a flat centred on each axis. A plate slotted into the tube in a plane of its axis then cut away most of the facet it passed through, leaving two strips thinner than the wall that yielded long before the tube did. The joint now turns the facets of such a tube so that an edge between two lies in the plate's plane (`SectionInput::Pipe.turn`, half a facet by default); a member whose wall outlines are given keeps them as they are. On a slotted brace of the contrast the tube's wall went from yielding at 30 % of the forces to 0.1 % of plastic strain, and the weld to 76 % against the program's 75 %.
