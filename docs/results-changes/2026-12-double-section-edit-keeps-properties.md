# A double section edited in place keeps its own area and inertias

A section without geometry of its own (typed properties, an AISC angle or channel, a pair of profiles) is read as a rectangle when its `b` or `h` is typed: A = b·h and the inertias of the rectangle follow. The store applied this to every edit that carried `b` or `h` and named no shape.

An edit into a pair of profiles names no shape, because a pair has none, and carries the pair's overall `b` and `h` together with its own area and inertias. Those were replaced by the rectangle's.

## Reproduction

In PRO, Sections: add 2 L 102×102×12.7 back to back with a gap of 8 mm, open it again and set the gap to 10 mm.

| | Correct | Stored | Ratio |
|---|---|---|---|
| A | 48.7 cm² | 216.6 cm² | 4.45 |
| Iy | 456 cm⁴ | 1 863 cm⁴ | 4.09 |
| Iz | 1 041 cm⁴ | 8 192 cm⁴ | 7.87 |

For two UPN 200 the ratios are 4.97, 2.79 and 9.70. A 4 m tie of the first section stretched 0.227 of what it should.

It depended on what the section was before the edit: another pair, an AISC angle or channel, or an area and inertias alone gave the rectangle; an IPE, a W or a tube, whose geometry the app has, did not. A pair chosen for a new section was always right.

## What it is now

An edit that brings an area and both inertias keeps them. Typing `b` or `h` alone still reads the section as a rectangle.

A project saved with a section in this state keeps it, and solving again does not correct it. The re-check notice is shown to a project that holds a section of several profiles whose area is exactly b·h, which no pair or cluster of profiles has. Choosing the section again corrects it.
