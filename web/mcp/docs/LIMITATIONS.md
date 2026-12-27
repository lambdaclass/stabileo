# Engineering limitations of Stabileo MCP Local 0.4.0-beta.4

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

Self-weight goes where the app's Solve puts it for a 3D model (Basic): in the case a project file chose for it, else the first dead-load (D) case, else the first case of any type. Only that case carries it: a second D case does not, and with no D case it goes in the first case, a live-load case for instance; the answer names the case and warns in both situations. The static solve, P-Delta, buckling, the step by step and the report place it the same way. A project made in Stabileo PRO that states its own self-weight rule is solved with this rule instead, and the answer says so. A project file that has self-weight off keeps it off. Self-weight uses the area from the section table, while stiffness uses the properties of the drawn section shape; for an IPE 300 the two areas differ by 0.03 % (an app behaviour, recorded here, not changed by the MCP).

## Projects made in Stabileo PRO

This server runs the app's Basic 3D solve. A project made in PRO can hold what that solve leaves out or reads differently, and `import_model` says so before anything is solved (`fidelity.ts`):

| In the project | Here |
|---|---|
| Plates or shells | Refused: members only |
| Supports restrained in a member's local axes | Refused: the engine solves them as global restraints today (issue #2949) |
| Constraints (rigid diaphragms, equal or tied degrees of freedom) | Left out: analysed only with `accept_simplifications: true` |
| Connector elements | Left out: same |
| A self-weight rule of its own that differs from the Basic one | Replaced: same |
| Response-spectrum cases | Not computed: same |
| P-Delta per combination, superposition with one-way members, no shear deformation, a torsion factor on concrete beams, left-hand axes | Honoured, and said in every answer |

With a simplification accepted, every answer (`solve`, the results, `verify_result`, `report`, `export_bundle` and `replay_bundle`), the PDF and the viewer say that the results are of the simplified model, not of the project as PRO solves it; the bundle records the differences and the acceptance. Each model keeps the global axes it came with; importing or replaying a left-hand project changes no other model.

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

Design-code checks of members, connections and foundations; code-generated wind, snow and earthquake loads; response spectrum and time history; shells and solids; nonlinear materials; staged construction; moving loads; imports from STAAD, SAF or DXF and export to OpenSees. Several of these exist in the Stabileo app: open the model there (`open_in_stabileo` or a .ded file).
