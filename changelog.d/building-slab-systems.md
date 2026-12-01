### Changed
#### Slabs drawn on the plan as they are built, turned to any angle, and their system on any plate (2026-12-01)

The plan view draws each slab as its type is built, to scale and inside the slab, its holes left
out: a joist slab's joists by their two faces at their spacing, a waffle's ribs both ways so its
coffers show at their size and none over its drop panels, the joints between a hollow-core floor's
planks at their width, a composite deck's ribs at their pitch, and a double arrow along the span of
a one-way slab. A solid slab keeps its cross, now clipped by a hole under it.

The joists, planks and deck ribs, and a waffle's ribs, run at any angle: typed in degrees in the
drawing bar and in the slab's list, or along X or Y with a click. A one-way slab placed in a panel
takes the angle square to the beam clicked, oblique ones included. The plan, the 3D view, the check of
where the joists rest and the design's reading of the panel all follow the angle; the design reads
the moment about the face normal to it. A hollow-core floor also takes its plank width (120 cm
unless given), with its cores to match. In 3D the ribs of joist and waffle slabs end exactly on the
slab's edge and its holes, at any angle, as the hollow-core planks do.

Specifications › Surfaces has a «Slab system» card: a slab, or a horizontal plate drawn with the plate
tool, takes there any type the building's drawing gives (solid, joist, waffle, hollow-core,
composite, post-tensioned, on grade) with its ribs or planks, the direction they run and its
material. The analysis then takes its equivalent stiffness and real weight as it does for a slab
drawn in the building.

#### Each element in its colour, steel columns that stand out on the plan, a slab edited where it is picked (2026-12-01)

In PRO's 3D views each element takes a colour by what it is and what it is made of, instead of a
colour per material number that painted some slabs and walls violet and others grey. Columns,
beams, each type of slab, walls, stairs and footings each have their own; steel and timber members
take their material's. Settings › Model offers two schemes, told apart (each element in its own
shade) and realistic (concrete grey, steel and timber as built), and every colour can be changed,
kept in the browser. View › Colour of the elements shows what each colour is.

On the plan view a steel column's profile is filled in steel blue with a light edge, inside its
concrete when composite, so it no longer blends into the slab under it.

The building's edit card for a selection names what is picked, shows a slab's fields (typology,
ribs, thickness, direction, material) to edit there, offers only the edits that apply, and says
what «take the drawing bar's type» turns the element into, as «Make it: joist slab · 30 cm». That
button also gives a slab the bar's direction and plank width again, which it had lost.
