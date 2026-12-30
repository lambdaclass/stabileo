# Columns, walls and beams set off their nodes

Members can stand off the nodes they are modeled on: a column flush with the slab's edge, a column stack held by a face or a corner, an edge beam or an edge wall moved toward the slab. Two things were wrong for them.

## The analysis: rectangular columns moved by the wrong side

With no roll, the solver puts a column's depth h along global X and its width b along global Y. The rules that hold a column flush with the slab's edge, or by a fixed point, took them the other way round. A 20 × 70 cm column at an edge normal to X moved 0.10 m instead of 0.35 m, and stood 0.25 m out of the slab. Square and round columns were right.

Opening the project moves those columns to where the rule puts them. The members' eccentricities change with them, so solve again.

Of the gallery's generated buildings only the one between party walls holds rectangular columns flush with an edge. Its corner columns of 20 × 60 cm now move 0.10 m along X and 0.30 m along Y, where before they moved 0.30 m and 0.10 m. Its loads add up to the same. The largest column force goes from 1235 to 1270 kN, and the largest moments at the supports pass from about Y to about X with the eccentricity.

## The concrete sheets: every support read as centered on its node

The sheets took a support to reach the same distance on both sides of its node.

| What was read | With the support centered | With the column's outer face on the node |
|---|---|---|
| Length available to anchor a beam's bars in a 70 cm deep edge column | 1.40 m less the cover | 0.70 m less the cover |
| Far face the hooks were drawn to | 0.35 to 0.70 m out of the column | the column's outer face |
| Footing under it | at the node, with the reaction about the node | under the column, with the moment the reaction makes about there |
| Core walls | on the nodes | where they stand |
| Slab strips over an edge beam or wall | cut at half its width either side of the line | cut at its faces |

The first row is on the unsafe side: hooks that do not fit could pass as anchored.

In the gallery's building between party walls, 100 elements had bars drawn outside the concrete, by up to 0.35 m. None has now, and a test checks every bar of that building against the concrete.

A wall on the floor's edge now moves as one piece up the building. Before, each storey was read alone, and two storeys of the same wall could end up to its whole thickness apart: around a lift shaft the storeys went to one side and the roof piece to the other.

This also reaches the gallery's building with a lift core, whose shaft walls are 20 cm thick. Its loads add up to the same, the largest column force stays at 2019 kN, and the largest horizontal reaction goes from 51.5 to 49.5 kN.

The re-check notice is shown to projects with a frame member or a wall standing off its nodes in plan. Members only lowered to the slab's top are not affected.
