### Added
#### Watch Stabileo AI build the model, or have it appear whole (2026-12-02)

While Stabileo AI works, a status over the model says what it is doing and, as its answer streams
in, how many levels, columns, beams and slabs it has written so far, while what is already written is
drawn over the canvas as light lines, or with their sections when the view shows sections (buildings on a grid or on the plan, and free 3D models). The draft then goes up on the
canvas piece by piece, storey by storey from the bottom (columns, walls, beams, slabs), in one to
three seconds whatever its size; "Show all" ends it at once. Unticking "Watch the AI model" in the
panel shows "Loading the model…" instead and the draft appears whole when it is ready; the choice
is kept for the next visit. Only the view changes: the draft is whole from the start, so Apply,
Cancel and undo work as before.

A free model (`create_model`) whose loads come without an id gets them numbered after the highest
one given, instead of being refused with "load has no valid id".

Stabileo AI writes a typical floor once: on the plan, a beam or slab on several floors is one entry
with `levels`, and a grid level can repeat one below it with `same_as`. Building a model asks for
medium effort instead of high. Together they took a five-storey building over a DXF from 7 min to
about 2 min.

#### Fixes

- **Walls met again by another wall meshed finer every storey.** Re-meshing a wall to meet a new
  one took its own old mesh nodes as nodes to meet, and read its mesh size from one shell. A lift
  core drawn storey by storey grew from 18 shells to 4 047 on the second storey and 18 411 on the
  third, and the AI's five-storey building never finished placing. The old nodes go first and the
  wall keeps the size it was meshed at (`meshSize`); every storey has 18 shells again.
- **"Model applied and solved" after an analysis that stopped.** Apply now says the analysis did
  not finish when there are no results.
