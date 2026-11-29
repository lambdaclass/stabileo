### Changed
#### The Building panel in steps, drawn on the stories' templates (2026-11-29)

The Building panel is a row of steps, as in Basic mode: Project, Stories, Columns and walls, Beams,
Slabs, Stairs and ramps, and Review. Each step says when it is done and what it is missing, and a (?)
beside them explains the workflow in place of the Building card.

Project sets the material of each kind of element (columns, walls, beams, slabs, foundations) and can
apply it to what is already drawn. Stories is one table: name, height, elevation, template, similar
to, dead and live floor loads, and rigid diaphragm. A height changed moves the levels above, a story
can be inserted or removed, and a template laid on one story can be used on others. Only the
template of the story being modeled is drawn. The axes are optional and come after the levels.

Columns and walls are one tool: a rectangle more than five times as long as it is thick is a wall,
and the bar says which it will be before the click. Concrete and timber columns take their section
from the drawing; steel and composite columns take a profile from the catalog, placed by its fixed
point, with the profile's outline shown before the click. The column list shows each column's first and last story, which can be
changed.

A beam's typology now changes the model. A dropped beam (the default), an edge beam or a
post-tensioned one shares its top with the slab's; a flat beam is as deep as the slab; an inverted
one stands on it; one below the slab, steel or timber, carries it under its underside and does not
take it as a flange. Only the depth is set: the width comes from the drawing. Beams go along X, Y or
free, and steel beams and diagonal braces take catalog profiles.

A slab is placed by a click inside the panel its beams and walls close, or drawn as a rectangle or a
polygon, and a hole is cut in it the same way. While slabs are placed by panel, each panel the
beams close lights up, and a «?» marks the ones still without a slab. Its top sits at the story's level. A joist or waffle
slab is modeled with the stiffness of its ribs, with their weight made up as a load, and drawn in
plan with its ribs. A rise or drop moves the next slabs and beams up or down from the level, and the
plan marks it.

Stairs and ramps are drawn by their walking line, from one story's floor to its ceiling or between
other levels. Each side is a flight of steps or a stretch of ramp (R switches it) and each corner a
landing. While it is drawn the panel shows it in section, with its risers, treads, slopes, the levels
of its landings, and what fails the riser, tread, Blondel or slope limits; a flight's risers and the
first and last riser can be set by hand. Each flight is designed as a stair, and the beams it lands
on are cut so it bears on them.

Review lists what looks unfinished, story by story: a beam with a free end, a column on nothing or
short of a level, a panel closed by beams with no slab, beams that overlap or nearly meet, a slab
with a free edge, a raised or lowered slab with a side no beam carries, a stair or ramp that lands
on nothing, an element off its story's template, and a story with nothing to draw over. A click
takes the reader to the story and selects the elements.

Loads are drawn on the plan too, from the drawing bar (Q) or «Draw loads on the plan» in Slabs:
point, line, rectangle or polygon, with a value and a load case. Each goes on the slab under it as
an area load over a zone, so it follows the slab through every mesh: a line load over a strip as
wide as the wall it stands for, a point load over the square patch of what bears there, with the
same total. The plan shows each one's outline with its value and case.

While drawing, the status bar has AutoCAD's drafting aids: object snap (F3) with the template's and
the model's points, ortho (F8), polar angles (F10) with their step, object tracking (F11), and a
fixed X or Y direction. A point can be typed as a length, as `@dx;dy` from the last point, as
`length<angle`, or as `x;y`.

What was drawn is edited with the usual selection: a card at the top of the Selection panel, and in
the Building panel, acts on the building elements selected. Columns and beams move by two points; a
column takes along what frames into it. Beams are copied by two points, extended or trimmed to a
point on their line, aligned so a face passes through a template line or another element's face,
split where clicked, joined when in line, released at either end (marked with a circle in plan) and
given the type set in the drawing bar; slabs take its thickness and type. A column's fixed point
can be changed. Deleting a beam between two slabs asks which slab stays, and that slab then covers
the panel the beam leaves. Each point is taken on the plan with the same snaps, aids and typed input
as the drawing, and each edit is one undo step.

Copying to other stories moved to Transform. The between-axes placing, the Tools tab, the scope
widget in the corner and the Building card are gone.
