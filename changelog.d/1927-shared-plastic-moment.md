### Fixed

#### Plastic analysis releases a collapse factor its certificate proves

The 2D and 3D plastic solvers and their certificates compute each member's plastic moment with one shared function, rounded down from the exact moment of the section's inputs. A correct 2D collapse factor that lay one rounding step above its certified lower bound is no longer withheld, and the published factor is the certified lower bound.
[Results change](../docs/results-changes/2026-11-shared-plastic-moment.md)
