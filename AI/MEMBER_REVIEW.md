# Beam and column review

This offline study separates two questions.

1. Which gap was created by an accidental deletion in a synthetic model?
2. Which missing member would change the model's load-weighted movement most if restored alone?

The first question needs evidence of intent. The second measures the response to a specific edit. A deliberate opening can have the largest effect. Neither question determines whether a building is safe.

## Paired simulations

[Frame generation](bracing/member_data.py) creates nonuniform rectangular grids with fixed supports, varying member sections across buildings, gravity, eccentric lateral loads and optional stacks of exterior truss diagonals. The generator creates planned gaps in vertical runs and as isolated exceptions. It removes one additional beam or column, with equal probability for the two types. It retains the joints, loads and restraints. It excludes ground-story column removals to avoid leaving an isolated fixed support.

[Grid extraction](bracing/member_grid.py) identifies possible frame members by joint coordinates. Each candidate is an absent edge between adjacent joints in X, Y or Z. Story numbers start at one. A column belongs to the story at its upper end. The generator renumbers the observed elements and checks that each joint has a path of frame members to a fixed base.

The Rust solver evaluates the observed model and every independent single-member restoration. Alternatives all start from the same observed model. The experiment rejects an entire building if any variant triggers the small-displacement warning. The manifest records the excluded seeds and solve counts. Other unexpected diagnostics or solver errors stop generation. Unbounded second-order warnings remain in the archive. These are first-order elastic responses under one load case per building.

The [archive reader](bracing/member_cases.py) checks the expected seeds, candidate order, warning counts and displacement consistency. It keeps the observed model and response separate from the planted omission and every hypothetical result. Each archive holds up to 32 buildings. Local archives are ignored by Git.

| Cohort | Seeds | Stories | Bays on each axis |
|---|---|---|---|
| Training | 20000–28191 | 4 or 5 | 3 or 4 |
| Validation | 30000–31023 | 4 or 5 | 3 or 4 |
| Regular test | 32000–33023 | 6 or 7 | 4 or 5 |
| Irregular test | 34000–35023 | 6 or 7 | 4 or 5 |

The irregular cohort has more vertical runs and twice as many isolated planned exceptions per member type. Training and validation draw from both patterns. Intentional gaps are experimental controls. The generator does not establish that they are suitable engineering choices.
