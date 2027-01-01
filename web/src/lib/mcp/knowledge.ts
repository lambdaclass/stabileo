/**
 * What an assistant reads before and while it works with Stabileo: guides, worked examples with
 * their verified answers, and prompts that start the usual jobs well. Written for a model to read.
 */
import type { McpPrompt, McpResource } from './server-core';

const GUIDE_START = `# Working with Stabileo MCP Local (beta)

Stabileo is open-source structural analysis software. This server builds 3D frame and truss models and analyses them with Stabileo's engine, on this machine. Results say whether the engine proved a bound on their error (verification "certified") or not.

## Conventions
- Units: m, kN, kN·m, MPa, kN/m³ for densities. Any quantity may be written with its unit instead: "6 m", "600 cm", "12 kN/m", "250 MPa".
- Axes: z is up. Gravity is negative z.
- Axial force N is positive in tension.
- Member local axes: x along the member from node I to node J. For an upright I section, My bends about its strong axis and Mz about its weak axis. Answers give moments in these axes, so a simply supported beam under gravity has My positive; the app's figures and diagrams write bending moments with the opposite sign and draw each on the side in tension. When you quote a moment next to a figure, say which convention it is in.
- Load cases: create_model uses caseId 1 dead (D), 2 live (L), 3 wind (W), 4 earthquake (E) unless given load_cases; generate_structure leaves the dead-load case 1; edit_model adds others.
- One member per span is enough. solve gives the largest displacement at a node and, when larger, between nodes along a member; member_results gives each member's deflection along it. Do not split a member to read its deflection; divide_members is for a node you need, or for P-δ in pdelta.
- Self-weight, from the materials' unit weight, goes in the first dead-load (D) case, as the app's Solve does; with no D case it goes in the first case, whatever its type (solve with self_weight false to leave it out). Keep one D case for the permanent loads: a second D case does not carry the self-weight. set_project_rules states it otherwise: which cases, with what factor, which members.
- Static results of prismatic members under the loads offered are exact for the model with one member per span. Modal and buckling cut every member into the project's eigen divisions (4 by default), so a lone column or beam needs no dividing for its own buckling or vibration. P-Delta acts on the member chords: P-δ within a member needs it divided.
- In space every rigid-body motion must be held, the rotation of a beam about its own axis too: pinned3d holds the three translations only, so a beam on two supports needs that rotation held at one of them (custom3d with rx held).

## Workflow
1. Build: generate_structure (trusses, sheds, frames, grids, vaults, domes) when one fits; create_model to write any other structure; import_model for a Stabileo project or a model of SAP2000, ETABS, STAAD.Pro, SAF or IFC (tell the engineer what not_carried lists before giving results).
2. Load: generators place no loads. edit_model takes loads per m² as they are (add_area_loads: name the members around a floor, roof or wall panel, or only the purlins or joists that carry it, and it shares the load among them and checks the total placed; do not multiply by a spacing yourself), member loads (permanent ones in the dead-load case D) (by member ids, or to every member of a section: each generated role has its own section), over the whole member or part of it (from_m, to_m), point loads on a member without a node (add_member_point_loads), nodal loads, temperature and settlements. Along a member, frame "projected" is per metre of plan (snow) and qx, qy are global (wind).
   Supports take springs (kx to krz) and uplift_free; members take end releases, set_orientation, set_stiffness (cracked concrete) and tension-only behaviour. None of these is assumed for you.
   set_project_rules states what a slab, the mass and an earthquake need: floors rigid in plan (when the engineer confirms the slab is one), what weighs (loads on nodes do not, unless given as masses), and response-spectrum cases on the design spectrum the engineer gives. A response-spectrum case has no sense of its own: combine it with + and with −.
   Slabs, walls and rafts: edit_plates makes, holds and loads them (or plates in create_model), and meshes them with the beams and columns they touch. A one-way or metal deck that only brings load to its beams is no plate: use add_area_loads.
3. Combine: set_combinations with the factors of the code that applies. None are made for you.
4. Analyse: solve. Then modal, and buckling or pdelta under a named combination when they matter.
5. Check: check_model; verify_result for any number you want to compare. For a model that came from SAP2000 or ETABS, compare_results sets that program's exported result tables beside Stabileo's own solve.
6. Show: hosts with apps draw the figures under each answer; elsewhere, figure writes one as an SVG or the whole viewer as a page that opens in a browser.
7. Hand over: report (a PDF with the app's figures), export_model (a .ded file the app opens, a file for SAP2000, ETABS, STAAD.Pro, SAF or IFC, or an OpenSees script that checks the results with another engine), or open_in_stabileo (a link that carries the model).

## Asking for results
member_results, node_results, buckling and pdelta answer for one load case or combination. When the model has more than one, name it: the server does not pick one for you. For design, member_results and node_results with envelope true give each force, reaction and displacement's largest and smallest over the combinations, with the combination that gives it. member_results also gives forces at sections (at_m) and each member's deflection and L/δ. buckling says whether each mode bends or twists: an open section can twist before it bends, below the flexural Euler load, and that mode is real. pdelta gives the largest moment first and second order and their ratio. plate_results gives the moments, forces and deflection of slabs and walls. Their mesh is an approximation that no certificate covers: ask for mesh_error or halve mesh_m before giving a moment for design, and say which mesh it came from. Every answer names the model revision it belongs to; after edit_model the model is solved again on the next call.

## What is not offered
Design code checks (member resistance, connections, foundations) and code-generated wind and earthquake loads (a code's response spectrum among them) are not in this version. Say so when asked; do not estimate them yourself and present them as Stabileo's. Nor are reinforcement and punching of slabs. Nonlinear material, staged construction and moving loads are not offered here either: the Stabileo app has some of them.
`;

const GUIDE_REVIEW = `# How an engineer checks a model before trusting it

1. Equilibrium: the vertical reactions of each case equal its loads plus self-weight. solve answers reactions_sum_kN; compare with the loads you placed.
2. Supports: every rigid-body motion restrained, and no more than intended. A mechanism is refused by the solver with the nodes involved.
3. Load path: every load reaches a support through members that can carry it. check_model lists what the engine's review finds.
4. Deflections: compare with the limits of the code that applies (commonly span/250 to span/360 under live load).
5. Dynamics: modal gives the frequencies; compare with the limits of the code or guide that applies to the structure.
6. Stability: buckling under the governing combination; a low first factor, or a P-Delta amplification B2 well above 1, calls for second-order design or more bracing.
7. Verification: a result "certified" carries a proven bound on its error; not_certified, pending or not_computed do not. Report which is which.
`;

const GUIDE_ERRORS = `# Refusals and how to fix them

- "There is no model yet": build one first (generate_structure, create_model or import_model).
- "Say which load case or combination": the model has several; name one by id or name.
- "the structure is a mechanism": restrain every rigid-body motion. A frame member joined only by pinned members can twist about its own axis: hold the twist at a support (custom3d with rx true) or join it rigidly.
- "Section … is not in the catalogue": find_sections lists the catalogue; give a, iy and iz only for a section it does not have.
- "a custom3d support needs dofRestraints": give tx, ty, tz, rx, ry, rz, each true (held) or false (free).
- "… is outside the folder this server works in": files are read and written in one folder only; list_files names it.
- "… already exists": give another file name, or overwrite true.
- "… is not a unit of …": write the quantity with a unit of the right kind, or as a plain number in Stabileo's units.
- "A session holds at most 20 models": delete_model the ones you no longer need.
`;

const GUIDE_TRUST = `# What the verification of a result means

- certified: after the solve, the engine computed an a posteriori bound on the error of the result it gives (from the residual and the conditioning of the system) and proved it. displacement_bound_m says that the exact solution of the model lies within that distance of the displacements reported. Modal frequencies come with an enclosure, the first buckling factor with lower and upper bounds, P-Delta with a bound on the fixed point.
- not_certified: the engine tried and could not prove a bound; the reason says why. The result is still the engine's, but without that proof.
- pending or not_computed: no certificate exists for that result. For a model with combinations the engine certifies the combinations, not each case on its own.
- A certificate is about solving the model as given. It says nothing about whether the model represents the structure, or whether the structure satisfies a design code: that is the engineer's judgement.
- verify_result compares numbers. Agreement within the tolerance is a comparison, not a certificate; each check carries the verification of the Stabileo result it compared against.
- Provenance: every answer names the server version, the engine version, its commit and the SHA-256 of the engine binary that ran, the model revision and the model's SHA-256.
- Reproducibility: export_bundle writes the model, the analysis settings and a digest of every static result; replay_bundle checks the bundle's integrity, runs it again and says whether every bit matches.
`;

export interface WorkedExample {
  id: string;
  title: string;
  description: string;
  calls: Array<{ tool: string; args: Record<string, unknown> }>;
  expected: Array<{ quantity: string; value: number; tolerance: number; source: string }>;
}

const SS_BEAM = {
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 3, y: 0, z: 0 }, { id: 3, x: 6, y: 0, z: 0 }],
  elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 1, materialId: 1 }],
  materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }],
  sections: [{ id: 1, name: 'IPE 300' }],
  supports: [
    { id: 1, nodeId: 1, type: 'pinned3d' },
    { id: 2, nodeId: 3, type: 'custom3d', dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false } },
  ],
  loads: [1, 2].map((elementId) => ({ type: 'distributed3d', data: { elementId, qYI: 0, qYJ: 0, qZI: -12, qZJ: -12, frame: 'global', caseId: 1 } })),
};

const CANTILEVER = {
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 4, y: 0, z: 0 }],
  elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
  materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }],
  sections: [{ id: 1, name: 'HEB 200' }],
  supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }],
  loads: [{ type: 'nodal3d', data: { nodeId: 2, fx: 0, fy: 0, fz: -20, mx: 0, my: 0, mz: 0, caseId: 1 } }],
};

export const EXAMPLES: WorkedExample[] = [
  {
    id: 'simply-supported-beam',
    title: 'Simply supported beam, uniform load',
    description: 'IPE 300, 6 m between a pin and a roller, 12 kN/m downward, self-weight left out.',
    calls: [{ tool: 'create_model', args: SS_BEAM }, { tool: 'solve', args: { self_weight: false } }, { tool: 'member_results', args: { members: [1, 2], case: 1 } }],
    expected: [
      { quantity: 'vertical reaction sum, kN', value: 72, tolerance: 1e-6, source: 'qL' },
      { quantity: 'largest bending moment, kN·m', value: 54, tolerance: 1e-6, source: 'qL²/8' },
      { quantity: 'midspan deflection, mm', value: 12.118, tolerance: 0.01, source: '5qL⁴/384EI, I = 8356 cm⁴' },
    ],
  },
  {
    id: 'cantilever-point-load',
    title: 'Cantilever, point load at the tip',
    description: 'HEB 200, 4 m, fixed at one end, 20 kN downward at the tip, self-weight left out.',
    calls: [{ tool: 'create_model', args: CANTILEVER }, { tool: 'solve', args: { self_weight: false } }],
    expected: [
      { quantity: 'fixed-end moment, kN·m', value: 80, tolerance: 1e-6, source: 'PL' },
      { quantity: 'tip deflection, mm', value: 37.453, tolerance: 0.01, source: 'PL³/3EI, I = 5696 cm⁴' },
    ],
  },
];

const GUIDES: Array<[string, string, string]> = [
  ['start', 'Start here: conventions and workflow', GUIDE_START],
  ['review-checklist', 'How an engineer checks a model', GUIDE_REVIEW],
  ['errors', 'Refusals and how to fix them', GUIDE_ERRORS],
  ['trust', 'Certificates, provenance and reproducibility', GUIDE_TRUST],
];

export function knowledgeResources(): McpResource[] {
  return [
    ...GUIDES.map(([id, title, text]) => ({ uri: `stabileo://guide/${id}`, name: `guide-${id}`, title, description: title, mimeType: 'text/markdown', read: () => text })),
    { uri: 'stabileo://examples', name: 'examples', title: 'Worked examples with verified answers', description: 'Tool calls for small structures and the answers Stabileo gives, checked against hand formulas', mimeType: 'application/json', read: () => JSON.stringify(EXAMPLES.map((e) => ({ id: e.id, title: e.title, description: e.description, uri: `stabileo://examples/${e.id}` })), null, 1) },
    ...EXAMPLES.map((e) => ({ uri: `stabileo://examples/${e.id}`, name: `example-${e.id}`, title: e.title, description: e.description, mimeType: 'application/json', read: () => JSON.stringify(e, null, 1) })),
  ];
}

export function knowledgePrompts(): McpPrompt[] {
  return [
    {
      name: 'analyse_shed', title: 'Model and analyse a steel shed',
      description: 'A steel shed from its span, length and height, loaded, combined and analysed, with what an engineer would check',
      arguments: [{ name: 'span', description: 'Span, e.g. "24 m"', required: true }, { name: 'length', description: 'Length, e.g. "60 m"', required: true }, { name: 'height', description: 'Clear height, e.g. "7 m"' }, { name: 'loads', description: 'Roof loads, e.g. "0.3 kN/m² dead, 0.3 kN/m² live"' }, { name: 'code', description: 'Combinations to use, e.g. "1.2D + 1.6L"' }],
      text: (a) => `Model a steel shed of ${a.span} span and ${a.length} long${a.height ? `, ${a.height} clear height` : ''} with Stabileo: generate_structure kind "shed", frames about 6 m apart. Put the roof loads${a.loads ? ` (${a.loads})` : ''} on the purlins with edit_model (add_area_loads on the purlin section, in kN/m²), add the combinations ${a.code || '1.4D and 1.2D + 1.6L'} with set_combinations, solve, and run check_model. Tell me the largest deflections, the governing member forces and which results are certified, and say what is not checked (design to a code).`,
    },
    {
      name: 'review_my_model', title: 'Review a model before trusting it',
      description: 'The checks an engineer runs on a model and its results',
      arguments: [{ name: 'model', description: 'A model id of the session, or a file in the server\'s folder' }],
      text: (a) => `${a.model && /\./.test(a.model) ? `Import ${a.model} with import_model, then review it` : `Review model ${a.model || 'the current model'}`} with Stabileo as an engineer would: read stabileo://guide/review-checklist, solve, run check_model, check equilibrium against the loads, and report each finding with the numbers behind it and which results are certified.`,
    },
    {
      name: 'check_numbers', title: 'Check numbers from another calculation',
      description: 'Compare reported reactions, displacements, forces or frequencies with Stabileo\'s results for the same model',
      arguments: [{ name: 'reported', description: 'The numbers to check, with where they apply', required: true }],
      text: (a) => `Check these numbers against the current model with verify_result, naming the load case or combination of each: ${a.reported}. Say plainly which agree, which do not and by how much, and which of Stabileo's results are certified.`,
    },
    {
      name: 'second_opinion', title: 'Second opinion of a SAP2000 or ETABS model',
      description: 'The model solved again with Stabileo\'s engine and compared with the program\'s own results',
      arguments: [{ name: 'model', description: 'The model exported as text (.s2k or .e2k), in the server\'s folder', required: true }, { name: 'results', description: 'The result tables exported to Excel or text, in the same folder', required: true }],
      text: (a) => `Give me a second opinion of ${a.model} with Stabileo: import it with import_model, tell me what not_carried lists, then compare it with ${a.results} using compare_results. Report the verdict of each family of results and its largest differences, with the case and member or joint of each. Where they differ, say what in the import or the modelling could explain it, and do not say which program is right without a reason.`,
    },
    {
      name: 'learn_stiffness_method', title: 'Learn the direct stiffness method on a small frame',
      description: 'The stiffness method step by step on a small plane structure, with its matrices',
      arguments: [{ name: 'structure', description: 'What to solve, e.g. "a two-span continuous beam"' }],
      text: (a) => `Teach me the direct stiffness method on ${a.structure || 'a small plane frame'}: build it with create_model in the XZ plane (y = 0), then call explain_stiffness_method and walk me through each step, the element matrices, the assembly, the boundary conditions and the solution, checking the result against solve.`,
    },
  ];
}
