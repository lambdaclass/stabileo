/**
 * Provider answers written by hand for requests of the reference set: the answer a careful
 * provider gives, and answers with one error each. The errors are injected here; no provider
 * gave them. `asked` and `drafted` are worked out by hand, by statics, from the request and from
 * the answer: never read from a generator or from the solver.
 */
export type Injected = 'omitted' | 'inverted' | 'times-1000' | 'span' | 'moved' | 'same-resultant' | 'cancelling' | 'support';

/** Vertical reactions at the supports from left to right, kN, upward positive; the largest bending moment in magnitude, kN·m. */
export interface Statics { up: number[]; moment: number }

export interface Scenario {
  id: string;
  request: string;
  answer: { name: string; input: Record<string, unknown> };
  injected: Injected | null;
  asked: Statics;
  drafted: Statics;
}

const BEAM_6_10 = 'Viga simplemente apoyada de 6 m con una carga distribuida de 10 kN/m';
const CANTILEVER_3 = 'Voladizo de 3 m con 5 kN en la punta y 2 kN/m';
const BEAM_6_P50 = 'Viga simplemente apoyada de 6 m con una carga puntual de 50 kN en el centro';

const ASKED = {
  [BEAM_6_10]: { up: [30, 30], moment: 45 },
  [CANTILEVER_3]: { up: [11], moment: 24 },
  [BEAM_6_P50]: { up: [25, 25], moment: 75 },
} satisfies Record<string, Statics>;

const steel = { materials: [{ id: 1, grade: 'S275' }], sections: [{ id: 1, profile: 'IPE 300' }] };
const frame = (id: number, nodeI: number, nodeJ: number) => ({ id, type: 'frame', nodeI, nodeJ, sectionId: 1, materialId: 1 });

/** A 6 m beam on a pin and a roller written member by member, with a node `at` metres from its left end. */
const written = (at: number | null, loads: unknown[]) => ({
  analysisMode: '2d', ...steel,
  nodes: at === null ? [{ id: 1, x: 0, y: 0 }, { id: 2, x: 6, y: 0 }] : [{ id: 1, x: 0, y: 0 }, { id: 2, x: at, y: 0 }, { id: 3, x: 6, y: 0 }],
  elements: at === null ? [frame(1, 1, 2)] : [frame(1, 1, 2), frame(2, 2, 3)],
  supports: [{ id: 1, nodeId: 1, type: 'pinned' }, { id: 2, nodeId: at === null ? 2 : 3, type: 'rollerX' }],
  loads,
});
const atNode2 = (fz: number) => [{ type: 'nodal', data: { nodeId: 2, fx: 0, fz, my: 0 } }];
const line = (q: number) => ({ type: 'distributed', data: { elementId: 1, qI: q, qJ: q } });

const scenario = (id: string, request: keyof typeof ASKED, injected: Injected | null, name: string, input: Record<string, unknown>, drafted: Statics): Scenario =>
  ({ id, request, answer: { name, input }, injected, asked: ASKED[request], drafted });

export const SCENARIOS: readonly Scenario[] = [
  scenario('beam-right', BEAM_6_10, null, 'create_beam', { span: 6, q: -10 }, { up: [30, 30], moment: 45 }),
  scenario('cantilever-right', CANTILEVER_3, null, 'create_cantilever', { length: 3, p_tip: -5, q: -2 }, { up: [11], moment: 24 }),
  scenario('midspan-right', BEAM_6_P50, null, 'create_model', written(3, atNode2(-50)), { up: [25, 25], moment: 75 }),

  scenario('omitted', CANTILEVER_3, 'omitted', 'create_cantilever', { length: 3, q: -2 }, { up: [6], moment: 9 }),
  scenario('inverted', BEAM_6_10, 'inverted', 'create_beam', { span: 6, q: 10 }, { up: [-30, -30], moment: 45 }),
  scenario('times-1000', BEAM_6_10, 'times-1000', 'create_beam', { span: 6, q: -10000 }, { up: [30000, 30000], moment: 45000 }),
  scenario('span', BEAM_6_10, 'span', 'create_beam', { span: 8, q: -10 }, { up: [40, 40], moment: 80 }),
  scenario('moved-by-the-tool', BEAM_6_P50, 'moved', 'create_beam', { span: 6, p_tip: -50 }, { up: [0, 50], moment: 0 }),
  scenario('moved-as-written', BEAM_6_P50, 'moved', 'create_model', written(1, atNode2(-50)), { up: [250 / 6, 50 / 6], moment: 250 / 6 }),
  scenario('same-resultant-as-written', BEAM_6_10, 'same-resultant', 'create_model', written(3, atNode2(-60)), { up: [30, 30], moment: 90 }),
  scenario('same-resultant-by-the-tool', BEAM_6_10, 'same-resultant', 'create_beam', { span: 6, p_tip: -60 }, { up: [0, 60], moment: 0 }),
  scenario('cancelling-as-written', BEAM_6_10, 'cancelling', 'create_model', written(null, [line(-10), line(10)]), { up: [0, 0], moment: 0 }),
  scenario('cancelling-by-the-tool', BEAM_6_10, 'cancelling', 'create_beam', { span: 6, q: -10, p_tip: 60 }, { up: [30, -30], moment: 45 }),
  scenario('support-fixed-ends', BEAM_6_10, 'support', 'create_beam', { span: 6, q: -10, support_left: 'fixed', support_right: 'fixed' }, { up: [30, 30], moment: 30 }),
  scenario('support-beam-for-cantilever', CANTILEVER_3, 'support', 'create_beam', { span: 3, q: -2, p_tip: -5 }, { up: [3, 8], moment: 2.25 }),
];
