# Changelog

## 0.4.0-beta.8 (candidate for the private beta, not published)

Slabs and walls.

- `edit_plates` (and `plates` in `create_model`): flat plates of any outline, with openings, supported sides, elastic soil and loads per m². The server meshes them, cuts the beams they touch so that they share nodes, and says into which members.
- `plate_results`: the largest and smallest moments, membrane forces, shears and deflection of each plate in its own axes, with where they are and the bound the engine certified, in a case, a combination or their envelope; a quantity along a line; an estimate of the error of the mesh.
- Models with shells, imported ones too, are solved by every analysis, no longer refused.
- The viewer, `figure` and the PDF report draw the plates: the mesh in space, its deformed shape and a colour map of the largest principal moment.
- The OpenSees script takes plates, and the rigid links of a column inside a slab.
- Asking again for the results of a large model no longer reads every member again: 0.1 s instead of 6.7 s with 2,800 members and 34 results.
- The engine certifies shell forces in every load case and combination, not only in a single solve.

Corrected
- `verify_result`: a `tolerance_abs` as large as the value itself agreed with anything inside it, the opposite sign included (−54 kN·m against 54 with ±200). It is `inconclusive` now, unless it is small against the largest quantity of its kind, where both numbers read as zero.
- The private beta guides named an earlier version's file in the installation steps.
- An engine whose client is gone ends. Two answers nobody read were enough to leave it running for ever at full load on one processor.
- A client that closes the diagnostics (stderr) keeps its session; the supervisor used to end on its next message there.
- `import_model` said shells are not analysed, and the refusal of `self_weight` in a project with its own rule named a field that does not exist.
- "5 kPa" given to `add_area_loads` was refused as if it were a load per metre.
- A model given in plan, all at z = 0 and without 3D supports, was read as an elevation when edited, and its y turned into heights. Coordinates are now always read as written, z up. A plane project of the app is stood up when it is imported, as the app shows it.

Corrected in the app, for everyone
- STAAD.Pro files: the shear areas declared for a `PRIS` property or a user table (`AY`, `AZ`) were dropped without a word, so those members did not deform in shear; they are read now, and written back. `SET SHEAR` is honoured.
- STAAD.Pro files: a `PRISMATIC` user table was read with IX and IZ exchanged when its rows had ten values, and not read at all with the eight the program's manual gives.
- The stresses on the top and bottom faces of a shell were shown on the opposite face. Displacements, reactions, moments and the largest Von Mises stress were right.
- A slab at z = 0 not meshed yet could be stood up after a change of mode, and its solve refused.
- A vertical load per m² read from SAP2000, ETABS, STAAD.Pro or SAF is now the slab's own load, so the slab can be meshed again with another size. A STAAD.Pro building with one-element walls beside loaded slabs was refused for this.

## 0.4.0-beta.7 (superseded by 0.4.0-beta.8, not published)

Projects of Stabileo PRO solved as PRO solves them.

- Rigid diaphragms and other constraints, connectors, and self-weight stated by the project are solved, no longer left out.
- `set_project_rules`: rigid diaphragms, the cases that carry the self-weight, the mass source, and response-spectrum cases on a design spectrum you give (this server generates none from a code).
- Response-spectrum cases on a spectrum the project carries are solved and combined. Those on the spectrum of a seismic code are still left out, and only with your acceptance.
- `modal` uses the mass source of the project when it has one, and takes `node_masses`.

Corrected
- Loads on nodes are not mass, and nothing said so: a tank placed as a point load left the frequencies too high. `modal` and `solve` now give the weight left out.
- `explain_stiffness_method` assembled a model with constraints or connectors as if it had none; it now says it cannot.
- A response-spectrum case left out, or one with no loads, is named for what it is instead of "carries no load".

## 0.4.0-beta.6 (superseded by 0.4.0-beta.7, not published)

Models of other programs, with the readers and writers of the Stabileo app. [INTEROP.md](INTEROP.md).

- `import_model` reads SAP2000 (`.s2k`), ETABS (`.e2k`), STAAD.Pro (`.std`), SAF (`.xlsx`), IFC 4 and the files of Stabileo's Revit and Tekla add-ins, and lists what it skipped or approximated.
- `export_model` writes SAP2000, ETABS, STAAD.Pro, SAF and IFC.
- `export_model` with format `opensees`: a Python script that solves the model again with OpenSees and prints the difference with Stabileo's results.
- `compare_results`: a SAP2000 or ETABS model solved by Stabileo and set beside the results that program exported.
- Prompt `second_opinion`.
- A structure that is a mechanism is explained: `check_model`, and the refusal of a solve, list every movement nothing holds, the parts joined to no support, and a set of supports that holds them, tried before it is offered.
- The STAAD.Pro reader takes what 35 files from practice use: member groups, inclined member loads, reference loads, `PLANE`, `FLOOR` and `TRUSS` structures, star and double angles, European and Canadian tables, quoted names, and `TC`, `BC` and `TB` sections.

Corrected
- `create_model` dropped a load case given without loads when its name, number and type were those of one of the app's defaults ("Wind", 3, W). A later load in that case was refused.
- `explain_stiffness_method` answered in right-hand axes for a project that uses left-hand ones; it now says it cannot.

Corrected in the app, for everyone
- A 3D structure free to turn as a whole could be solved instead of refused when a member end there was released: the auxiliary springs held it, with displacements of kilometres. They now act only about the axes no member resists.
- The weak inertia of AISC double angles read from a STAAD.Pro file came up to 84 % too high.
- A member with end offsets was left out of the deformed shape, and its load could stop the diagram with "Member recovery: invalid distributed load interval".

## 0.4.0-beta.5 (superseded by 0.4.0-beta.6, not published)

- A remote server (`stabileo-mcp-remote`) for web assistants and offices, with a process per session, sessions that rest and are taken up again, and download links for files. [REMOTE.md](REMOTE.md).
- `import_model` takes the content of a `.ded` project as text, not only model code.
- The supervisor can keep a session's state folder where it is told to (`STABILEO_MCP_STATE_HOME`) and take it up again. The local server does not use it.

## 0.4.0-beta.4 (superseded by 0.4.0-beta.5, not published)

Loads, supports and member properties, given as an engineer states them. The engine and its WASM are the ones of 0.4.0-beta.3.

Loads
- `add_area_loads` takes kN/m² on a floor, a roof slope or a wall and shares it among the members: with the app's own panel tributaries (two way or one way) when they bound panels, by half the distance to each neighbour when only the purlins, joists or girts are given. Down, up or along an axis; square to the surface (wind); per m² of surface or of plan (snow). The load placed is compared with pressure × area, and a surface that is not flat, has gaps or bounds nothing is refused.
- `add_thermal_loads`: a uniform change and a gradient through the depth.
- Member loads along global x and y (`qx`, `qy`), and `frame: "projected"` for loads per metre of plan.
- `clear_loads` and `remove_load_cases`; a case in use by a combination is not removed.

Model
- Springs in the six directions and `uplift_free` on supports.
- `add_materials`, `add_sections`, `set_materials`, `set_orientation`, `set_stiffness` (factors for cracked concrete) and `divide_members` in `edit_model`.
- Sections by shape and dimensions: rectangle, circle, pipe and tube. A section is matched by its name wherever an id is taken.
- `create_model` takes end releases, tension-only behaviour, orientation, springs and combinations in the same call.

Corrected in the app, for everyone
- The deflection drawn and reported along a member with stiffness factors, or of a composite section solved in another material, left the factor out of the part its own loads add: with 0.35 on Iy a simply supported beam under a uniform load showed 13 % less than its deflection.
- The bending diagram of a beam under a symmetric trapezoidal load (its share of a two-way slab) could fail with "solver.diagramExtremaUnavailable" and take the whole solve with it, depending on the rounding of its spans.

## 0.4.0-beta.3 (superseded by 0.4.0-beta.4, not published)

A third audit of the whole server. No change to the engine, its numerical formulation, its certificates or the WASM sources.

Nothing a caller writes is dropped in silence
- Every argument is checked against the tool's schema. A field the tool does not have is refused with the nearest one it does. Before, `add_member_loads` with `q` for `qz` placed a load of zero and answered "1 load(s) added", and `generate_structure` with `span` for `spanM` built the default span.
- Lists sent as JSON text, numbers sent as text and words in another case are read.
- `"1,200 kN"` is refused, because it reads as 1.2 or 1200; it was taken as 1.2. `"1,200.5 kN"` and `"1.200,5 kN"` are read.
- US and other units: lb, plf, klf, psi, ksf, pcf, kip-ft, in², in⁴, feet and inches (`12'-6"`), N/mm, kN·mm, mrad. `verify_result` takes a `unit` for each claim.
- An added member between two nodes already joined is pointed out; a member left without length is refused.

Answers
- `verify_result` with `member_deflection` as its only claim answered that the case carried no load.
- The vertical deflection between nodes is given on its own (`largest_vertical_between_nodes`). It was left out when a sway at a node was larger, and parametric studies then showed the nodes' vertical movement in its place.
- `solve` over more than one result gives the governing values over all of them, and over more than six gives one line each (`detail: "full"` for every bound).
- An analysis that is refused leaves the model's self-weight setting as it was. `member_results`, `node_results` and envelopes say whether self-weight is in.
- Naming a model in a call no longer makes it the current one; `select_model` does.
- Envelopes over combinations none of which is an equilibrium are refused; nodes that are not in the model, and lists cut short, are said.

Viewer and protocol
- The drawing travels in `_meta`, and through `view_data` (a tool only the viewer calls) for hosts that drop it. It was in `structuredContent`, which some clients give their model: up to 120 kB of compressed drawing in its context. A client that shows no apps gets the text alone.
- The viewer follows the MCP Apps specification in `ui/initialize` and `ui/message`, answers `ui/resource-teardown`, and listens only to its host.
- The viewer keeps to the height its host gives, and fits a figure whole in it. In a frame lower than 540 px the front of a structure and the line that says whether the result is certified were cut off.
- Every tool states its title and whether it reads, changes or replaces something. `parametric_sweep` reports progress.
- The page `figure` writes is no longer damaged by a model name with `$&`.

Speed
- Certificates start as soon as a solve ends, without the pause the app keeps while someone edits.
- A model's fingerprint is computed once per revision.

## 0.4.0-beta.2 (superseded by 0.4.0-beta.3, not published)

0.4.0-beta.1 with a second audit: more exact answers, what a design reads, and tests that tie the figures to the answers. No change to the engine, its numerical formulation, its certificates or the WASM sources.

Soundness
- The largest displacement between nodes is exact to 1e-5 (the deflected curve read densely where the peak can be, its peak refined), also next to a point load. solve gave it only when it beat the nodal one by 0.5 %, so a peak just off a node was reported up to 0.5 % low.
- compare_models compared nodal displacements only: two simply supported beams of one member compared 0 mm with 0 mm.
- Mode shapes are drawn from the subdivided model the eigen analysis solves, with the nodes inside each member: a column fixed at both ends buckled with its mode drawn straight, its end nodes being still.
- buckling says whether each mode bends, twists or both (mode_characters). An open section fixed at both ends twists first, below the flexural Euler load: a real mode that read as an error.
- figure refuses a case without load, and M or V of a model of truss members only; such a model's viewer opens on N.

For the engineer
- Point loads on a member without adding a node, and distributed loads over part of a member, in edit_model and create_model.
- member_results and node_results with envelope true: each force, reaction and displacement's largest and smallest over the combinations, with the combination that gives it. The viewer opens on the envelope's M, V and N when there is more than one combination.
- member_results: forces at the sections asked for (at_m), and L/δ.
- pdelta: the second-order and the linear results' figures, and the largest moment of each with their ratio.
- verify_result: member_deflection, a member's deflection between nodes.

Tests and CI
- textbook.test.ts: one member per span against closed forms, the same span cut in pieces, Euler for four end conditions and the torsional mode of an H column, a cantilever's frequency, P-Delta amplification, envelopes, a hand-calculated deflection, compare_models by I1/I2.
- consistency.test.ts: the numbers written on the figures are the numbers the answers give.
- random-frames.test.ts: seeded space frames against statics, the slope of every moment diagram, envelopes and point loads.
- The install workflow drives the viewer in Chromium in an MCP Apps host page on every pull request and fails if a tab draws nothing; its summary fails when a job fails.

## 0.4.0-beta.1 (candidate for the private beta, not published; superseded by 0.4.0-beta.2)

After the first installation in Claude Desktop (macOS): the numbers were right, the drawings were not. One pull request against main gathers #2959, #2960, #2979 and #3026, rebased on main. Minor version because two meanings change: `verify_result`'s verdicts (`inconclusive`) and the summary field it drops. No change to the engine, its numerical formulation, its certificates or the WASM sources.

What the engineer sees
- The viewer shows the app's own vector figures (the ones its export draws) for the model, the reactions, M, V and N with their largest values and the deformed shape of every case and combination, and each mode shape. Before, it drew its own approximations: the deformed shape as straight lines between nodes (a beam cut at mid-span showed a kink there), moments as one colour per member, mode shapes as straight lines, and an axis triad over a support.
- The 3D tab draws each member's displaced curve, the supports by type and the axes in a corner of the view. A shape that leaves a plane model's plane (a column buckling sideways, a frame swaying out of its plane) is drawn in perspective.
- The report draws the same figures: the model, each case's loads, the reactions, M, V, N and deformed shape of the result that moves the structure most, and the mode shapes.
- `figure` (new) writes one figure as SVG, or the whole viewer as a page that opens in a browser with no connection, for clients that show nothing in the chat: Claude Code, Codex, Gemini CLI, Cursor.
- On models of more than 30 members a diagram writes its 12 largest values; past 40 members the reactions figure leaves the loads out.

Answers
- `solve` gives the largest displacement between nodes along a member when it is larger than at the nodes, and `member_results` each member's deflection along it and from its chord. A simply supported beam of one member reported 0 mm: the guide told the assistant to divide members to read a deflection, and the assistant did. It no longer does, and the `buckling` description no longer asks for columns to be divided: modal and buckling divide members themselves.
- `verify_result`: a check inside a relative tolerance of 100 % or more is `inconclusive`, not `agrees` (a claim of 0 kN against 36 kN with `tolerance_pct` 100 agreed). Inside an absolute tolerance as large as the value it still agrees, with a note that both read as zero. The summary counts `inconclusive` instead of `agree_only_by_a_tolerance_past_zero`.
- The report's results table gives the larger of the nodal and in-span displacement.

Clients
- Every argument has one type: case, combination and section ids are text ("2" reaches what 2 did, and numbers still work), and the parametric study's values are text. Gemini refuses lists of types; a test walks every schema.
- A client that says it shows apps gets every figure; one that does not gets a compact view (120 kB at most), so a client that passes structured results to its model does not fill its context. Figures travel deflated.
- The language of the app's messages defaults to the computer's when the setting is empty (it was English).

## 0.3.0-beta.6 (candidate for internal review, not published; superseded by 0.4.0-beta.1)

0.3.0-beta.5 with the corrections below (pull request #3026, on #2979). It supersedes 0.3.0-beta.5, which has no known data-safety defect: install beta.6 instead. No change to the engine, its numerical formulation, its certificates or the WASM sources.

Answers
- `pdelta` said `converged: true` above the critical load, next to `stable: false`, no displacement and "there is no converged second-order solution": the engine's iteration ends there on a structure it finds unstable. `converged` now means that a converged second-order solution exists.
- The instructions the assistant gets also say what a crash leaves: a calculation process that stops brings the session back with what was confirmed; when the whole server stops abruptly nothing comes back in the next session and its state folder may stay.

Candidates (what a person receives)
- `verify.mjs` refuses every inconsistent folder before anything is installed: BUILD.json valid with the version and a full commit, naming exactly the two files; SHA256SUMS listing each once and nothing else; names, package, extension manifest and server.json of one version; the .tgz and the .mcpb carrying the same files with the same bytes (supervisor, worker, engine, viewer, assets, docs, notices); executables with their mode; no local path; the engine binary carrying the commit it was built at. `EXPECT_COMMIT`, `EXPECT_VERSION` and the expected SHA-256 anchor it from outside the folder; `--diagnose` lists the findings of any folder and never approves. Before, a folder without BUILD.json was approved with commit null.
- `npm run mcp:build` records the commit and whether the checkout was clean; `mcp:stage` refuses a checkout with changes, another commit than the build's or `EXPECT_COMMIT`, and an engine of another commit whose sources differ, and ends only when `verify.mjs` approves the staged folder.
- `smoke.mjs`, which the install matrix runs on both formats, also checks the tool catalogue against `docs/TOOLS.md` and the extension manifest, that stdout carries JSON-RPC only and that an error names what is wrong; behind the supervisor it cancels a calculation, kills the worker and requires the session back, closes cleanly (exit 0, state folder removed, no worker left) and opens the saved .ded in a new process with the same reaction.

Tests
- The supervisor against every step of a call (queued, started, writing, confirmed, half an answer written, answered) and every interruption (cancellation, time limit, memory limit, worker crash, client closing, supervisor killed): one outcome per call, files told equal files on disk, no process left; decoy folders and a second open session untouched. File effects checked against the folder's contents.
- Engineering answers against oracles from outside the engine (closed forms that tell member ends apart, the bench's independent solver on five frames and trusses), relations any linear analysis keeps (equilibrium, scaling, translation, renumbering, units, symmetry, self-weight counted once), a session restored field by field, a model saved as .ded and bundle and opened in a new session, and a parameter sweep whose rows equal each variant run alone.

## 0.3.0-beta.5 (candidate for internal review, not published; superseded by 0.3.0-beta.6)

0.3.0-beta.4 with the corrections below (pull request #2979). It replaces 0.3.0-beta.4, which is withdrawn: do not install it. No change to the engine, its numerical formulation, its certificates or the WASM sources.


Data on the machine
- 0.3.0-beta.4 removed, when it started, a folder of another program in the system's temporary folder when its name began with `stabileo-mcp-state-` and it held a file named `owner` that was not a live process id (text, or the id of a process that had ended); it also removed a link with that name (not its target). There is no clean-up at the start any more: a supervisor never looks at a folder it did not make in its own session, so a session that starts or ends removes nothing that was there before it, open sessions and folders left by a crash included.
- At the end of a session the state folder was removed by its path, whatever was there. It is now removed only after the worker has ended, and only while the folder at that path is the very one the supervisor made at the start (same device and inode, a real folder of the user, its `owner` record intact); otherwise it is left as it is and the log says why. A crash of the supervisor no longer removes it either: what can stay on disk, and for how long, is in [PRIVACY.md](PRIVACY.md).
- A file a stopped call was publishing on a file system that keeps no creation time was left out, and the answer could say "It wrote no file". It is now listed as a file that may hold what the call wrote (`files_uncertain`). A file a stopped or cancelled call replaced is named as replaced, with its new content kept.
- The supervisor tests make every folder inside a temporary folder of the test run, and remove that folder alone.

Documentation
- The instructions the assistant gets say that the session's models last only while the server runs, and to offer saving each model as a `.ded` before the assistant closes or the server is restarted, updated or removed. The guides say the same, and that a file already written stays written after a cancellation.
- The privacy policy no longer suggests deleting every folder that starts with `stabileo-mcp-state-`, and says what stays on disk after a crash.

## 0.3.0-beta.4 (withdrawn, not published: it could delete folders of other programs; use 0.3.0-beta.5)

0.3.0-beta.3 plus the supervisor (pull request #2960). The recommended package for the private beta; 0.3.0-beta.3 stays as the reference without it. No change to the engine, its numerical formulation, its certificates or the WASM sources.

Supervisor ([ISOLATION.md](ISOLATION.md))
- The npm package's command and the .mcpb's entry point are the supervisor; `server.js` is its worker. Tool calls wait in the supervisor's queue and reach the worker one at a time; a queued call that is cancelled never runs.
- Cancelling the running call, a time limit (600 s), a memory limit (4096 MB) or a crash stop the worker; the next one starts on the same session only after the previous one has ended, and if it does not end the session is blocked and every call is told it needs recovery. Only the current generation may confirm a call.
- The session is confirmed on disk after every finished call (models, undo history, settings), with a backup copy; a restarted worker gives back exactly the confirmed session and says what it recovered and what needs attention. When the confirmed state cannot be known, no model is put back and each one is saved as a .ded to open.
- What an interrupted call did is told, never undone: cancelled without effects, cancelled after it had written files (named), confirmed before the cancellation arrived, stopped before or after its confirmation. A file counts as the call's only when it still is the very file the call wrote; temporaries are removed on the same condition.
- A call whose state cannot be saved (full disk, no permission) is undone in memory and said to be.

Fidelity and checks
- An acceptance of simplifications covers the features it listed: a simplification that appears later (turning self-weight off on a project that states its own) needs its own.
- verify_result: an agreement that only holds because the tolerance given reaches past zero says so, and is counted apart.
- create_model refuses a member load along global x, as edit_model does, and any field a load does not have, instead of ignoring it.

Packaging and documentation
- Version 0.3.0-beta.4 everywhere (server, package.json, manifest, server.json, catalogue, guides, checksums). Privacy policy rewritten for the session's state folder. Guides with ten requests and their expected results, how to check the package, and what changes from beta.3.
- `mcp/eval/beta-ten-walk.mjs` walks the ten beta scenarios with a deterministic client (no language model).

## 0.3.0-beta.3 (candidate for the private beta, not published)

After Codex's audit of beta.2. No change to the engine, its numerical formulation or its certificates.

Results and trust ([TRUST.md](TRUST.md))
- verify_result: `agrees` now always means |claimed − Stabileo| ≤ allowed.total. In beta.2 a value within 1e-9 of the largest quantity of its kind counted as zero and "agreed" with any claim also inside that band, whatever the tolerance: +5e-7 kN against −5e-7 kN with a 1000 kN reaction elsewhere agreed with a declared tolerance of 1e-8 kN. The band (now the proven bound, else 1e-12 of that largest quantity, labelled as an estimate) only decides whether a sign means anything and whether two noise values can be judged at all (`not_comparable` with `tolerance_abs_needed`). Subnormal and non-finite numbers are handled. Each check gives the value at full precision and as shown (six figures), and says when a claim copied from a rounded answer differs only by rounding.

Cases, combinations and self-weight
- Self-weight: beta.2 said it went in every dead-load case, and "not applied" without one, while the app's Solve (Basic 3D) puts it in one case: the one a project chose, else the first D case, else the first case of any type. P-Delta and buckling used yet another rule (every D case). Now every analysis, the step by step and the report take the app's own rule (`modelStore.solveAnalysis`), the answer names the case and warns when a second D case does not carry it or when it goes in a non-D case. A project file's own choice (a case, or self-weight off) is kept on import, export and in bundles.
- A key that reaches more than one case or combination by id, name or type (one's name and another's type, a type two share, an id and a name) is refused. An argument that takes either a case or a combination refuses a key that names one of each. A load given without a case is refused when the model has more than one. Sections and compare_models refuse names shared by two.

Files and memory
- One size limit for reading and writing, 64 MB (`STABILEO_MCP_FILE_MB`): in beta.2 the server wrote up to 200 MB and read up to 20 MB, so a large bundle could be written and not replayed.
- Every byte is checked before a file gets its name: short writes continued, a write of nothing refused, size on disk compared, the temporary read back byte for byte.
- `STABILEO_MCP_SESSION_MB` is documented for what it is, a budget for the session's model snapshots, not a limit on the process. `list_models` reports the snapshots, the JavaScript heap, Node's external buffers (where the engine's memory is) and the resident size apart. Optional `STABILEO_MCP_MAX_RSS_MB`. Snapshot sizes are counted once instead of serialising every model on every edit.

Projects, memory and axes (after Codex's audit of faae9b14c2)
- A project whose assumptions the Basic solve would change is never solved as if it were the same: shells and supports in local axes (#2949) are refused; constraints, connectors, a self-weight rule of its own and response-spectrum cases need `accept_simplifications: true`, and every answer, the PDF, the viewer and bundles then say so. Project settings the solve honours (P-Delta per combination and others) are said.
- Each model keeps its own global axes: in beta.3 candidates up to faae9b14c2 an imported left-hand project changed the axes of every model solved after it, and replay restored the session's axes while the cached solve did not record them.
- A refused creation, edit or replay leaves every undo history intact; the oldest undo entries of the session go first, as documented (the code took them from the longest history).
- Guides and texts state no cost during the beta and the AGPL-3.0, and no terms for the published version.
- Ten evaluation scenarios for the beta with a cost estimate each (not run).

Distribution
- The CI matrix stages the candidates in one flat folder, checks each artifact received against the build's hashes and its contents (server and engine inside both) before installing, on Linux, Windows and macOS with Node 20, 22 and 24, and gathers the nine results. In beta.2 the download paths did not match the uploaded layout.
- Private beta guides in Spanish and English: install, use, update, uninstall, recovery, what data goes where.

## 0.3.0-beta.2 (candidate, not published)

After Codex's audit of beta.1. No change to the engine, its numerical formulation or its certificates.

Results and trust ([TRUST.md](TRUST.md))
- verify_result: the tolerance belongs to the number checked (relative to it, absolute in its unit, plus that number's own proven bound); a magnitude elsewhere in the model no longer widens it. Verdicts: agrees, opposite_sign (never an agreement), disagrees, not_comparable. A zero needs tolerance_abs. Comparisons at full precision. In beta.1, +1 kN claimed as -1 kN in a model with a 1000 kN reaction "agreed", and so did 15 kN against a 1 kN shear.
- Evidence per number: displacement, member end force, diagram extreme, reaction, sum of reactions, frequency enclosure, first buckling factor, P-Delta fixed point. The displacement bound is never offered for a reaction or a force.
- Modal enclosures matched by frequency; completeness stated only when proved. Buckling certifies the first factor only, and says so. P-Delta separates convergence, stability and the certificate, and gives no displacements without a solution.
- A result that is not an equilibrium (one-way iteration not converged, or a superposition one-way members contradict) says so in every tool, the report, the viewer and bundles.
- Cases and combinations: one rule to find them (id, name without regard to capitals, or a type for cases), refusing anything that matches two; names that differ only in capitals and bare numbers refused at creation; combinations with every factor zero refused; an empty case says it carries no load.

Files, memory, reproducibility
- Files confined against links at any depth, dangling links, folders on the way and races; no overwrite even when another process writes the same name meanwhile (hard-link publication); no temporary file left; 200 MB write cap.
- A session keeps at most 512 MB of models and history (STABILEO_MCP_SESSION_MB), dropping the oldest history first.
- Bundles state what each SHA-256 covers, include the one-way iteration's convergence in the results digest, record the eigen divisions, replay with the bundle's own axis convention, and leave the session as it was when the model cannot be solved.

Viewer and experience
- Axes, member and node ids (up to 300 members), the exaggeration of the deformed shape, buckling captions with the combination, certification and λ < 1, and a mark on results that did not converge.
- Ten demonstrations in Spanish and English played end to end by `mcp/demos/run.mjs`.

Distribution
- `mcpName` com.stabileo/mcp and a server.json draft in the build; CI workflow that installs the candidates on Linux, Windows and macOS with Node 20, 22 and 24.

## 0.3.0-beta.1 (candidate, not published)

First candidate of Stabileo MCP Local, rebuilt on main from the `local/mcp` prototype (0.2.0).

Results and trust
- Every result carries its own verification: certified, not_certified, pending or not_computed, with the reason. Nothing is reported as certified without the engine's proof for that result.
- Member and node results, buckling, P-Delta and verify_result take the load case or combination by name, and refuse when the model has several and none is named. A load type two cases share is refused as ambiguous.
- Buckling and P-Delta run under one named case or combination through the PRO Advanced tab's own path, never all cases at factor 1.
- verify_result compares at full precision, judges a value near zero against the size of its kind of quantity in the same result, names the result it compared and its verification.
- Answers carry six significant figures (they carried three decimals).
- Self-weight: the answer names the dead-load cases it goes into and warns when there are several or none.
- Modal leaves the model's mass source as it was.
- Reproducibility bundles (format 2) carry units, settings, cases, combinations, verification and a digest of the whole bundle; replay checks the digest and the model fingerprint before restoring anything. The model fingerprint covers what the analysis reads.

Models
- create_model takes any catalogue section and checks every reference first.
- generate_structure: the 13 generators of PRO's Generators panel.
- edit_model: partial edits through the app's own store, rolled back whole on any error.
- get_model reads a model a page at a time and gives sections' table and solved properties.

Files and security
- stdio only; every file in one folder, no replacement unless asked, size limits.
- The viewer escapes model text.

Packaging
- One npm package with no runtime dependencies, a Claude Desktop extension (.mcpb, manifest 0.3), third-party notices of every bundled package, checksums, `--doctor`, `--version`, `--catalog`.

Removed from the prototype (kept on `local/mcp`): HTTP transport, live view, WebMCP, SAF, STAAD and DXF import, OpenSees export, Python client, shed and footbridge generators of the AI chain, review_model (senior review).
