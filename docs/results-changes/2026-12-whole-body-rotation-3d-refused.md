# A 3D structure free to turn as a whole is refused

A node of a space frame has three rotations. Where no member resists one, as at a node that only truss bars reach, the app adds a rotational spring of 1e-10 of the largest stiffness in the model so that the matrix can be factorised. The spring is lost in round-off beside any member.

It was added about the three axes of every node whose members left at least one rotation free, instead of about the free one. A member that releases My at a node still resists T and Mz there. If the whole structure can turn about the axis of Mz, no member deforms in that turn, and the only stiffness against it was the added spring: the solver found a stiffness where the structure has none.

## Reproduction

A 5 m beam along X. Its start holds the three translations and the rotation about X, and releases My. Its end holds Z only. Nothing stops it from turning about the vertical axis through its start.

| Load | Before | Now |
|---|---|---|
| 10 kN/m vertical on the span | solved, no warning | refused as a mechanism |
| 10 kN along its axis | solved, no warning | refused |
| 1 kN across, at the end | solved, 625 km of displacement | refused |
| the same beam with its end held in Y, any of these loads | solved | the same results |

Without the release, or with Mz released instead of My, the same free beam was already refused.

## What it is now

The spring acts about the global axes that complete the rotations the members and supports at the node already resist, as few as they lack. A structure stable without it gives the same results: the corpus of the results snapshot gate does not move.

The registry entry covers the refusal and concerns 3D projects with released member ends.
