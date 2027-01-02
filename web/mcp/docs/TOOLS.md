# Stabileo MCP Local 0.4.0-beta.8: tool catalogue

Generated from the server (`node server.js --catalog`); a test fails when this file and the server disagree.

34 tools. "Changes the session" means it makes or changes a model of the session; "Writes a file" means it writes in the server's folder.

| Tool | Title | Effect |
|---|---|---|
| [`generate_structure`](#generate_structure) | Generate a structure | Changes the session |
| [`create_model`](#create_model) | Write a model member by member | Changes the session |
| [`edit_model`](#edit_model) | Change part of a model | Changes the session |
| [`set_project_rules`](#set_project_rules) | Rigid floors, self-weight, mass and spectra | Computes |
| [`set_combinations`](#set_combinations) | Set load combinations | Changes the session |
| [`get_model`](#get_model) | Read a model | Reads only |
| [`list_models`](#list_models) | List the session's models | Reads only |
| [`select_model`](#select_model) | Make a model current | Changes the session |
| [`copy_model`](#copy_model) | Copy a model | Changes the session |
| [`delete_model`](#delete_model) | Delete a model | Changes the session |
| [`undo`](#undo) | Undo the last change | Changes the session |
| [`compare_models`](#compare_models) | Compare two models | Reads only |
| [`find_sections`](#find_sections) | Search the section catalogue | Reads only |
| [`edit_plates`](#edit_plates) | Slabs and walls | Changes the session |
| [`plate_results`](#plate_results) | Results of slabs and walls | Reads only |
| [`solve`](#solve) | Solve (linear static) | Reads only |
| [`member_results`](#member_results) | Internal forces of members | Reads only |
| [`node_results`](#node_results) | Displacements and reactions | Reads only |
| [`modal`](#modal) | Natural frequencies (modal) | Reads only |
| [`buckling`](#buckling) | Linear buckling | Reads only |
| [`pdelta`](#pdelta) | Second order (P-Delta) | Reads only |
| [`check_model`](#check_model) | Check the model | Reads only |
| [`parametric_sweep`](#parametric_sweep) | Parametric study | Computes |
| [`open_in_stabileo`](#open_in_stabileo) | Open the model in Stabileo | Reads only |
| [`export_model`](#export_model) | Export a model | Writes a file |
| [`import_model`](#import_model) | Import a model | Changes the session |
| [`compare_results`](#compare_results) | Compare with another program's results | Reads only |
| [`list_files`](#list_files) | Files in the server's folder | Reads only |
| [`verify_result`](#verify_result) | Check reported numbers | Reads only |
| [`export_bundle`](#export_bundle) | Reproducibility bundle | Writes a file |
| [`replay_bundle`](#replay_bundle) | Replay a bundle | Changes the session |
| [`report`](#report) | Calculation report (PDF) | Writes a file |
| [`figure`](#figure) | Draw a figure (file) | Writes a file |
| [`explain_stiffness_method`](#explain_stiffness_method) | The stiffness method, step by step | Reads only |

## generate_structure

**Generate a structure.** A structure from Stabileo's generators, the same ones as PRO's Generators panel: "truss" (roof and lattice trusses), "shed" (a steel shed: trussed or solid frames, columns, purlins, bracing), and "spaceFrame", "planeFrame", "floorGrid", "continuousBeam", "spaceTruss", "latticeGirder", "howeRoof", "sawtooth", "cylindricalVault", "circularBeam", "dome". Each parameter left out takes the panel's default. Members get a catalogue profile per role (chord, post, diagonal, rafter, column, beam, purlin, bracing), default or given in profiles, and the placeholder steel A36 (E 200 GPa). No loads are placed: add them with edit_model (member loads by section, one section per role; permanent loads in the dead-load case D, which is kept for the self-weight), then set_combinations. Makes a new model in the session and makes it the current one. Answers the roles with their section ids and the generator's assumptions.

| Argument | Type | Required | Description |
|---|---|---|---|
| `kind` | string (`truss`, `shed`, `spaceFrame`, `planeFrame`, `floorGrid`, `continuousBeam`, `spaceTruss`, `latticeGirder`, `howeRoof`, `sawtooth`, `cylindricalVault`, `circularBeam`, `dome`) | yes |  |
| `params` | object |  | The generator's parameters, lengths in m. truss: kind (trapezoidal, parallelChord, pratt, arch, rolledPortal), spanM, depthM, riseM, endDepthM, plateauM, panelsPerHalf, webPattern (pratt, howe, warren, warrenPosts, x, k), chordContinuity and webContinuity (frame or truss). shed: spanM, bayM, frames, clearHeightM, columnKind (solid or lattice), roof, purlins, purlinsSeated (on top), wallBracing, roofBracing, trussBracing, bracingBays (end or all), fixedBase, longitudinalBeams, truss {…truss parameters}. spaceFrame: baysX (list of lengths, "6; 6; 6" or "3x5"), baysY (list of lengths, "6; 6; 6" or "3x5"), storeys (list of lengths, "6; 6; 6" or "3x5"), fixedBase. planeFrame: baysX (list of lengths, "6; 6; 6" or "3x5"), storeys (list of lengths, "6; 6; 6" or "3x5"), fixedBase. floorGrid: baysX (list of lengths, "6; 6; 6" or "3x5"), baysY (list of lengths, "6; 6; 6" or "3x5"), supportsAt (perimeter, corners). continuousBeam: spans (list of lengths, "6; 6; 6" or "3x5"). spaceTruss: baysX (list of lengths, "6; 6; 6" or "3x5"), baysY (list of lengths, "6; 6; 6" or "3x5"), depth. latticeGirder: span, panels, depth, bracing (x, k). howeRoof: span, rise, panelsPerHalf. sawtooth: teeth, toothSpan, height, panelsPerTooth. cylindricalVault: radius, angle, arcDivisions, baysY (list of lengths, "6; 6; 6" or "3x5"), bracing (none, single, x). circularBeam: radius, angle, segments. dome: baseRadius, rise, meridians, rings, diagonals. |
| `profiles` | object |  | Catalogue profile per role, e.g. {"chord": "IPE 200"}. Defaults: chord IPE 100, post L 50x50x5, diagonal L 50x50x5, rafter IPE 200, column HEB 160, beam IPE 200, purlin UPN 100, bracing L 50x50x5, craneBeam IPE 450, bracket HEB 200 |
| `supports` | string (`generated`, `pinned`, `fixed`, `none`) |  | Default generated: where and how the generator supports it |
| `name` | string |  |  |

## create_model

**Write a model member by member.** A 3D model written out whole: nodes (m, z up), members, materials (E in MPa, unit weight rho in kN/m³), sections (a catalogue name takes the catalogue's properties: find_sections; any other needs a, iy, iz in m², m⁴ and j for frame members), supports (fixed3d, pinned3d, rollers, or custom3d with dofRestraints and springs), loads by case and combinations. Sections may also be given by their dimensions (rectangle, circle, pipe, tube). Every reference is checked before anything is placed. Restrain every rigid-body motion. Makes a new model in the session and makes it the current one; for the structures generate_structure has, use it instead. Quantities may be written with units ("6 m", "12 kN/m").

| Argument | Type | Required | Description |
|---|---|---|---|
| `name` | string |  |  |
| `nodes` | array | yes |  |
| `materials` | array | yes |  |
| `sections` | array |  |  |
| `elements` | array |  |  |
| `supports` | array | yes |  |
| `load_cases` | array |  | Default: 1 dead (D), 2 live (L), 3 wind (W), 4 earthquake (E); the ones that end up with no load are dropped |
| `loads` | array |  | {"type": "nodal3d", "data": {nodeId, fx, fy, fz, mx, my, mz, caseId}} in kN and kN·m, or {"type": "distributed3d", "data": {elementId, qZI, qZJ, qYI, qYJ, qXI, qXJ, a and b (a partial load, m from node I), frame: "global", "local" or "projected" (per metre of plan), caseId}} in kN/m, or {"type": "pointOnElement3d", "data": {elementId, a (m from node I), pz, py, px, frame, caseId}} in kN, a point load on a member without a node there. Gravity is negative z |
| `plates` | array |  | Slabs and walls, as edit_plates takes them in add |
| `plate_loads` | array |  | Their loads, as in its add_loads |
| `combinations` | array |  | As set_combinations takes them: cases by id, name or type |

## edit_model

**Change part of a model.** Change part of a model, keeping everything else as it is: load cases, nodes, members, materials and sections; end releases, orientation, stiffness factors, tension-only behaviour; supports, springs and supports that can lift; loads per m² on a floor, roof or wall, loads along members, at points and at nodes, temperature and settlements. One call is one revision; undo goes back. Read ids with get_model first. Wherever members are chosen, members lists their ids and section takes every member of one section (id or name). case is a load case by id, name or type, needed when the model has several. Units: m, kN, kN/m, kN·m; z up, gravity negative z. Answers what changed, with the ids of what was added.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `add_load_cases` | array |  |  |
| `add_nodes` | array |  |  |
| `move_nodes` | array |  |  |
| `add_members` | array |  |  |
| `set_sections` | array |  |  |
| `set_releases` | array |  | Bending released (pinned) or held (fixed) at a member's ends |
| `set_behaviour` | array |  |  |
| `remove_members` | array |  |  |
| `set_supports` | array |  |  |
| `add_area_loads` | array |  | A load per m² on a flat floor, roof slope or wall, carried to its members: give the parallel members alone (purlins, joists, girts: half the distance to each neighbour) or every member around and across the surface (panels, two way or one way). The answer gives the area and total force to check against |
| `add_thermal_loads` | array |  |  |
| `add_materials` | array |  |  |
| `add_sections` | array |  | Sections that are not in the catalogue, for set_sections or add_members in the same call by name |
| `set_materials` | array |  |  |
| `set_orientation` | array |  |  |
| `set_stiffness` | array |  | Factors on the section's properties for the analysis only (cracked concrete: iy 0.35 in beams, 0.7 in columns, as the code asks) |
| `divide_members` | array |  | Cut members to have nodes on them; their loads are shared among the pieces |
| `clear_loads` | array |  | Load cases whose loads are all removed, before the new ones are added |
| `remove_load_cases` | array |  |  |
| `remove_supports` | array |  | Node ids |
| `add_nodal_loads` | array |  |  |
| `add_member_loads` | array |  |  |
| `add_member_point_loads` | array |  | A point load on a member, without a node there: the member stays one piece |
| `add_settlements` | array |  |  |
| `remove_loads` | array |  | Load ids (get_model with part "loads") |

## set_project_rules

**Rigid floors, self-weight, mass and spectra.** What the structure is taken to be beyond its members and loads: floors rigid in plan, which cases carry the self-weight, what counts as mass, and response-spectrum cases on a design spectrum you give. Each is an engineering decision: state what you set and why. undo takes the call back.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `self_weight` | array |  | Which cases carry the members' weight. Replaces the rules the model had; [] is none. Default: the first dead-load case, at 1 |
| `add_diaphragms` | array |  | A floor rigid in plan: its nodes move together in x, y and the rotation about z. For a concrete slab, not a metal deck or a braced roof; the beams of the level then carry no axial force |
| `remove_diaphragms` | array |  | Levels (m) whose rigid diaphragms are removed |
| `mass_source` | object |  | Mass besides the members' own, for modal and response-spectrum cases. Replaces what the model stated; {} is none |
| `spectral_cases` | array |  | Load cases that are a response-spectrum analysis. This server generates no spectrum from a code: give the design spectrum and say where it comes from |

## set_combinations

**Set load combinations.** Replace the model's load combinations with the ones given, each a name and a factor per load case. Cases are named by id, name or type (D, L…). Stabileo makes no combinations by itself in this version: give the factors your code asks for, e.g. {"name": "1.2D + 1.6L", "factors": {"D": 1.2, "L": 1.6}}.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `combinations` | array | yes |  |

## get_model

**Read a model.** A model of the session: counts, extent, materials, sections, load cases, combinations and weight. To read the model itself, ask for one part (nodes, members, supports, loads, materials, sections, plates) a page of 200 at a time with offset; ids, coordinates, connectivity and sections as edit_model takes them. Sections give both the catalogue's table values and the properties the engine solves with (from the drawn shape; they differ from the table in the fourth figure).

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `part` | string (`nodes`, `members`, `supports`, `loads`, `materials`, `sections`, `plates`) |  |  |
| `offset` | integer |  | First entry of the page. Default 0 |
| `limit` | integer |  | Entries, at most 200 |

## list_models

**List the session's models.** The models of this session, with their ids, and which is current, and the memory the server holds, each part measured apart (the snapshots the session budget limits, the JavaScript heap, the engine's memory with Node's external buffers, the resident size). Tools act on the current model unless given another's id.

No arguments.

## select_model

**Make a model current.** Make a model of the session the current one: the one tools act on when given no model id. Naming a model in any other call leaves the current one as it is.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string | yes | Model id (m1, m2…). Default: the current model |

## copy_model

**Copy a model.** A copy of a model, made current, to try a change while keeping the original for compare_models.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `name` | string |  |  |

## delete_model

**Delete a model.** Remove a model from the session, with its history. Files written from it stay.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string | yes |  |

## undo

**Undo the last change.** Undo the last change to a model (edit_model, set_combinations).

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |

## compare_models

**Compare two models.** Two models side by side: members, sections, weight, and for each case and combination of the same name the largest displacement (at a node or between nodes along a member), the vertical reaction and whether each result is certified. Both are solved if they were not.

| Argument | Type | Required | Description |
|---|---|---|---|
| `a` | string | yes | Model id |
| `b` | string | yes | Model id |

## find_sections

**Search the section catalogue.** Search the steel section catalogue (IPE, HEA, HEB, UPN, angles, tubes, round bars…) by name or family. Answers area (cm²), inertias (cm⁴), depth and width (mm) and weight (kg/m).

| Argument | Type | Required | Description |
|---|---|---|---|
| `query` | string | yes | A name or part of one: "IPE 3", "HEB", "L 50" |
| `limit` | integer |  | At most 50. Default 20 |

## edit_plates

**Slabs and walls.** Add, change, load and remove flat plates (slabs, walls, rafts), with openings, supported sides and elastic soil. The server meshes them when the call ends, in 4-node shell elements (bending, shear and membrane), and joins them to every member and plate they touch: a beam along a slab is cut at the mesh's nodes, and the answer says which members took its place. Beam and slab share one line, without eccentricity. A change meshes again, loads included. Read them with plate_results. A mesh that came with an imported model is made plates too.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `add` | array |  |  |
| `set` | array |  |  |
| `add_loads` | array |  |  |
| `remove_loads` | array |  |  |
| `remove` | array |  | Plates to remove, by id or name |

## plate_results

**Results of slabs and walls.** For each plate, in a named load case or combination, or with envelope over every combination: the largest and smallest bending moments, membrane forces, transverse shears and deflection, each with where it is and the bound the engine certified for it, and the largest Von Mises stress with its face. With line, one quantity along a straight line on a plate. The certificate covers the solution of the meshed model; mesh_error estimates the error of the mesh itself. A moment over a column or at a re-entrant corner grows as the mesh is refined: design it on the average over a strip, not on the peak.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `plates` | array |  | Ids or names. Default: every plate, at most 40 |
| `case` | string |  | Load case by id, name or type |
| `combination` | string |  | Combination by id or name (instead of case) |
| `envelope` | boolean |  | Each value with its combination |
| `line` | object |  | On the one plate named in plates |
| `mesh_error` | boolean |  | Default false |

## solve

**Solve (linear static).** Linear static analysis of every load case and combination of a model, as the app's Solve does. Answers, for each, the largest displacement at a node and, when larger, between nodes along a member (a beam needs no node at mid-span for its deflection), the reactions' sum, the governing internal forces with their member, whether tension-only members converged, and verification: "certified" when the engine proved a bound on that result's error, otherwise not_certified, pending or not_computed with the reason. Also the errors and warnings the app's Diagnostics lists. The answer names the case that carries the self-weight; P-Delta and buckling use the same.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `self_weight` | boolean |  | Add self-weight from the materials' unit weight, in the first dead-load (D) case (else the first case), as the app's Solve does. Default: as last solved (true for a new model) |
| `detail` | string (`compact`, `full`) |  | One line per result, or every number with the bound proved on its error. Default: full up to 6 results, compact beyond |

## member_results

**Internal forces of members.** Internal forces of given members in one load case or combination, named by the caller (asked for when the model has several), or with envelope true over every combination, each extreme with the combination that gives it: the extremes along each member (N, Vy, Vz, T, My, Mz in kN and kN·m; tension positive; moments in the member's local axes, which the app's figures write with the opposite sign), the end values, the forces at positions asked for (at_m), and the deflection along it (its largest movement and its largest deflection from the chord between its ends, in mm, with where, and the length over that deflection, L/δ). At most 100 members a call. Solves the model first if needed.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `members` | array | yes | Member ids |
| `case` | string |  | Load case by id, name or type |
| `combination` | string |  | Combination by id or name (instead of case) |
| `envelope` | boolean |  | Instead of one case or combination: over every combination, the largest and smallest of each value and the combination that gives it (the envelope a design reads) |
| `at_m` | array |  | Positions along each member, m from node I, where to give the forces too (a hand check at a section) |

## node_results

**Displacements and reactions.** Displacements (mm, mrad) of given nodes, and the reactions (kN, kN·m) of the supported ones, in one load case or combination named by the caller, or with envelope true their largest and smallest over every combination, each with the combination that gives it. At most 100 nodes a call; with supported true, every support's reaction instead. Solves the model first if needed.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `nodes` | array |  |  |
| `supported` | boolean |  | Every supported node (at most 500) |
| `case` | string |  | Load case by id, name or type |
| `combination` | string |  | Combination by id or name (instead of case) |
| `envelope` | boolean |  | Instead of one case or combination: over every combination, the largest and smallest of each value and the combination that gives it (the envelope a design reads) |

## modal

**Natural frequencies (modal).** Natural frequencies and modes, as the app's modal analysis computes them: the mass of the members (their density) and of the loads of the cases given (default: the dead-load cases at factor 1), each member cut into the project's eigen divisions. Computes at least 12 modes (or the number asked for), or with until_mass adds modes until 90 % of the mass moves in X and in Y (at most 60), as the app's automatic option does. The local modes (a member or joint on its own) are counted and left out. Answers the global modes with frequency, period, dominant direction and mass participation, the mass captured, the first global mode in each direction, and the engine's certificate.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `modes` | integer |  | How many global modes to report, 1 to 30. Default 6 |
| `until_mass` | boolean |  | Add modes until 90 % of the mass moves in X and Y. Slower on large models. Default false |
| `mass_from_cases` | object |  | Load cases whose loads count as mass, with a factor, by id, name or type: {"D": 1, "L": 0.25}. Default: the mass source the project states, else the dead-load cases at 1. Members always weigh by their density; loads on nodes do not count (use node_masses) |
| `node_masses` | array |  | Masses at nodes (equipment, a tank, a floor lumped at its joints), beside those of the cases |

## buckling

**Linear buckling.** Linear buckling of the whole structure under the loads of one load case or combination, which must be named: the load factors at which it buckles (above 1, it buckles under more than those loads), with the engine's certificate of the first one. Buckling and second order depend on the loads that act together. Name the load case or the combination (the factored loads of the limit state you check); combinations are made with set_combinations. Every member is cut into the project's eigen divisions (4 by default), so a lone column needs no dividing for its own buckling.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `case` | string |  | Load case by id, name or type |
| `combination` | string |  | Combination by id or name (instead of case) |
| `self_weight` | boolean |  | Add self-weight, in the first dead-load (D) case (else the first case), as the app's Solve does. Default: as the model was last solved (true for a new model) |
| `modes` | integer |  | How many modes, 1 to 10. Default 4 |

## pdelta

**Second order (P-Delta).** Second-order (P-Delta) analysis under the loads of one load case or combination, which must be named: whether it converges, the sway amplification B2 against the linear solve, the largest displacement and the largest bending moment first and second order (and their ratio), the figures of both, and the engine's certificate (a proven bound on the fixed point). Buckling and second order depend on the loads that act together. Name the load case or the combination (the factored loads of the limit state you check); combinations are made with set_combinations.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `case` | string |  | Load case by id, name or type |
| `combination` | string |  | Combination by id or name (instead of case) |
| `self_weight` | boolean |  | Add self-weight, in the first dead-load (D) case (else the first case), as the app's Solve does. Default: as the model was last solved (true for a new model) |

## check_model

**Check the model.** What the app's Diagnostics finds in a model: its own checks (supports, connections, sections, loads) and, once solved, the engine's review (equilibrium per case, load path, mechanisms, units, suspicious magnitudes), each with severity, code, message and the members or nodes involved. Also the weight. Solves first; when the solve is refused, says why, and for a mechanism lists every movement nothing holds and supports that would hold them. No design code checks in this version.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `limit` | integer |  | Findings to list, at most 100. Default 40 |

## parametric_sweep

**Parametric study.** Build generate_structure's structure for each value of one or two parameters, load and combine each the same way, and answer a table: members, weight, and per combination the largest displacement and vertical deflection, the largest axial force and moment and whether the result is certified; optionally the first frequencies, and the first buckling factor of one named combination. For "how does the deflection change with the span" or "which depth is lightest". At most 40 runs; cancellable between runs.

| Argument | Type | Required | Description |
|---|---|---|---|
| `kind` | string (`truss`, `shed`, `spaceFrame`, `planeFrame`, `floorGrid`, `continuousBeam`, `spaceTruss`, `latticeGirder`, `howeRoof`, `sawtooth`, `cylindricalVault`, `circularBeam`, `dome`) | yes |  |
| `params` | object |  | The generator's parameters, as for generate_structure |
| `profiles` | object |  |  |
| `vary` | object | yes |  |
| `vary_also` | object |  | A second parameter: every pair is run |
| `loads` | object |  | edit_model arguments applied to every run (member loads by section work across runs; member and node ids change with the geometry) |
| `combinations` | array |  | Combinations for every run, as set_combinations takes them |
| `analyses` | array |  | Default ["static"] |
| `buckling_combination` | string |  | The combination buckling is run under (required with buckling) |
| `keep_models` | boolean |  | Keep every run as a model of the session. Default false |

## open_in_stabileo

**Open the model in Stabileo.** A link that opens a model in the Stabileo web app, for the engineer to review, solve, edit and save. The whole model (geometry, sections, supports, loads, combinations) is written into the link itself, after the #, which browsers do not send to the server; anyone the link is given to can read the model. Make it only when the engineer wants to open or share the model.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |

## export_model

**Export a model.** A model as a file in the server's folder: "ded" (a Stabileo project, opened from the app), "stabileo_code" (plain-text model code, .txt), a file for another program: "sap2000" (.s2k), "etabs" (.e2k), "staad" (.std), "saf" (.xlsx, read by RFEM, SCIA Engineer, FEM-Design and others) or "ifc" (.ifc, Structural Analysis View), or "opensees" (.py: a script that solves the model again with OpenSees and prints the difference with Stabileo's results). The answer lists what the format could not carry: tell the engineer. An existing file is not replaced unless overwrite is true.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `format` | string (`ded`, `stabileo_code`, `sap2000`, `etabs`, `staad`, `saf`, `ifc`, `opensees`) | yes |  |
| `file` | string |  | File name in the server's folder |
| `overwrite` | boolean |  |  |

## import_model

**Import a model.** A model from a file, as a new model of the session: a Stabileo project (.ded) or model code (.txt), or a model of another program: SAP2000 (.s2k), ETABS (.e2k), STAAD.Pro (.std), SAF (.xlsx: RFEM, SCIA Engineer, FEM-Design and others), IFC 4 Structural Analysis View (.ifc), or Revit and Tekla through Stabileo's add-ins (.json). Files are read from the server's folder only (list_files shows it); text formats can also be given as text. For another program's file the answer lists what was skipped or approximated: tell the engineer before giving results. Its shells become plates (edit_plates).

| Argument | Type | Required | Description |
|---|---|---|---|
| `file` | string |  | File name in the server's folder, with its extension |
| `text` | string |  | The content of a text format (.ded, model code, .s2k, .e2k, .std, .ifc), instead of a file |
| `name` | string |  |  |
| `accept_simplifications` | boolean |  | Accept analysing a project whose assumptions this server changes (response-spectrum cases on a seismic code's spectrum, left out). Default false: such a project is imported, but not analysed. The answer lists the differences first. |

## compare_results

**Compare with another program's results.** A second opinion: a model imported from SAP2000 or ETABS solved by Stabileo and set beside the results that program exported, name by name: base reactions, joint reactions and displacements, frame forces along each member, periods and story drifts. Each family gets a verdict (agree within 2 %, close within 5 %, differ) and its largest differences. Import the model with import_model first; the results are the tables the program exports to Excel (.xlsx) or text (.s2k, .txt). It solves the whole model as the file states it, shells and diaphragms included.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `results` | string | yes | File with the exported result tables, in the server's folder |
| `limit` | integer |  | Differences listed of each family (default 5) |

## list_files

**Files in the server's folder.** The folder this server reads and writes (set by STABILEO_MCP_DIR; by default "Stabileo MCP" in Documents), and the files in it. Every file tool works inside this folder only.

No arguments.

## verify_result

**Check reported numbers.** Check numbers reported by anyone (another program, another AI, a hand calculation) against a model. Each claim names its load case or combination (asked for when the model has several). The tolerance belongs to the number checked: tolerance_pct of Stabileo's value (default 2 %), tolerance_abs in the quantity's unit (default 0), and the engine's proven bound on that number when it has one; nothing else in the model widens it. Each check answers a verdict: agrees (always |claimed − Stabileo| ≤ allowed.total), inconclusive (the tolerance is so wide that it would accept zero and the opposite sign too: not an agreement), opposite_sign (magnitudes match, signs do not: a convention to check, not an agreement), disagrees, or not_comparable (the result is no equilibrium, or both numbers are below its resolution; tolerance_abs_needed says what would decide). It also gives Stabileo's value at full precision, the difference, the sign convention and the evidence for that very number. Quantities: reaction (node, component fx…mz), reactions_sum (component), displacement (node, component ux…rz or total; mm and mrad), member_force (member, component N, Vy, Vz, T, My, Mz, at absmax, max, min, start or end), member_deflection (member, component from_chord or total; mm, its largest along the member), frequency (Hz: mode n, or first global mode in a direction), buckling_factor (case or combination, mode).

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `claims` | array | yes |  |

## export_bundle

**Reproducibility bundle.** A reproducibility bundle of a model, written as a .json file in the server's folder: the model exactly (with its SHA-256), the analysis settings, load cases and combinations, units, the engine build and server version that solved it, a summary of the static results with each one's verification, the SHA-256 of every static result, and a digest of the whole bundle. replay_bundle runs it again and says whether every bit matches. An existing file is not replaced unless overwrite is true.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `file` | string | yes | File name ending in .json, in the server's folder |
| `overwrite` | boolean |  |  |

## replay_bundle

**Replay a bundle.** Run a reproducibility bundle again (from export_bundle, here or on another machine), from a .json file in the server's folder. The bundle's digest and the model's SHA-256 are checked before anything is restored, and a bundle changed after it was made is refused. Then the model is rebuilt exactly as a new model of the session, solved with the same settings, and the answer says whether the results are bit for bit the same, whether the engine build is the same, and if they differ, how far apart each case and combination is.

| Argument | Type | Required | Description |
|---|---|---|---|
| `file` | string | yes | File name ending in .json, in the server's folder |

## report

**Calculation report (PDF).** A calculation memo of a model as a PDF in the server's folder: the model and its sections, load cases and combinations, static results per case and combination with whether each is certified, the app's figures (the model, each load case's loads, and for the case or combination that moves it most the reactions, bending moments, shear and axial forces with their values and the deformed shape), optional modal results with their mode shapes and buckling under a named combination, the model check, the provenance that lets it be reproduced, and the scope (no design checks). An existing file is not replaced unless overwrite is true.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `file` | string | yes | File name ending in .pdf, in the server's folder |
| `overwrite` | boolean |  |  |
| `buckling_combination` | string |  | With include buckling: the combination (or case) whose loads it is run under |
| `include_link` | boolean |  | Print the link that opens the model in Stabileo (it carries the whole model). Default false |
| `language` | string (`es`, `en`, `pt`) |  | Default: the server's language |
| `title` | string |  | Project title for the cover |
| `author` | string |  | Engineer or firm, for the cover |
| `include` | array |  | Default ["review"] |

## figure

**Draw a figure (file).** For clients that show no viewer in the chat (a terminal, an editor): writes in the server's folder one of the app's figures as an SVG drawing, or with format "html" a page holding the whole viewer (every figure of every case and combination, and the model in 3D) that opens in a browser with no connection. Figures: "model" (the structure with the loads of the case given, or of every case), and for one case or combination "reactions", "moment", "shear", "axial" (each member's diagram with its largest value) and "deformed". Answers the file's name; say where it is so the engineer can open it.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `content` | string (`model`, `reactions`, `moment`, `shear`, `axial`, `plates`, `deformed`) |  | Which figure (format svg). Default model |
| `plate_map` | string (`m_max`, `m_min`, `q_max`, `von_mises`) |  | What content "plates" paints: largest or smallest principal moment, largest shear, or Von Mises stress |
| `case` | string |  | Load case by id, name or type |
| `combination` | string |  | Combination by id or name (instead of case) |
| `view` | string (`auto`, `front`, `side`, `top`, `iso`) |  | Where it is looked at from. Default auto: the model's plane for a plane model, else in perspective |
| `format` | string (`svg`, `html`) |  | Default svg |
| `file` | string |  | File name in the server's folder. Default from the model, the figure and the case |
| `overwrite` | boolean |  | Replace a file of the same name. Default false |

## explain_stiffness_method

**The stiffness method, step by step.** The direct stiffness method on a small model, step by step, with every matrix: numbering of the degrees of freedom, each member's local stiffness, rotation and global stiffness, assembly of K, the load vector with where each term comes from, partition by supports, solution, reactions and member end forces. A model in the XZ plane is explained as a plane frame (3 degrees of freedom per node), any other as a space frame. For teaching and for checking a hand calculation. At most 10 nodes.

| Argument | Type | Required | Description |
|---|---|---|---|
| `model` | string |  | Model id (m1, m2…). Default: the current model |
| `case` | string |  | Load case, by id, name or type; needed when more than one case carries loads |
| `self_weight` | boolean |  | Default false, to keep the numbers readable |
| `full` | boolean |  | Every matrix even when large |

