### Fixed

#### A mat or strip footing strip no longer passes on bars it does not hold (2026-11-30)

A strip of a mat or strip footing was credited its share of the meshes per metre of width, which can include part of a bar lying outside it. Where the strip's bending or shear passes only on that share, and not on the bars whose centres lie inside it, the row now carries a failing line saying the strip's steel is not verified.
