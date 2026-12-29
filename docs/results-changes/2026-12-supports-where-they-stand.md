# Columns, walls and beams set off their nodes

Members can stand off the nodes they are modeled on: a column flush with the slab's edge, a column stack held by a face or a corner, an edge beam or an edge wall moved toward the slab. Two things were wrong for them.

## The analysis: rectangular columns moved by the wrong side

With no roll, the solver puts a column's depth h along global X and its width b along global Y. The rules that hold a column flush with the slab's edge, or by a fixed point, took them the other way round. A 20 × 70 cm column at an edge normal to X moved 0.10 m instead of 0.35 m, and stood 0.25 m out of the slab. Square and round columns were right.

Opening the project moves those columns to where the rule puts them. The members' eccentricities change with them, so solve again.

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

A wall on the floor's edge now moves as one piece up the building. Before, each storey was read alone, and two storeys of the same wall could end 7.5 cm apart.

The re-check notice is shown to projects with a frame member or a wall standing off its nodes in plan. Members only lowered to the slab's top are not affected.
