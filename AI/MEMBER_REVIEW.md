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

## Reproduce and inspect

Use the dependencies in the [AI setup instructions](README.md#run-the-pipeline) from the repository root. The full study is opt-in because it requires more than 180,000 independent linear analyses.

```sh
AI/.venv/bin/python AI/pipeline.py members
AI/.venv/bin/python AI/pipeline.py inspect
AI/.venv/bin/python AI/pipeline.py inspect --model AI/runs/members/example.json --method jepa
```

The run writes `AI/runs/members/`. Open `demo.html` to rotate the frame, select a suggestion and reveal the answer. The two questions have different answers on most frames. The displayed percentages come from the stored Rust analyses. Each gap is filled independently, with the original member's properties.

For an interrupted sweep, `members --resume` reuses completed simulation archives if the generator and solver fingerprints match. It rebuilds features and retrains. Running `members` without that flag regenerates all archives. `verify` replays the available study outputs and checks the demos. The Rust integration checks also run during `members`.

The [inspection command](bracing/member_review.py) accepts a raw `solve_json` 3D frame JSON file. It runs one linear analysis of the supplied model and ranks gaps without filling them. Pass `--known-gap NODE_I NODE_J` for each intended opening to keep its endpoints out of the suggestions. The default input is the generated example, and the output is `review.json`. It returns up to three candidates for each question even when all gaps are intentional. It never adds a member to the input.

The reader expects a complete axis-aligned lattice of joints, 2–6 bays per axis, 3–8 stories, adjacent frame edges, optional one-panel trusses and nodal forces without applied moments. Beneath the first story, the support joints have no horizontal frame members. Coordinates use Z up. The study only tests the generated grids, unit conventions, fixed bases, idealized sections and loads. An accepted input outside that distribution has no measured accuracy.

## Ranking models

[Local features](bracing/member_features.py) represent each gap by its two endpoints and the six possible axis-aligned neighbors of each. The first local coordinate follows the candidate member. The model sees adjacent frame connectivity, geometry, neighboring stories, truss counts, section properties and loads. The response version adds signed joint displacements, relative movement and a translational stiffness estimate from one analysis. The stiffness estimate omits rotations and redistribution.

[Training](bracing/member_model.py) uses two outputs. One locates the removed member among all gaps. The other estimates the relative reduction in load-weighted displacement when one member is restored. This reduction is `1 − (Fᵀu_after)/(Fᵀu_before)` with all loads fixed. Separate beam and column ranking losses prevent the more influential member type from dominating training. The JEPA variant also predicts the change in a moving-average encoder's representations of the two local displacement fields. Only the teacher sees the restored displacement field during training. Inference averages three initializations per method.

The [evaluation](bracing/member_eval.py) also compares three rules. Vertical continuity rewards a member repeated on adjacent and more distant floors. Relative movement ranks the displacement difference across the gap. The stiffness estimate weights axial and transverse components by approximate member stiffness. All methods use the same candidate lengths to seed a deterministic tie order.

Before scoring either test cohort, validation chooses the highest top-three omission rate, breaking ties by first place. For impact it chooses the highest mean fraction of the best available reduction captured by one suggestion, weighting beams and columns equally. For example, capturing 90% of a best available 10% reduction means a 9% reduction. Results include the unrestricted ranking and a ranking within each type. Paired 95% bootstrap intervals use 5,000 resamples of buildings with fixed networks.

[Roof response matching](ROOF_READINGS.md) adds four simulated three-axis readings as evidence about which member was removed.

## Compare revisions before guessing intent

Run `python3 AI/pipeline.py gallery` and open `AI/runs/revision.html` for the [saved example](reference/revision.json). In the frame, joints 71 and 241 occupy the same point. Only the schematic separates them. Brace 556 ends at joint 241, which can move independently of the rest of the frame. The approval covers removed braces 554 and 555. Reading it changes how the reviewer describes the opening and leaves the calculation unchanged.

| Version in the example | Peak horizontal movement | Local y moment at end of beam 3 |
| --- | ---: | ---: |
| Before the opening | 4.6375 mm | 0.158 kN·m |
| Opening with separate joints | Mechanism | Unavailable |
| Restore only the beam connection | Mechanism | Unavailable |
| Reconnect only the brace | 4.7501 mm | 0.000 kN·m |
| Reconnect the brace and restore the beam connection | 4.7499 mm | −0.533 kN·m |

The peak is the largest magnitude of horizontal joint translation across the model. In the last two rows, restoring the original connection changes this peak by less than 0.001 mm while materially changing one member’s end moment. Both results carry second-order warnings. Do not infer which beam connection the engineer intended from the solver output.

Run `AI/.venv/bin/python AI/pipeline.py revisions` after setting up the environment. The deterministic comparator matches exact endpoint coordinates. It can distinguish renumbering, removed bars, a changed end release and a specific split-joint pattern. It reads both inputs without editing them.

```sh
cd AI/runs/revisions
python3 ../../bracing/revision.py base.json change.json
python3 ../../bracing/revision.py base.json change.json --approval opening.json
```

Without the change request both removed diagonals prompt a question about intent. The approval names their original element IDs and the SHA-256 digest of the normalized baseline. With this evidence the same two removals are explained. The changed release and the brace attached to a separate joint at identical coordinates remain visible. Approval alone cannot authorize a structural conclusion. Every change still requires reanalysis.

The test takes the first 64 synthetic frames with at least two pairs of braces from seeds 36000–36199. It checks that reversing the joint numbering, renumbering members and changing insertion order preserve the displacement field in Rust. Removing an X still allows a linear solve in these frames. Splitting a brace endpoint onto a coincident joint produces a mechanism in each. A combined revision tests both changes alongside a changed release. All four combinations of restoring the beam connection and rejoining the brace are replayed in Rust, preserving the opening throughout. All 64 frames solve with the joint reconnected and report a mechanism with the joint split. A planar control uses the conventional shed under one 60 kN ridge load. Both removing a diagonal and splitting an endpoint produce a mechanism there.

**What would a report hide?** In each of the 64 frames, compare the two versions with the opening retained and the brace connected. Release the local y rotation at the end of the first beam with section 2. The magnitude of the change in end moment ranges from 0.00019 to 0.98246 kN·m with a median of 0.11821 kN·m. At 0.01 mm precision all 64 pairs display identical peak horizontal movements. At 0.001 mm, 54 pairs still match. The viewer lets you inspect all pairs. Rounding is sensitive to boundaries. Frame 36000 straddles 4.75 mm, so rounding to 0.1 mm actually separates those two values. These examples justify comparing connection definitions and local responses directly.

The scope is deliberately narrow. Use the six generated input tables, unchanged supports, materials, sections and nodal loads, and one original joint per position. A recognized split has one single-member truss endpoint and another connected joint at that location. Moved joints, parallel members, ambiguous duplicates and stale approvals stop the comparison. These tests do not estimate field accuracy or prove that an unlisted change is accidental.
