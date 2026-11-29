### Changed
#### Building mode: tidier steps, stories with their section, loads in the review (2026-11-29)

The steps of the Building panel are all the same size, stay at the top of the panel while it
scrolls, and fold away into one line that names the current step. The storeys table draws the
building in section down its first column, one band per row, so the band of each storey sits beside
its row, the top level included; a click on a band works on that storey. The templates show the DXF
plan and the linked IFC as two parts of one card, and «Load» on a storey's row opens the file picker
at once.

The floor loads left the storeys table for the last step, now «Review and loads». There the loads
are given two ways that add up: a dead and a live load per storey, as CYPECAD does, where the live
load can be taken from the floor's use (CIRSOC 101-2025, Tabla 4.1) or copied to every storey; or
the loads by code from the auto-generator, the zones of use and the loads drawn on the plan.

Choosing «column» or «wall» draws what was chosen whatever its proportions; «by shape» keeps the
five-times rule. The choice is also in the Columns panel. A slab drawn to the faces of columns wider
than its beams, or past a narrow column, now rests on those beams instead of being reported free.
In the plan view, a selected slab shows its sides on beams or walls solid and its free sides
dashed, and a selected beam outlines what carries it at its ends.
