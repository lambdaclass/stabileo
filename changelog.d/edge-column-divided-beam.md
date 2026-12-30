### Fixed

#### The model review no longer takes an edge beam for loose where it crosses its own column (2026-12-29)

Where a column stands off its node, a division of the edge beam can fall on the column's line on its way to the node they share. The review reported those nodes as not connected and asked to split the column. It now follows the beam to the joint. A beam that stops on the column without reaching their joint is still reported.
