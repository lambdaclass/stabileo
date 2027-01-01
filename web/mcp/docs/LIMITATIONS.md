# Engineering limitations of Stabileo MCP Local 0.4.0-beta.8

Stabileo MCP Local computes the response of the model it is given. Whether that model represents the structure, and whether the structure satisfies a design code, is the engineer's judgement. This page says what the beta computes, how, and what it leaves out.

## What a result is

Every result says whether it is an equilibrium of the model (`valid`), and every number carries the evidence of its own kind: the engine's proven bound on that number, or why there is none. A certificate is about solving the model as written: it is not a check against a design code and it does not make a modelling assumption right. The full reading, `verify_result`'s rules and what each bundle digest covers are in [TRUST.md](TRUST.md).

## Analyses

| Analysis | How | Limits |
|---|---|---|
| Linear static | The app's Solve in Basic 3D: every case and every combination | Small displacements, linear elastic materials. Summaries give the largest displacement at a node and, when larger, between nodes along a member, read on the member's deflected curve as the app draws it; `member_results` gives each member's deflection along it |
| Tension-only and compression-only members | The app's nonlinear iteration | The answer says whether it converged and which members went slack |
| Support settlements | Imposed displacements in a load case | Not available with P-Delta in this version |
| Modal | The app's modal analysis: members cut into the project's eigen divisions (4 by default), mass from the members' unit weight and from the loads of the cases given | With constraints, mass participation is not reliable and the answer says so |
| Linear buckling | The PRO Advanced tab's path under one named case or combination, members cut into eigen divisions | Eigenvalue buckling on the undeformed geometry. No imperfections. A factor below 1 means the structure buckles under those loads. Only the first factor can be certified. Torsional and flexural-torsional modes are included (the Wagner term, and the warping constant the app gives open sections), so an open section can buckle below its flexural Euler load; the answer says whether each mode bends, twists or both |
| P-Delta | The PRO Advanced tab's path under one named case or combination | P-Δ on the member chords; P-δ within a member is captured only by dividing it. When the iteration does not converge or there is no second-order equilibrium, the answer gives no displacements and says why |

Buckling and P-Delta never run "all cases at factor 1": they need a load case or combination named, so the load state is physically defined.

## Self-weight

Self-weight goes where the app's Solve puts it for a 3D model (Basic): in the case a project file chose for it, else the first dead-load (D) case, else the first case of any type. Only that case carries it: a second D case does not, and with no D case it goes in the first case, a live-load case for instance; the answer names the case and warns in both situations. The static solve, P-Delta, buckling, the step by step and the report place it the same way. A project made in Stabileo PRO that states its own self-weight rule is solved with that rule, and so is a model given one with `set_project_rules`; the answer says which. A project file that has self-weight off keeps it off. Self-weight uses the area from the section table, while stiffness uses the properties of the drawn section shape; for an IPE 300 the two areas differ by 0.03 % (an app behaviour, recorded here, not changed by the MCP).

## Projects made in Stabileo PRO

A model with rigid diaphragms or other constraints, connectors, self-weight stated by the project or response-spectrum cases is solved with the app's PRO solve; any other, with its Basic 3D solve. For a model that has none of those the two are the same. `import_model` says what is left before anything is solved (`fidelity.ts`):

| In the project | Here |
|---|---|
| Constraints (rigid diaphragms, equal or tied degrees of freedom), connector elements, a self-weight rule of its own | Solved as PRO does |
| Response-spectrum cases on a spectrum the project carries | Solved as PRO does, with no certificate. Each value is the modes' maxima combined: those of one case do not happen together |
| Response-spectrum cases on the spectrum of a seismic code, or in a model with constraints | Not computed: left out, with the combinations that take them, only with `accept_simplifications: true` |
| Plates and shells | Solved as PRO does, meshed as the project says |
| Supports restrained in a member's local axes | Refused: the engine solves them as global restraints today (issue #2949) |
| P-Delta per combination, superposition with one-way members, no shear deformation, a torsion factor on concrete beams, left-hand axes | Honoured, and said in every answer |

A project saved in Basic is solved with Basic's self-weight switch, as the app opens it; a rule left from a visit to PRO is not read. With constraints, P-Delta has no certificate and the mass each mode moves is not reliable: both answers say so. `explain_stiffness_method` takes no plates, constraints or connectors; the OpenSees script takes plates and rigid links, and no other constraint.

## Mass

Modal analysis takes the mass source the project states; without one, the members and the dead-load cases on them. A response-spectrum case takes only the members' own weight when the model states no mass source, as the app does, and `solve` says so. A load on a node is not mass: `modal` and `solve` give how many kN were left out, and `node_masses` states them.

With a simplification accepted, every answer (`solve`, the results, `verify_result`, `report`, `export_bundle` and `replay_bundle`), the PDF and the viewer say that the results are of the simplified model, not of the project as PRO solves it; the bundle records the differences and the acceptance. Each model keeps the global axes it came with; importing or replaying a left-hand project changes no other model.

## Slabs and walls

Plates are flat, of constant thickness and one linear elastic, isotropic material, solved with 4-node shell elements (MITC4; 3-node DKT where a triangle is needed) that carry bending, transverse shear and in-plane forces. A side held as pinned or vertical is a soft simple support: its nodes are held in position and free to turn. A thick slab on it deflects a little more than thin-plate tables say (2.7 % for 0.18 m over 6 × 4 m); held against twisting along its sides too, the same slab is within 0.2 % of the closed form with shear.

- **The mesh is an approximation.** A certificate bounds the error of solving the meshed model, not the error of the mesh. `mesh_error` estimates that one, for a load case, over the whole model. Solve again with a smaller `mesh_m` and compare the values you use. On a square slab simply supported on four sides, 16 elements per side give the deflection of the thin plate theory within 3 % and its moments within 2 %.
- **Peaks.** Moments are the elements' own at their centres, so the value at an edge or over a support is slightly inside it. Over a column and at a re-entrant corner the moment has no limit as the mesh is refined: read it with `line` and average over a strip.
- **Columns.** The slab of an axis-aligned rectangular panel is held over the whole section of each column that reaches it, as one rigid body with the column's node. The summary lists those nodes. Elsewhere the slab is held at the column's node only.
- **Beams.** Beam and slab share one line: the beam's depth below the slab gives no T-section stiffness. Self-weight counts both whole, their common volume twice.
- **Loads** are uniform over the plate: no hydrostatic or partial pressure. Give a partial load to a plate of its own.
- **Soil** is a bed of independent springs. With `uplift_free` the case is solved by iteration.
- **Imported meshes** are solved as they came, except the coarse ones (one element for a whole wall, for instance) and those next to them, which are meshed finer as the app does; the answer says how many. Each flat panel of elements becomes a plate, which `plate_results` reads and `edit_plates` changes, meshing it again. Warped elements are solved and weighed, and not read by plate.
- No reinforcement, punching or crack check.

## Loads per area

`add_area_loads` places loads whose pressures the engineer gives; it works out no wind, snow or live load from a code.

- Members that bound panels take the app's tributaries: 45° shares two way, or one way in the direction said. The surface must be flat to 1 cm.
- Parallel members given alone (purlins, joists, girts) take half the distance to each neighbour. The outermost ones take their inner half only: an overhang beyond them is not loaded.
- The answer gives the area loaded and the total placed. When that total is not pressure × area the load is refused.

## Section properties

A catalogue section is solved with the properties of its drawn shape, which differ from the table's rounded values in the fourth significant figure. `get_model` with part `sections` gives both. A section written by hand (a, iy, iz, j) is solved as given.

## Generators

`generate_structure` places the PRO generators' geometry, supports and default profiles (placeholder steel A36, E 200 GPa). The default profiles are placeholders, not a design: a 20 m shed with the default profiles buckles under ordinary roof loads. No loads are placed. Members of variable section are not offered in the beta.

## Size and time

Measured with the packaged server on a MacBook (Apple silicon, Node 24), sheds of 20 m span with roof loads and one combination:

| Model | Solve | Buckling (2 modes) | Modal (12 modes) | Memory of the server |
|---|---|---|---|---|
| Shed, 845 members | 0.8 s | 1.6 s | 0.9 s | 511 MB |
| Shed, 1457 members | 0.9 s | 3.9 s | 2.9 s | 720 MB (both sheds in the session) |

With a client that shows apps, an answer also carries the app's figures of each result, drawn within about 2.5 s and 2 MB: `solve` on a 617-member shed with two cases and two combinations answered in 3.6 s, on a 1107-member one in 4.1 s, with figures for the first results and the 3D curves of all; the figure tool draws any left out. Clients that do not show apps get a compact view (at most 120 kB of figures, 1.2 s). The server uses about 270 MB at rest. Modal with `until_mass` adds modes until 90 % of the mass moves in X and Y, and on sheds with many local modes it can take a minute or more.

A straight chain of 1000 members with a load on every member took 137 s to solve: the engine factorises a dense matrix for the preconditioner in that case. Models are limited to 20,000 nodes and 20,000 members, 20 models per session. A running analysis cannot be interrupted until it ends; a parametric sweep stops between runs when cancelled.

## Not in this version

Design-code checks of members, connections and foundations; code-generated wind, snow and earthquake loads; response spectra generated from a code and time history; solids; nonlinear materials; staged construction; moving loads; DXF drawings. Several of these exist in the Stabileo app: open the model there (`open_in_stabileo` or a .ded file).
