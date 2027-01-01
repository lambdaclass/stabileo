### Fixed

#### A footing's top bars anchor past every face that lifts (2026-12-31)

The reinforcement sheets checked the hooks of a footing's top bars only past the column face with the largest lifting moment. Where another combination lifts the other side, and that side is shorter, its bars could have no length to anchor and the footing passed. Every face that lifts now counts.

A strip proposed along a property line could also be reported as holding with top bars that do not anchor in the depth of its columns. The proposal now picks bars that do. Where the chosen diameters have none, it says so and keeps its size.
