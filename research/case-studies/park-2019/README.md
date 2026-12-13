# Park, Duthinh, Simiu and Yeo (2019): Citicorp Center, face wind and corner wind — first version

Route: `/research/case-studies/park-2019`. Catalogue area: `case-studies`. Research, not a design
tool. The production 3D linear solver (`solve_3d`) with rigid floor diaphragms, no research solver
and no change to the engine.

Source: S. Park, D. Duthinh, E. Simiu, D. Yeo (2019), "Wind effects on a tall building with square
cross-section and mid-side base columns: database-assisted design approach", Journal of
Structural Engineering 145(5), doi:10.1061/(asce)st.1943-541x.0002328; read in full from the NIST
author manuscript (PubMed Central PMC7909585), figures included. Every number used here is
transcribed by hand, with its table or figure, in `reference-results/paper-data.json`. No other
source gives numbers to this page.

## The case

The paper studies a 238.05 m, 47.8 × 47.8 m tower with the structural system of Citicorp Center
(New York, 1977): 48 office floors in six eight-story stacks over legs as tall as ten stories, a
chevron brace on each face of each stack that takes the loads to the mast column at the middle of
the face, corner columns interrupted at the top floor of each stack, a two-story transfer truss to
the four mid-side legs and a central core column that carries half the gravity load. It loads the
tower with pressures from the Tokyo Polytechnic University database (isolated square model, 1:5,
open terrain, 0° and 45° measured), 44.6 m/s at the roof, through a dynamic, second-order analysis
(six modes, 1.5 % damping) combined as 1.2D + 1.0L + 1.0W. Results: peak base overturning moments
(Table 1: face 5.35 / 6.01 / 6.58 GN m along / across / resultant, corner 4.31 / 2.90 / 4.35), peak
leg axial forces (Table 2: face 91.8 MN north and south, 104 MN west and east; corner 73.4–73.7 MN)
and DCIs of twelve members (Table 3). Corner winds are 20–30 % less demanding than face winds; the
paper concludes that the 1970s New York code can be read as allowing design for face winds and that
the history of the design and of the strengthening deserves a fresh look. The paper gives no connection
capacities and no figures for the strengthening, and nothing on the tuned mass damper; the page
models none of them.

## The model (`model.py` → `engine/tests/benchmarks/park_2019.json`)

A 3D frame, x east, y north, z up from the base of the legs; m, kN, MPa. 874 nodes, 1729 members.

- **Stories**: 58 of equal height, 238.05 / 58 = 4.104 m: ten for the legs (the paper's story
  numbering puts the first stack's lowest story at 11), then six stacks of eight floors.
- **Columns** (frames): per face a corner column, two intermediate columns at quarter width and the
  mast column at the middle; the legs continue the mast columns to the ground and are fixed there.
  Corner columns are left out of the top story of every stack.
- **Chevrons** (trusses): in each stack and face, two diagonals from the top corners to the mast
  column at the bottom of the stack, joined to the intermediate columns at mid-stack, as the
  paper's Fig. 2(c) draws them.
- **Transfer truss** (trusses): one triangle per half face over the lowest two floors, corner → 
  intermediate column two floors up → top of the leg. The paper's truss has more panels.
- **Core** (trusses): a gravity column, as the paper describes its role; it takes no wind.
- **Floors**: a rigid `diaphragm` constraint (plane XY) at every floor, master at the core node, as
  in the paper's analysis; perimeter beams as frames.
- **Sizes** (ours; the paper lists none): legs 3.5 m square boxes, 150 mm walls (2.01 m²); mast
  columns 1.00, 0.85, …, 0.25 m² from stack 1 to 6 (square boxes, 100 mm walls); chevrons 0.120,
  0.105, …, 0.045 m²; corner and intermediate columns 0.0442 m² with I = 8.66e-4 m⁴ both ways (a
  W14×233 area, its two moments of inertia averaged so the plan stays symmetric under a quarter
  turn); beams W24×84; steel E = 200 GPa.
- **Wind**: static forces at the core node of every floor from the base of the first stack to the
  roof (the paper's pressures act between the crown and the legs), proportional to the ASCE 7-16
  exposure C velocity-pressure profile `z^(2/9.5)` times the tributary height, and scaled to a base
  overturning moment; `profile` stores the forces for 1 GN m. A wind direction θ (0 from the south,
  45 from the south-west) pushes along (sin θ, cos θ).
- **Peak instants**: the paper circles, in Fig. 3, the instant of peak resultant base moment for
  each direction. Read from the plot (27.2 px per GN m in the 1050 px figure, uncertainty 0.08 GN m
  per component): face wind 2.75 along and 6.01 across, corner wind 3.56 along and 2.54 across. The
  model applies the Table 1 resultant (6.58 and 4.35 GN m) in the direction those components give:
  65.4° and 80.5° from north towards east.

## The reference (`reference.py` → `reference-results/hand-statics.json`)

Standard-library Python reading only `paper-data.json` and the profile stated above: the base shear
and moment of the load, the story shear and overturning moment at the bottom of every stack, the
1970s hand statics of the stacks (each face parallel to the wind carries half the story shear in
its two chevron diagonals, `V / (4 cos α)`; the mast columns carry the moment as a couple), the
moment components of the two peak instants and their ratio of largest components, the paper's
Table 2 ratio and the comparison's tolerance.

## Checks (`engine/tests/benchmarks/park_2019.rs` → `VALIDATION.json`)

The test solves the same moment at 0°, 5°, …, 45° and 90°, and both peak instants.

| Check | Tolerance | Why |
|---|---|---|
| Base reactions vs the load's base shear and overturning moment (reference.py), every run | 1e-9 relative | equilibrium; observed 5e-12 |
| Every member's axial force at θ vs cos θ × north run + sin θ × east run | 1e-9 of the largest | linearity; observed 1e-14 |
| Every leg at 45° vs cos 45° × the face-wind leg | 1e-9 relative | quarter-turn symmetry of the plan; observed 1e-13 |
| Ratio of largest leg forces at the two peak instants vs the ratio of moment components | 1e-8 absolute | statics of four mid-side legs; reference.py prints nine digits |

Observations (not checks): with the same moment the largest leg force at 45° is 0.7071 of the
face-wind value and the largest chevron force 1.3463; at the peak instants the chevron ratio is
0.584. Under the face wind the chevrons in the faces parallel to the wind carry 65–94 % of the hand
statics' `V / (4 cos α)` (the columns and the masts' bending take the rest; stack 1 also feeds the
transfer truss). The legs carry 81 % of the base moment as an axial couple across 47.8 m.

## Comparison with the paper (`reference-results/published_comparison.json`)

| Row | Paper | Stabileo | Tolerance | Why |
|---|---|---|---|---|
| Peak leg force, corner wind over face wind | 73.7 / 104 = 0.7087 | 0.7171 | 0.0199 | reading the two instants from Fig. 3 (0.0165) plus the rounding of Table 2 (0.0034) |

Table 2 includes the factored gravity load, which the paper does not separate. Its face-wind
values scale with the moments of Table 1 within 1 % (91.8 / 5.35 = 17.2, 104 / 6.01 = 17.3 MN per
GN m), which suggests the wind dominates them; the row compares a ratio, never member forces. The
paper's DCIs (Table 3) combine axial force, bending and gravity and are not compared; the page
quotes them in the article.

## Replay (`results/stabileo_results.json`)

Two native runs of 1 GN m, the wind pushing north and pushing east: every member's axial force
(kN, 0.1 kN) and every node's displacement (m, 1e-6). Any direction and moment is their linear
combination, which the superposition check verifies; the page replays the face wind's peak moment
turning from 0° to 45°. The page's vitest solves in WASM and matches the native replay.

## Limits

- The model is ours: sizes, equal story heights and the simplified transfer truss. Bracing forces
  depend on member stiffness; the leg ratio does not.
- Static and linear: the paper's loads come from a dynamic analysis of measured pressures; the
  page applies two peak instants as fixed loads. No gravity (the same for both directions), no
  second-order effects, no DCIs.
- Wind data for an isolated building in open terrain without the crown, as in the paper.
- No connections, no tuned mass damper, nothing of the strengthening.

## Run it

```
python3 -I research/case-studies/park-2019/model.py
python3 -I research/case-studies/park-2019/reference.py
PARK_2019_VALIDATION_OUT=$PWD/research/case-studies/park-2019/VALIDATION.json \
  cargo test --release --manifest-path engine/Cargo.toml --test solver park_2019 -- --nocapture
```
