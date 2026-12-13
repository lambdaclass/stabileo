# Marshall et al. (1982): the Kansas City Hyatt Regency walkways — first version

Route: `/research/case-studies/marshall-1982`. Catalogue area: `case-studies` (case studies of real structures).
Research, not a design tool. The production linear 3D solver (`solve_3d`), no research solver and
no change to the engine.

Source: R. D. Marshall, E. O. Pfrang, E. V. Leyendecker, K. A. Woodward (1982), "Investigation of the
Kansas City Hyatt Regency walkways collapse", NBS Building Science Series 143,
doi:10.6028/nbs.bss.143 (a US government publication, read in full from the scanned report). Every
number used here is transcribed by hand, with its table, figure or section, in
`reference-results/report-data.json`. The page states only what the report concludes and does not
assess responsibility.

## The case

Two suspended walkways, one above the other, at the second (level 121) and fourth (level 151)
floors of the atrium. Each has four spans of W16x26 stringers between column lines 7 and 11
(30'-3", 29'-3", 29'-3", 31'-3", Figure 3.7), 7'-6 3/8" apart, bolted at lines 8, 9 and 10 to box
beams of two MC8x8.5 channels (9'-4 3/8" long, Figure 3.10). The fourth floor box beams hang from
the roof framing (Elev. 165'-7") on 1 1/4 in rods through holes 2 in from each end.

- **Original design** (contract drawings): one continuous rod per hanger through both box beams.
  A fourth floor box beam rests on its own nut; the connection carries one walkway.
- **As built** (shop drawings): the rod is interrupted at the fourth floor; a second rod, 4 in
  further in, hangs the second floor box beam from the fourth floor box beam. The nut under the
  fourth floor box beam carries both walkways.

## The model (`model.py` → `engine/tests/benchmarks/marshall_1982.json`)

One 3D frame, x north from line 7, y west, z up from the atrium floor (m, kN, MPa); 98 nodes and
134 elements in either detail. Stringers in four elements per span, cross beams (W8x10) as truss
struts, box beams as frames between their rod holes and stringer connections, rods as frames.
South ends (line 7) pinned, north ends (line 11) free to slide north-south, rod tops pinned. With
`pinned` joints the stringers are released in vertical bending at the box beams, the statically
determinate idealization the report uses for its code check (Section 9.3.1); `continuous` keeps
them continuous. Sections are the AISC nominal properties of the named shapes (the box beam from
Table 6.6's channel dimensions as thin plates, flange thickness 0.311 in); they do not affect the
forces of the pinned model.

Loads, lumped at the stringer quarter points as a uniform load per span:

| Case | Source |
|---|---|
| `deadMeasured` | Table 9.1, estimated weights of the undamaged spans, half to each stringer |
| `liveNight` | Table 9.4, upper-bound live load on the night, east and west as printed |
| `deadNominal`, `liveDesign` | Table 9.5, nominal dead load and 100 psf design live load, half to each stringer |
| `crowd100` | 100 people of 159 lb (Section 9.2.2) spread evenly over both decks |

The force at a box beam-hanger rod connection is the upper rod's tension as built, the upper minus
the lower rod's tension with a continuous rod, and the lower rod's tension at the second floor.

Connection capacities are not computed: they are the report's measured mean ultimate loads per
fourth floor connection (Section 6.14), 2.0 kips more for a single rod (Section 6.13), and the
single-rod mean of 20.5 kips for the second floor connections.

## The reference (`reference.py` → `reference-results/hand-statics.json`)

Hand statics in standard-library Python, reading only `report-data.json`: each span simply
supported, so a box beam receives half of each adjacent span per side; each box beam a simple beam
on its two supporting rods, the stringer reactions at the stringers and, as built, the lower rod
pulling down at its own hole.

## Results (`VALIDATION.json`, written by `engine/tests/benchmarks/marshall_1982.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Twelve connection forces, both details, five load cases: engine against hand statics, relative to the largest | 8.8e-5 | 1e-3 |
| Vertical equilibrium of every run | 4.6e-13 | 1e-9 |
| Design loads: as-built fourth floor connection = continuous-rod fourth floor + second floor connection | 6.7e-13 | 1e-3 |

The 8.8e-5 is the frame's own indeterminacy (rod bending and stringer torsion at the box beams),
which hand statics leave out.

## The report against Stabileo (`reference-results/published_comparison.json`)

| Row | Report | Stabileo | Tolerance and why |
|---|---|---|---|
| Design load, fourth floor connection as built (9.3.1) | 40.7 kips = 181.04 kN | 180.93 kN | 0.15 kip: printed to 0.1 kip, Table 9.5 to 100 lb |
| Design load, second floor connection (9.3.1) | 20.3 kips = 90.30 kN | 90.30 kN | same |
| Design load with continuous rods (10.5) | 20.3 kips = 90.30 kN | 90.63 kN | same; the report quotes the second floor value for both floors |
| Ultimate load the code implies, as built (10.3) | 68 kips = 302.48 kN | 302.16 kN | 0.6 kip: printed to 1 kip, plus 1.67 × 0.05 |
| Same, continuous rods (10.5) | 33.9 kips = 150.79 kN | 151.36 kN | 0.3 kip: 1.67 × 0.15 plus printing |
| Night of the collapse, total load (Table 9.6) | 676.09 kN | 676.03 kN | 0.25 kip: twenty entries printed to 10 lb |
| Night, hanger 8UE as built (Table 9.6) | 95.15 kN | 89.69 kN | 10.37 kN |
| Night, hanger 9UE as built (Table 9.6) | 90.25 kN | 88.27 kN | 3.85 kN |
| Night, hanger 8LE (Table 9.6) | 51.02 kN | 48.43 kN | 5.43 kN |

Table 9.6 comes from the report's 2D finite element model, with partial continuity of the
stringers through the box beam flanges, composite action and staged loading (Section 9.4). For its
rows the tolerance is the engine's own change at that hanger between pinned and continuous
stringer joints (`observations.jointSensitivity`): the one idealization the two models differ in
that moves load between hangers. The pinned model is 5 % low at lines 8 and 10, where continuity
draws load away from the end supports, and 2 % low at line 9.

As built, the most loaded fourth floor connection under the design loads carries 1.996 times what
it carries with continuous rods ("essentially doubled", Section 10.5). On the night, the pinned
model puts hanger 9UE (the report's initiation point, Section 10.4) closest to its measured
capacity: 13 people spread evenly over the walkways (1 psf) bring it to its mean of 18.2 kips. With
continuous rods the first connection (10UW) reaches its mean capacity at about 1,120 people spread
evenly (90 psf), against the code's 100 psf design load.

## Limits

Linear static analysis. The strength of the connection (flange bending, weld fracture, pull-through)
is not modelled; the measured capacities are used. Composite action, staged construction and the
connection flexibility the report put in its rod stiffnesses are left out. Dynamic loads are left
out (the report found them small, Section 9.6). The third floor walkway, which hung separately, is
not modelled. The editor export opens the walkways in Basic 3D with all supports pinned and the
two load cases of the selected load; it has no hinges at the north bearings.
