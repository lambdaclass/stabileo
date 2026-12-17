# Engineering limitations of Stabileo MCP Local 0.3.0-beta.1

Stabileo MCP Local computes the response of the model it is given. Whether that model represents the structure, and whether the structure satisfies a design code, is the engineer's judgement. This page says what the beta computes, how, and what it leaves out.

## What a result is

Each static result (per load case and per combination) carries a `verification`:

| Status | Meaning |
|---|---|
| `certified` | After the solve, the engine computed and proved an a posteriori bound on the error of that result (`displacement_bound_m`). The exact solution of the discretised model lies within that bound. |
| `not_certified` | The engine tried and could not prove a bound; `reason` says why. The numbers are the engine's, without that proof. |
| `pending` | The certificate was still being computed when the answer was given. |
| `not_computed` | No certificate exists for that result. With more than one loaded case and no combinations, the app certifies nothing: add combinations. |

A certificate is about solving the model as written. It is not a check against a design code, and it does not make a modelling assumption right. `verify_result` compares numbers; agreement within a tolerance is a comparison, and each check carries the verification of the result it compared against.

Modal frequencies come with an enclosure when certified, the first buckling factor with lower and upper bounds, and P-Delta with a bound on the fixed point.

## Analyses

| Analysis | How | Limits |
|---|---|---|
| Linear static | The app's Solve in Basic 3D: every case and every combination | Small displacements, linear elastic materials. Summaries give the largest displacement at the nodes: divide a member to see its deflection between nodes |
| Tension-only and compression-only members | The app's nonlinear iteration | The answer says whether it converged and which members went slack |
| Support settlements | Imposed displacements in a load case | Not available with P-Delta in this version |
| Modal | The app's modal analysis: members cut into the project's eigen divisions (4 by default), mass from the members' unit weight and from the loads of the cases given | With constraints, mass participation is not reliable and the answer says so |
| Linear buckling | The PRO Advanced tab's path under one named case or combination, members cut into eigen divisions | Eigenvalue buckling on the undeformed geometry. No imperfections. A factor below 1 means the structure buckles under those loads |
| P-Delta | The PRO Advanced tab's path under one named case or combination | P-Δ on the member chords; P-δ within a member is captured only by dividing it. When the iteration does not converge or there is no second-order equilibrium, the answer gives no displacements and says why |

Buckling and P-Delta never run "all cases at factor 1": they need a load case or combination named, so the load state is physically defined.

## Self-weight

As in the app, self-weight is added to every dead-load (D) case. With two D cases, a combination that adds both counts the self-weight twice; the answer warns about it. With no D case the self-weight is not applied, and the answer says so. Self-weight uses the area from the section table, while stiffness uses the properties of the drawn section shape; for an IPE 300 the two areas differ by 0.03 % (an app behaviour, recorded here, not changed by the MCP).

## Section properties

A catalogue section is solved with the properties of its drawn shape, which differ from the table's rounded values in the fourth significant figure. `get_model` with part `sections` gives both. A section written by hand (a, iy, iz, j) is solved as given.

## Generators

`generate_structure` places the PRO generators' geometry, supports and default profiles (placeholder steel A36, E 200 GPa). The default profiles are placeholders, not a design: a 20 m shed with the default profiles buckles under ordinary roof loads. No loads are placed. Members of variable section are not offered in the beta.

## Size and time

Measured with the packaged server on a MacBook (Apple silicon, Node 24), sheds of 20 m span with roof loads and one combination:

| Model | Solve | Buckling (2 modes) | Modal (12 modes) | Memory of the server |
|---|---|---|---|---|
| Shed, 845 members | 1.0 s | 2.5 s | 1.3 s | 467 MB |
| Shed, 1457 members | 1.3 s | 6.6 s | 5.6 s | 440 MB |

The server uses about 270 MB at rest. Modal with `until_mass` adds modes until 90 % of the mass moves in X and Y, and on sheds with many local modes it can take a minute or more.

A straight chain of 1000 members with a load on every member took 137 s to solve: the engine factorises a dense matrix for the preconditioner in that case. Models are limited to 20,000 nodes and 20,000 members, 20 models per session. A running analysis cannot be interrupted until it ends; a parametric sweep stops between runs when cancelled.

## Not in this version

Design-code checks of members, connections and foundations; code-generated wind, snow and earthquake loads; response spectrum and time history; shells and solids; nonlinear materials; staged construction; moving loads; imports from STAAD, SAF or DXF and export to OpenSees. Several of these exist in the Stabileo app: open the model there (`open_in_stabileo` or a .ded file).
