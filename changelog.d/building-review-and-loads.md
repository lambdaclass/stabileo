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
with their cores, a composite slab over its deck's ribs, and a stair with its steps from the first
riser to the last, its soffit a waist under them, its landings with their top at their level; a
stair placed as loads only is drawn see-through. The equivalent plate the analysis uses is shown as
a ghost, still there to be picked. A setting in the stairs step shows them as ramps instead, their
landings where they are. A U stair drawn by its walking line crosses at the turn on one half landing
when the side between the two square turns is too short for a flight of three risers (CTE DB-SUA
4.2.2, DIN 18065); the landing is meshed in pieces that share their nodes with both flights.

A slab drawn on the plan has its top at its level before it is meshed too, as its shells will have
once meshed. Each beam sits against the real faces of the slabs along it, drawn before or after
them: a dropped beam flush with their top, an inverted one standing on their underside, one below
the slab (or of steel or timber) hanging from it, a flat one as deep as they are, a joist or waffle
slab counting its ribs and a precast floor its whole depth. The typology card draws the section
about to be modeled to scale, with its sizes: the beam against the slab being drawn, the slab with
its ribs and blocks, cores or deck. In the Slabs panel a joist or waffle slab takes its ribs (depth,
topping, spacing and width) instead of a thickness it did not use.

The sections view shows only the volumes as built: the offset arms and outlines, the shells' mesh
edges and the plates' outlines are left to the other views and to the plan view, where they help read
what rests on what.

While the Building panel is open the loads are hidden, so they do not cover the drawing; «Review and
loads» shows them on request, and closing the panel puts the view back as it was.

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

Each step of the Building panel lists what it has drawn, as a list that folds, each element a fold
of its own: the columns and walls; the beams, the slabs and the loads drawn on the plan, level by
level with the active storey open; the stairs and ramps. Folded, an element shows its name and what
it is; a button picks it in the model and another deletes it, and an element picked in the view opens
by itself. Opened, it is renamed and edited with the same choices the drawing offers: a column's
typology, profile, material, span, base and fixed point and its pieces storey by storey; a wall's
typology, thickness and material; a beam's typology, size or profile, material and pinned ends,
placed again and fitted to the slabs along it; a slab's type, thickness or ribs, direction, rise,
deck or soil and material; a load's value and case. A stair shows its section and is laid out again
with a new width, risers, finishes, waist, live load or way of modeling, the section following the
values before they are applied. Each edit is one undo step and goes through the same model the
members', plates' and specifications' panels show.

On the plan, a stair is drawn as an architect's plan draws it: its treads solid up to where the plan
cuts it, 1.2 m over its floor, a break line across the flight there and what lies over it dashed, each
landing outlined over a light fill, and the walking line from a circle at the foot to an arrow at the
head, labelled to go up; the storey above shows the stair arriving, fainter, labelled to go down. Its
plates are no longer drawn there, so a flight no longer changes colour where it passes under the
ceiling's halftone. A click on a stair or a wall in plan takes it whole, where the slab of the ceiling
over them used to be taken; among plates under the pointer, the storey's own comes before its
ceiling's slab and what shows from below, and hidden ones are passed over. A stair put on its
supports as loads can be picked too, and deleting it removes its loads.

While a tool draws on the plan, the pointer is a CAD cross with the figure of what is drawn, and the
view's mode button shows that figure and stops the drawing when clicked. The panel's drawing buttons
sit under the steps, held while the panel scrolls, and stop the drawing when pressed again. The
storey is chosen on the plan's bar, which also shows its template and the scope over equal storeys,
instead of a card repeated in every step. The bar at the bottom puts what is drawn and how on its
first line, the next element's typology, section, material and storey on the second, as each
element's list edits them, and the keys, a right click to stop and a right drag to move the view on
the last; it can undo the last element placed.

The two ways of modelling mix. Bars and shells drawn with the other tools join the Building panel's
lists while it is open, read as columns, walls, beams and slabs on their levels as the Physical
panel reads them, with no step of their own; what the Building mode drew is left as it is. The
Delete key on an element of the building picked whole deletes it as its list does: a slab with no
mesh yet, a stair with its plates or with the loads it was put as, a beam or a column, leaving no
empty element; one bar of a longer beam still goes as a bar. The members table names each unnamed
bar after the element it belongs to. A stair modeled with plates that rests on a slab is listed by
the review and in its stair's fold, with a button to put it on its supports as loads, and the
analysis names the stair when that joint stops it: a stair's plates are not meshed again to meet a
slab's, so that joint cannot be solved yet.

Opening another step while drawing hands the drawing to that step: from columns to beams the
beam tool takes over, the slabs step keeps a load being drawn, and the site and storeys steps stop
it; a paused drawing resumes as the new step's. Esc stops drawing, as a right click does, also
with the panel's draw button or a select of the bar still focused, and Enter closes a stair or a
polyline from there too.

Any beam drawn flush with the columns' outer faces is an edge or party-wall beam: it stays where it
was drawn and frames into the columns, whatever its typology, so the separate «edge» typology is
gone. A wall drawn the same way now keeps its line at both ends, from the foot of one column's axis
to the other, tied rigidly to each column; before, an end inside a column was pulled to its axis.
Walls take doors and windows on each storey, drawn on the plan with two points along the wall or
added in the wall's fold, meshed as rectangles around them.

A slab placed by a click no longer needs a panel closed on all four sides: where no beam or wall
closes it, the panel runs between aligned columns and loose ends, or along another slab's free
side, and those sides are free. Every slab says how it rests (on all sides, with free edges, as a
cantilever, on columns, with its joists reaching no support, or on nothing) in the bar when placed,
in its fold and in the review, and the slabs step dashes the free sides of every slab on the plan.
A slab's side along another slab rests on it, continuous. A slab's corners have grips to move them,
and «Fit to its supports» places it again so that a beam drawn later under a free side carries it.
Holes are drawn in a slab by rectangle as well as by polygon, and closed again from its fold.

A slab side counts as resting on a wall or beam when they carry it from end to end together with
what it runs into at its ends, so a slab over two walls in an L rests on both; its side goes onto
the wall's axis, where the wall's mesh meets it, as it does onto a beam's line. While a slab is
drawn, and while one of its corners is moved, each side shows what carries it, named, or dashed
where free, and a side carried only in part shows which stretch. A selected slab has a + in the
middle of each free side that rests it on the beam or wall running nearest it. A slab meets a
wall's mesh node for node even where the wall stops short of the slab's corner, and a column under
the slab no longer forces a mesh that splits the wall's joint.

In the solid and sections views a hollow-core floor's planks, cores included, are cut along an
oblique side and around a hole as drawn, also where a corner of the outline or a hole's edge falls
inside a plank, and holes are left out of joist, waffle and composite
slabs too. The fixed support in 3D is a block whose four sides carry its hatching.
