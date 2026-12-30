# Beams with their section turned

The solver gives a member's moments about its own local axes. The design of a beam needs to know which side of it they pull, and it took a positive moment as pulling the underside. That holds while the local z axis points up. It does not when the beam or its section is rolled 90°, 180° or 270°, when it was reversed (I ↔ J) in PRO, or when its local y axis is stated some other way.

Every beam is now designed as it stands: h is its vertical side, and a positive moment pulls its underside, whichever way its axes point. The analysis did not change.

## Concrete

| How the beam is told | Reinforcement sheets, before | Design stage, before (beams of one element) |
|---|---|---|
| As drawn, or reversed in Basic | right | right |
| Rolled 180° | right steel, bars drawn upside down in 3D | top and bottom steel exchanged |
| Rolled 90° | top and bottom steel exchanged | the same, and width taken as depth to detail the bars |
| Rolled 270° | top and bottom steel exchanged | right faces, width taken as depth to detail the bars |
| Reversed in PRO, or local y stated the other way | top and bottom steel exchanged | the same |
| Local y stated vertical | section lying on its side, with no moment | as rolled 90° or 270° |

Beams the analysis cut into several elements already had their faces right in the Design stage. Rolled a quarter, they also took the width as the depth.

A beam rolled a quarter under a slab is designed as a rectangle and keeps its check in both directions. Its flange, which was measured on the section as drawn, is not counted.

When the sizing makes a refused beam deeper, it now enlarges the side that is vertical.

## Steel

The upper flange is the one on top as the member stands. On a vertical member it is the one on the side of local z. The holds stated on each flange are read on that flange in every steel code, whichever way the axes point.

| IPE 300 of 7 m, clamped, upper flange held every 1.5 m, upside down | Before | Now |
|---|---|---|
| EN 1993-1-1 | 0.48 | 0.96 |
| IS 800:2007 | 0.53 | 1.05 |
| AISC 360-22 | 0.28 | 0.36 |
| ABNT NBR 8800:2024 | 0.28 | 0.39 |

## Levels, plans and columns

The centre of rigidity of a level, a column's size along each direction when it is drawn or placed by a face, the grouping of columns into stacks and the detailing of a column read a stated local y axis too. They only read the roll.

The re-check notice is shown to projects with concrete beams in one of those positions, and to those with steel beams whose z axis points down and have a flange held.
