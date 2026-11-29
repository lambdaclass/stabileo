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

In the solid and sections views the building is drawn as it is built: a joist slab's topping and
ribs one way, a waffle's ribs both ways with its solid drop panels, a hollow-core floor's planks
with their cores, a composite slab over its deck's ribs, and each flight of a stair with its steps.
The equivalent plate the analysis uses is shown as a ghost, still there to be picked. A setting in
the stairs step shows them as ramps instead, their landings where they are.

A waffle slab now has solid drop panels at its columns, reaching L/6 from each column's axis towards
its neighbours (CIRSOC 201-2025 8.2.4), as zones of the plate of the full depth: the mesh gives their
shells that thickness, and the ribs' weight added over the slab is taken off them. A hollow-core or
composite slab is seated from a generic catalogue (hollow-core self-weight from producers' sheets
and the PCI Design Handbook, its stiffness as 0.8 of the solid slab; Cofraplus 60 and the 2 in and
3 in decks of the Steel Deck Institute), each value replaceable. A slab on grade rests on vertical
springs of the subgrade modulus times the area each node carries, written again for every mesh, with
soils to start from (Bowles). A right click stops drawing, and a button takes it up again.

The storeys table takes a foundation level under the lowest storey: the columns drawn from it stand
on the footings, their base fixed. In «Review and loads», the walls of a template's layer become line
loads on the slab of their level: the two faces of each wall give its axis and thickness. In the
drawing bar, the element kind keeps the accent and the way of drawing a quieter mark.
