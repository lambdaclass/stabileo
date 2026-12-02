### Added
#### Watch Stabileo AI build the model, or have it appear whole (2026-12-02)

While Stabileo AI works, a status over the model says what it is doing and, as its answer streams
in, how many levels, columns, beams and slabs it has written so far, while what is already written is
drawn over the canvas as light lines (buildings on a grid or on the plan, and free 3D models). The draft then goes up on the
canvas piece by piece, storey by storey from the bottom (columns, walls, beams, slabs), in one to
three seconds whatever its size; "Show all" ends it at once. Unticking "Watch the AI model" in the
panel shows "Loading the model…" instead and the draft appears whole when it is ready; the choice
is kept for the next visit. Only the view changes: the draft is whole from the start, so Apply,
Cancel and undo work as before.

A free model (`create_model`) whose loads come without an id gets them numbered after the highest
one given, instead of being refused with "load has no valid id".
