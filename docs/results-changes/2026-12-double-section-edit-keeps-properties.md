# A section of several profiles keeps its own area and inertias when it is changed

A section without geometry of its own (typed properties, an AISC angle or channel, a pair of profiles) is read as a rectangle when its `b` or `h` is typed: A = b·h and the inertias of the rectangle follow. The store applied this to every edit that carried `b` or `h` and named no shape.

An edit into a pair of profiles names no shape, because a pair has none, and carries the pair's overall `b` and `h` together with its own area and inertias. Those were replaced by the rectangle's.

## How a user reached it

In PRO, in the steel verification: a group whose section is a pair of angles, the connectors of its pairs declared, and a proposal adopted that is another pair. The steel sheets write the new pair over the section. Pairs are proposed there since 2026-12-07 (#2764).

Not reached by: a pair chosen in PRO, Sections (that tab adds a section, and reopens only drawn and template sections, which have geometry); a single angle of the metric catalogue changed for a pair (it has geometry); the profile picker of the sheets (single profiles only); a unified plan or a bulk change (they add a section).

## Reproduction

A 3 m strut of 2 L 76×76×9.5 at 10 mm, 700 kN, checked to CIRSOC 301: fails at 3.03. The proposal is 2 L 127×127×11.1. Once adopted:

| | Pair | Stored | Ratio |
|---|---|---|---|
| A | 54.3 cm² | 335 cm² | 6.17 |
| Iy | catalogue × 2 | rectangle | 5.50 |
| Iz | placed at 10 mm | rectangle | 11.45 |

It shortened 0.162 of N·L/(E·A). The sheet's ratio, 0.875, was right: the check reads the angles from the catalogue and the force of a single strut does not depend on its area. Over the 88 pairs of the metric family at 10 mm the area is 2.7 to 9.7 times too large and the inertias 2.7 to 19.5 times.

What came out wrong: displacements and service deflections (too small), the stresses drawn on the members (too small), the self-weight (too large), and, in a hyperstatic structure, the share of the load each member takes.

## What it is now

- An edit that brings a valid area and both inertias keeps them, and a section of several profiles is never read as a rectangle, whatever part of it an edit brings. Typing `b` or `h` on a section with no shape and no make-up still gives the rectangle.
- A project saved with a pair in this state gets its properties back when it is opened, composed from the profiles stored with it. No profile of the catalogue fills its box, alone or in any arrangement (a round bar comes closest, at 0.79), so an area of exactly b·h identifies the state. The re-check notice says so, and the results stay marked as out of date until the project is solved.

## Limits

- A share link does not carry what a section is made of. A project shared by link while it was in this state opens with the rectangle's properties and no notice.
- A section stays as it is when its profile is not in the catalogue, or the catalogue does not give its centroid (the AISC angles). The steel sheets do not check or propose those pairs. Its notice comes back at every opening, whatever build solved it, until the section is changed.
- If the area was typed again after the change, the section is not recognised.
