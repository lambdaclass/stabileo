### Changed
#### The plan view drawn as a plan of formwork (2026-11-29)

The plan view of a story draws its elements as a plan of formwork does. Concrete columns and walls
cut through are hatched, and each column and beam is named with its size beside it («C3 30×40»,
«V2 25×50»); a steel one shows its profile and a timber one is written in brown. The stairs and ramps
that start on the story's floor show their risers, their landings and an arrow that goes up them,
and a ramp's arrow carries its slope. Labels are written in model units, as on a printed plan.

A one-way slab placed by a click in its panel then asks for the beam it rests on, and its joists run
across that beam. A steel or composite column placed by its fixed point turns by 90° with R, and a
column can be drawn up to the top level, whatever it is, from «to».

A column drawn over one on the story below continues it, as in CYPECAD: one more span with the same
name, up to the new level. A composite column cut in plan shows its steel profile inside the hatched
concrete.

The list of columns edits each storey's piece: its section is written as width × depth and grows
from the column's fixed point, the base is fixed or freed from its row, a column copies another's
sections and buckling data storey by storey, and the picked columns are renumbered C1, C2, … in the
order they were picked. The rows of what is selected in the model are marked.

A stair or ramp can also go into the analysis as loads on its supports, as CYPECAD does: it is solved
apart as one slab along its walking line, and its reactions, dead and live, go as line loads on the
beam at its foot and at its head, across its width. The stairs placed are listed in their step, each
with how it went in, and can be deleted from there.

Beams have a «boundary» type, CYPECAD's «zuncho»: it closes panels without a beam's stiffness, as a
band of slab or, drawn by its axis, as a line of no width. A slab placed in the panel it closes takes
that side as free. Boundaries are drawn dashed in plan and listed with the story's beams, where they
are deleted.

A slab can be placed as «to define»: it is drawn and seen with a «?», the review lists it, and the
analysis stops until it gets a type.

At a step between slabs the beam follows, as in CYPECAD: a dropped beam keeps its top flush with the
higher slab, and a flat one grows from the lower slab's underside to the higher one's top. A slab
already placed takes a new rise from «Assign current type».

What is selected in the plan view shows grips, as in AutoCAD: a beam's two ends and its middle, a
column's centre. A click on an end and another on the plan carry that end there, the beam placed
again so it frames into what it meets; a click on the middle or the centre moves the element. The
points are taken with the drawing's snaps, aids and typed input.
