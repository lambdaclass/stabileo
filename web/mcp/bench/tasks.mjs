// Stabileo-Bench: structural problems with closed-form answers, worked out here from the formulas,
// so the bench measures an assistant against textbook mechanics, not against Stabileo itself.
// Section properties are the catalogue's (E = 200 GPa unless stated).
import { solveFrame } from './reference.mjs';

const E = 200e6; // kN/m²
const IPE300 = { I: 8356e-8, A: 53.8e-4 }, HEB200 = { I: 5696e-8, A: 78.1e-4 }, IPE200 = { I: 1943e-8, A: 28.5e-4 }, HEB300 = { I: 25170e-8, A: 149e-4 };
const mm = (m) => m * 1000;

export const TASKS = [
  {
    id: 'ss-beam-udl', topic: 'beam',
    prompt: 'A simply supported steel beam IPE 300 spans 6 m and carries 12 kN/m downward over its whole length (ignore self-weight). E = 200 GPa. What are the largest bending moment and the midspan deflection?',
    answers: { max_moment_kNm: 12 * 36 / 8, midspan_deflection_mm: mm((5 * 12 * 6 ** 4) / (384 * E * IPE300.I)) },
  },
  {
    id: 'cantilever-point', topic: 'beam',
    prompt: 'A cantilever HEB 200, 4 m long, fixed at one end, carries a 20 kN point load downward at its free end (ignore self-weight). E = 200 GPa. Give the moment at the fixed end and the tip deflection.',
    answers: { fixed_end_moment_kNm: 80, tip_deflection_mm: mm((20 * 4 ** 3) / (3 * E * HEB200.I)) },
  },
  {
    id: 'fixed-fixed-udl', topic: 'beam',
    prompt: 'A beam IPE 300 fixed at both ends spans 8 m with 10 kN/m downward (no self-weight). E = 200 GPa. Give the end moment and the midspan deflection.',
    answers: { end_moment_kNm: 10 * 64 / 12, midspan_deflection_mm: mm((10 * 8 ** 4) / (384 * E * IPE300.I)) },
  },
  {
    id: 'propped-cantilever', topic: 'beam',
    prompt: 'A propped cantilever (fixed at x = 0, simply supported at x = 6 m), section HEB 300, carries 15 kN/m downward (no self-weight). Give the fixed-end moment and the vertical reaction at the prop.',
    answers: { fixed_end_moment_kNm: 15 * 36 / 8, prop_reaction_kN: (3 * 15 * 6) / 8 },
  },
  {
    id: 'two-span-continuous', topic: 'beam',
    prompt: 'A continuous beam IPE 300 over three supports with two equal spans of 5 m carries 20 kN/m downward on both spans (no self-weight). Give the bending moment over the middle support and the middle support reaction.',
    answers: { middle_support_moment_kNm: 20 * 25 / 8, middle_reaction_kN: 1.25 * 20 * 5 },
  },
  {
    id: 'axial-bar', topic: 'axial',
    prompt: 'A steel bar of section HEB 200, 3 m long, fixed at its base, carries 500 kN of axial compression at its top (no self-weight). E = 200 GPa. How much does it shorten?',
    answers: { shortening_mm: mm((500 * 3) / (E * HEB200.A)) },
  },
  {
    id: 'triangle-truss', topic: 'truss',
    prompt: 'A triangular truss: supports pinned at (0,0) and on a roller at (8,0), apex at (4,3) (metres), all members pin-ended, the bottom chord also a member. A 60 kN load acts downward at the apex. Give the axial force in each inclined member and in the bottom chord (tension positive).',
    answers: { inclined_member_kN: -60 / 2 / (3 / 5), bottom_chord_kN: (60 / 2) * (4 / 3) },
  },
  {
    id: 'euler-column', topic: 'buckling',
    prompt: 'A pin-ended steel column IPE 200, 5 m long, carries 100 kN of axial compression. E = 200 GPa. Buckling about its weak axis (Iz = 142 cm⁴) governs. What is the elastic buckling load factor of that load?',
    answers: { buckling_load_factor: (Math.PI ** 2 * E * 142e-8) / 25 / 100 },
  },
  {
    id: 'beam-frequency', topic: 'dynamics',
    prompt: 'A simply supported steel beam IPE 300 spans 8 m and carries no load other than its own mass (density 7850 kg/m³). E = 200 GPa. What is its first natural frequency in vertical bending?',
    answers: { first_frequency_hz: (Math.PI / (2 * 64)) * Math.sqrt((E * 1000 * IPE300.I) / (7850 * IPE300.A)) },
  },
  {
    id: 'portal-sway', topic: 'frame',
    prompt: 'A portal frame: two columns HEB 200 of 4 m with pinned bases, a rigid beam (very stiff) 6 m long joining their tops. A horizontal load of 10 kN acts at beam level. E = 200 GPa. Bending of the columns about their strong axis governs (I = 5696 cm⁴). Give the lateral sway of the beam.',
    answers: { sway_mm: mm((10 * 4 ** 3) / (2 * 3 * E * HEB200.I)) },
  },
];


const beam = (id, i, j, s) => ({ id, i, j, E, A: s.A, I: s.I });

/** Three spans of 4, 6 and 5 m: 18 kN/m on the first two, 40 kN at the middle of the third. */
function continuous() {
  const r = solveFrame({
    nodes: { 1: [0, 0], 2: [4, 0], 3: [10, 0], 4: [12.5, 0], 5: [15, 0] },
    members: [{ ...beam(1, 1, 2, IPE300), q: [0, -18] }, { ...beam(2, 2, 3, IPE300), q: [0, -18] }, beam(3, 3, 4, IPE300), beam(4, 4, 5, IPE300)],
    fixed: { 1: [1, 1, 0], 2: [0, 1, 0], 3: [0, 1, 0], 5: [0, 1, 0] },
    loads: { 4: [0, -40, 0] },
  });
  return { moment_at_B_kNm: Math.abs(r.forces[1].Mj), moment_at_C_kNm: Math.abs(r.forces[2].Mj), reaction_B_kN: r.reactions[2][1], reaction_C_kN: r.reactions[3][1] };
}

/** Two bays of 5 m, two storeys (3.5 and 3.0 m), fixed bases; 25 kN/m on every beam, 20 kN and 15 kN sideways at the left end of each floor. */
function twoStorey() {
  const xs = [0, 5, 10], ys = [0, 3.5, 6.5];
  const nodes = {};
  let id = 0;
  const at = {};
  for (const y of ys) for (const x of xs) { nodes[++id] = [x, y]; at[`${x},${y}`] = id; }
  const members = [];
  let m = 0;
  for (const x of xs) for (let k = 0; k < 2; k++) members.push(beam(++m, at[`${x},${ys[k]}`], at[`${x},${ys[k + 1]}`], HEB200));
  for (const y of ys.slice(1)) for (let k = 0; k < 2; k++) members.push({ ...beam(++m, at[`${xs[k]},${y}`], at[`${xs[k + 1]},${y}`], IPE300), q: [0, -25] });
  const r = solveFrame({ nodes, members, fixed: { [at['0,0']]: [1, 1, 1], [at['5,0']]: [1, 1, 1], [at['10,0']]: [1, 1, 1] }, loads: { [at['0,3.5']]: [20, 0, 0], [at['0,6.5']]: [15, 0, 0] } });
  return { left_base_moment_kNm: Math.abs(r.reactions[at['0,0']][2]), roof_sway_mm: Math.abs(r.disp[at['0,6.5']][0]) * 1000, middle_ground_column_axial_kN: Math.abs(r.forces[3].N) };
}

/** A Pratt truss of six 3 m panels, 2.5 m deep, pin-ended members, 30 kN at each inner bottom node. */
function pratt() {
  const nodes = {}, members = [];
  const bot = (k) => k + 1, top = (k) => k + 8;
  for (let k = 0; k <= 6; k++) { nodes[bot(k)] = [3 * k, 0]; nodes[top(k)] = [3 * k, 2.5]; }
  let m = 0;
  const bar = (i, j) => members.push({ id: ++m, i, j, E, A: 20e-4, I: 0, truss: true });
  for (let k = 0; k < 6; k++) { bar(bot(k), bot(k + 1)); bar(top(k), top(k + 1)); }
  for (let k = 0; k <= 6; k++) bar(bot(k), top(k));
  for (let k = 0; k < 3; k++) bar(top(k), bot(k + 1));
  for (let k = 3; k < 6; k++) bar(bot(k), top(k + 1));
  const loads = {};
  for (let k = 1; k <= 5; k++) loads[bot(k)] = [0, -30, 0];
  const r = solveFrame({ nodes, members, fixed: { [bot(0)]: [1, 1, 0], [bot(6)]: [0, 1, 0] }, loads });
  const midBottom = r.forces[5].N;
  const endDiagonal = r.forces[20].N;
  return { mid_bottom_chord_kN: midBottom, end_diagonal_kN: endDiagonal };
}

/** A gable frame: 5 m columns HEB 300 with fixed bases 20 m apart, rafters IPE 300 to a ridge 7 m high, 8 kN/m down along the rafters. */
function gable() {
  const r = solveFrame({
    nodes: { 1: [0, 0], 2: [0, 5], 3: [10, 7], 4: [20, 5], 5: [20, 0] },
    members: [beam(1, 1, 2, HEB300), { ...beam(2, 2, 3, IPE300), q: [0, -8] }, { ...beam(3, 3, 4, IPE300), q: [0, -8] }, beam(4, 4, 5, HEB300)],
    fixed: { 1: [1, 1, 1], 5: [1, 1, 1] },
  });
  return { base_horizontal_reaction_kN: Math.abs(r.reactions[1][0]), eaves_moment_kNm: Math.abs(r.forces[1].Mj), base_moment_kNm: Math.abs(r.reactions[1][2]) };
}

TASKS.push(
  { id: 'continuous-3-spans', topic: 'hard', prompt: 'A continuous steel beam IPE 300 (E = 200 GPa) runs over four supports at x = 0, 4, 10 and 15 m (pinned at x = 0, rollers elsewhere): spans of 4, 6 and 5 m. It carries 18 kN/m downward on the first two spans and a 40 kN point load downward at the middle of the third span (x = 12.5 m). Ignore self-weight. Give the bending moments over the supports at x = 4 m (B) and x = 10 m (C), and the vertical reactions at B and C.', answers: continuous() },
  { id: 'two-storey-frame', topic: 'hard', prompt: 'A plane steel frame (E = 200 GPa): three columns HEB 200 at x = 0, 5 and 10 m with fixed bases, two storeys of 3.5 m and 3.0 m (floors at 3.5 m and 6.5 m), beams IPE 300 at both floors, all joints rigid; columns bend about their strong axis (I = 5696 cm⁴, A = 78.1 cm²), beams about theirs (I = 8356 cm⁴, A = 53.8 cm²). Loads: 25 kN/m downward on every beam, 20 kN horizontal at the left end of the first floor and 15 kN at the left end of the roof, both pointing +x. Ignore self-weight. Give the bending moment at the base of the left column, the horizontal sway of the roof at its left end, and the axial force in the middle column of the ground storey.', answers: twoStorey() },
  { id: 'pratt-truss', topic: 'hard', prompt: 'A flat Pratt truss of six 3 m panels (18 m) and 2.5 m depth: bottom and top chords, a vertical at every panel point including the ends, diagonals running from the top chord down toward midspan (in the left half from the top at x down to the bottom at x + 3; mirrored in the right half). All members pin-ended, A = 20 cm², E = 200 GPa. Pinned at the bottom-left node, on a roller at the bottom-right node. A 30 kN load acts downward at each of the five inner bottom-chord nodes. Give the axial force in the bottom chord member between x = 6 and x = 9 m, and in the first diagonal from the left (tension positive).', answers: pratt() },
  { id: 'gable-frame', topic: 'hard', prompt: 'A plane gable (pitched portal) frame: columns HEB 300 5 m high with fixed bases at x = 0 and x = 20 m, rafters IPE 300 rising from the column tops to a ridge at x = 10 m, 7 m high; all joints rigid, E = 200 GPa, strong-axis bending (HEB 300: I = 25170 cm⁴, A = 149 cm²; IPE 300: I = 8356 cm⁴, A = 53.8 cm²). Each rafter carries 8 kN per metre of rafter length, acting vertically downward. Ignore self-weight. Give the horizontal base reaction (the thrust), the moment at the eaves (top of a column), and the base moment.', answers: gable() },
);

/** The reference solver answers the closed forms of the first tasks, or the bench does not start. */
{
  const ss = solveFrame({ nodes: { 1: [0, 0], 2: [3, 0], 3: [6, 0] }, members: [{ ...beam(1, 1, 2, IPE300), q: [0, -12] }, { ...beam(2, 2, 3, IPE300), q: [0, -12] }], fixed: { 1: [1, 1, 0], 3: [0, 1, 0] } });
  const cant = solveFrame({ nodes: { 1: [0, 0], 2: [4, 0] }, members: [beam(1, 1, 2, HEB200)], fixed: { 1: [1, 1, 1] }, loads: { 2: [0, -20, 0] } });
  const tri = solveFrame({ nodes: { 1: [0, 0], 2: [8, 0], 3: [4, 3] }, members: [1, 2, 3].map((id) => ({ id, i: [1, 2, 1][id - 1], j: [3, 3, 2][id - 1], E, A: 1e-3, I: 0, truss: true })), fixed: { 1: [1, 1, 0], 2: [0, 1, 0] }, loads: { 3: [0, -60, 0] } });
  const close = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
  const checks = [
    close(Math.abs(ss.forces[1].Mj), TASKS[0].answers.max_moment_kNm),
    close(Math.abs(ss.disp[2][1]) * 1000, TASKS[0].answers.midspan_deflection_mm),
    close(Math.abs(cant.disp[2][1]) * 1000, TASKS[1].answers.tip_deflection_mm),
    close(Math.abs(cant.reactions[1][2]), 80),
    close(tri.forces[1].N, TASKS[6].answers.inclined_member_kN),
    close(tri.forces[3].N, TASKS[6].answers.bottom_chord_kN),
  ];
  if (!checks.every(Boolean)) throw new Error(`The reference solver does not reproduce the closed forms: ${checks.join(', ')}`);
}

/** The answers as the assistant must write them, last line of its reply. */
export const ANSWER_FORMAT = (t) => `At the very end, write one line with only this JSON, numbers in the units of the key names: {"answers": {${Object.keys(t.answers).map((k) => `"${k}": <number>`).join(', ')}}}`;
