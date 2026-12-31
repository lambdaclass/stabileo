import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { uiStore } from '../../../store/ui.svelte';
import { setLocale } from '../../../i18n';
import { DRAW_PLANES, to3D, type DrawPlane } from '../../../geometry/plane-projection';
import { checkRequest, compareRequest, understood, type RequestCheck, type Row } from '../compare';
import { readDrafted, type DraftedBeam } from '../drafted';
import { readRequest } from '../stated';
import { appliedSaid, sideSaid } from '../said';
import { SCENARIOS, type Scenario, type Statics } from '../__reference__/provider-answers';
import { emptyPlane, place, solvedStatics, solvesRun } from './solved';

const call = (s: Scenario) => ({ name: s.answer.name, input: { interpretation: 'test', ...s.answer.input } });
const checked = (s: Scenario): RequestCheck | null => checkRequest(s.request, call(s), place(s.answer.name, s.answer.input) as unknown as Record<string, unknown>, 'xy', { selfWeight: false });
const differing = (c: RequestCheck | null) => (c?.rows ?? []).filter((r) => r.state === 'differs').map((r) => r.key);
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.01, 1e-3 * Math.abs(b));

/** The reactions and the largest moment of what the reader says the draft holds, by statics: the reader's account against the engine's. */
function staticsOf(d: DraftedBeam): Statics | null {
  const resultant = (from: number, to: number, a: number, b: number) => ({ f: (a + b) / 2 * (to - from), at: a + b === 0 ? (from + to) / 2 : from + (to - from) * (a + 2 * b) / (3 * (a + b)) });
  const forces = [...d.points.map((p) => ({ f: p.value, at: p.at })), ...d.lines.map((l) => resultant(l.from, l.to, l.qFrom, l.qTo))];
  const total = forces.reduce((s, x) => s + x.f, 0), about0 = forces.reduce((s, x) => s + x.f * x.at, 0);
  const holds = d.supports.map((s) => s.hold).join();
  let up: number[];
  if (holds === 'fixed') up = [-total];
  else if (holds === 'pinned,roller' || holds === 'roller,pinned') {
    const [a, b] = d.supports;
    const rb = -(about0 - total * a!.at) / (b!.at - a!.at);
    up = [-total - rb, rb];
  } else return null;
  const momentAt = (x: number) => {
    let m = 0;
    d.supports.forEach((s, k) => { if (s.at <= x) m += up[k]! * (x - s.at); });
    for (const p of d.points) if (p.at <= x) m += p.value * (x - p.at);
    for (const l of d.lines) {
      const to = Math.min(l.to, x);
      if (to <= l.from) continue;
      const qTo = l.qFrom + (l.qTo - l.qFrom) * (to - l.from) / (l.to - l.from);
      const r = resultant(l.from, to, l.qFrom, qTo);
      m += r.f * (x - r.at);
    }
    return m;
  };
  const moment = holds === 'fixed' ? Math.abs(about0 - total * d.supports[0]!.at) : Math.max(...Array.from({ length: 601 }, (_, k) => Math.abs(momentAt(d.length * k / 600))));
  return { up, moment };
}

beforeEach(async () => { emptyPlane(); await setLocale('en'); });

describe('the three comparisons, on answers written by hand', () => {
  it.each(SCENARIOS.filter((s) => !s.injected).map((s) => [s.id, s] as const))('the right answer %s: nothing differs, at any of the three', (_id, s) => {
    const stated = readRequest(s.request)!;
    const told = understood(call(s));
    if (told) expect(compareRequest(stated, told, { selfWeight: false }).differs).toBe(false);
    const check = checked(s);
    expect(differing(check)).toEqual([]);
    expect(check!.differs).toBe(false);
    expect(check!.source).toBeNull();
    const got = solvedStatics();
    got.up.forEach((v, k) => expect(near(v, s.asked.up[k]!)).toBe(true));
    expect(near(got.moment, s.asked.moment)).toBe(true);
  });

  it.each([
    ['omitted', ['point'], 'read'],
    ['inverted', ['line'], 'read'],
    ['times-1000', ['line'], 'read'],
    ['span', ['length'], 'read'],
    ['moved-by-the-tool', ['point'], 'read'],
    ['moved-as-written', ['point'], null],
    ['same-resultant-as-written', ['line', 'point'], null],
    ['same-resultant-by-the-tool', ['line', 'point'], 'read'],
    ['cancelling-as-written', ['line'], null],
    ['cancelling-by-the-tool', ['point'], 'read'],
    ['support-fixed-ends', ['supports'], 'read'],
    ['support-beam-for-cantilever', ['supports', 'point'], 'read'],
  ] as const)('%s: the draft differs at %j, and it came in at %s', (id, rows, source) => {
    const s = SCENARIOS.find((x) => x.id === id)!;
    const check = checked(s);
    expect(check!.differs).toBe(true);
    expect(differing(check)).toEqual(rows);
    expect(check!.source).toBe(source);
  });

  it('every injected error is in the table above', () => {
    expect(SCENARIOS.filter((s) => s.injected).length).toBe(12);
  });

  it('a tool told the message and a model that holds other values: the difference came in when it was built', () => {
    const s = SCENARIOS.find((x) => x.id === 'beam-right')!;
    const snapshot = place(s.answer.name, s.answer.input);
    const edited = { ...snapshot, loads: [{ type: 'distributed', data: { id: 1, elementId: 1, qI: -1, qJ: -1 } }] } as unknown as Record<string, unknown>;
    const check = checkRequest(s.request, call(s), edited, 'xy', { selfWeight: false })!;
    expect(differing(check)).toEqual(['line']);
    expect(check.source).toBe('built');
  });

  it('what the reader says the draft holds is what the engine solves, for every answer', () => {
    for (const s of SCENARIOS) {
      emptyPlane();
      const drafted = readDrafted(place(s.answer.name, s.answer.input) as unknown as Record<string, unknown>, 'xy');
      expect(drafted?.kind, s.id).toBe('beam');
      const byHand = staticsOf(drafted as DraftedBeam);
      if (!byHand) { expect(s.id).toBe('support-fixed-ends'); continue; }
      const got = solvedStatics();
      got.up.forEach((v, k) => expect(near(v, byHand.up[k]!), `${s.id} reaction ${k}: ${v} for ${byHand.up[k]}`).toBe(true));
      expect(near(got.moment, byHand.moment), `${s.id} moment ${got.moment} for ${byHand.moment}`).toBe(true);
    }
  });

  it('comparing solves nothing', () => {
    const before = solvesRun();
    for (const s of SCENARIOS) { emptyPlane(); checked(s); }
    expect(solvesRun()).toBe(before);
  });
});

describe('a tool call that says where its point load is, as the tools that take a place do', () => {
  const told = (name: string, input: Record<string, unknown>) => understood({ name, input: { interpretation: 'test', ...input } });
  const points = (name: string, input: Record<string, unknown>) => told(name, input)?.points.map((p) => [p.at, p.value]);

  it.each([
    ['at midspan', 'create_beam', { span: 6, p_mid: -10 }, [[3, -10]]],
    ['at a distance from the left end', 'create_beam', { span: 6, p: -10, p_at: 1.5 }, [[1.5, -10]]],
    ['on the right end, as it always was', 'create_beam', { span: 6, p_tip: -10 }, [[6, -10]]],
    ['the three at once', 'create_beam', { span: 6, p_tip: -1, p_mid: -2, p: -3, p_at: 2 }, [[6, -1], [3, -2], [2, -3]]],
    ['at a distance from the fixed end', 'create_cantilever', { length: 4, p: -5, p_at: 1 }, [[1, -5]]],
    ['with a word on self-weight, which is no load', 'create_beam', { span: 6, q: -10, self_weight: true }, []],
  ] as const)('%s', (_where, name, input, want) => {
    expect(points(name, input)).toEqual(want);
  });

  it.each([
    ['a load with no place', 'create_beam', { span: 6, p: -10 }],
    ['a place off the member', 'create_beam', { span: 6, p: -10, p_at: 7 }],
    ['a place that is no number', 'create_beam', { span: 6, p: -10, p_at: 'mid' }],
    ['a cantilever told a load at midspan, which its tool does not take', 'create_cantilever', { length: 3, p_mid: -5 }],
    ['a value the tools do not take', 'create_beam', { span: 6, p_quarter: -10 }],
  ] as const)('%s is not read as a member: nothing is said of where the difference arose', (_what, name, input) => {
    expect(told(name, input)).toBeNull();
  });

  it('a load asked at midspan and told at midspan agrees with the message; told on the right end, it differs as read', () => {
    const stated = readRequest('Viga simplemente apoyada de 6 m con una carga puntual de 10 kN en el centro')!;
    expect(compareRequest(stated, told('create_beam', { span: 6, p_mid: -10 })!, { selfWeight: false }).differs).toBe(false);
    expect(compareRequest(stated, told('create_beam', { span: 6, p: -10, p_at: 3 })!, { selfWeight: false }).differs).toBe(false);
    expect(differing({ ...compareRequest(stated, told('create_beam', { span: 6, p_tip: -10 })!, { selfWeight: false }), source: null })).toEqual(['point']);
    expect(differing({ ...compareRequest(stated, told('create_beam', { span: 6, p: -10, p_at: 1.5 })!, { selfWeight: false }), source: null })).toEqual(['point']);
  });
});

describe('the words of each row', () => {
  const row = (c: RequestCheck, key: Row['key']) => c.rows.find((r) => r.key === key)!;

  it('10 kN/m asked and 1 kN/m drafted: the row says both, with the words of the message and where to change it', () => {
    const snapshot = place('create_beam', { span: 6, q: -1 });
    const check = checkRequest('Viga simplemente apoyada de 6 m con una carga distribuida de 10 kN/m', { name: 'create_beam', input: { span: 6, q: -1 } }, snapshot as unknown as Record<string, unknown>, 'xy', { selfWeight: false })!;
    const line = row(check, 'line');
    expect(line.state).toBe('differs');
    expect(sideSaid(line.asked)).toBe('10 kN/m downward (direction not written: taken downward)');
    expect(line.from).toBe('10 kN/m');
    expect(sideSaid(line.drafted)).toBe('1 kN/m downward');
    expect(line.where).toEqual({ kind: 'load', id: 1 });
    expect(check.source).toBe('read');
    expect(appliedSaid(check)).toBe('The model applied differs from your message: Distributed load: 1 kN/m downward (your message: 10 kN/m downward).');
  });

  it('what the message does not say is shown as the draft’s choice, not as a difference', () => {
    const snapshot = place('create_beam', { span: 6, q: -10 });
    const check = checkRequest('Viga de 6 m con 10 kN/m', null, snapshot as unknown as Record<string, unknown>, 'xy', { selfWeight: false })!;
    expect(check.differs).toBe(false);
    expect(check.rows.filter((r) => r.state === 'assumed').map((r) => [r.key, sideSaid(r.drafted)])).toEqual([['supports', 'simply supported'], ['selfWeight', 'not included']]);
    expect(appliedSaid(check)).toBe('The model applied holds what your message says: Span: 6 m; Distributed load: 10 kN/m downward.');
  });

  it('a load the message does not ask for differs when it states its loads, and is a choice of the draft when it states none', () => {
    const snapshot = place('create_beam', { span: 6, q: -10 }) as unknown as Record<string, unknown>;
    const stated = checkRequest('Viga simplemente apoyada de 6 m con 50 kN en el centro', null, snapshot, 'xy', { selfWeight: false })!;
    expect(stated.rows.filter((r) => r.state === 'differs').map((r) => [r.key, sideSaid(r.asked), sideSaid(r.drafted)])).toEqual([
      ['line', '', '10 kN/m downward'],
      ['point', '50 kN downward at midspan (direction not written: taken downward)', 'none'],
    ]);
    const bare = checkRequest('Viga simplemente apoyada de 6 m', null, snapshot, 'xy', { selfWeight: false })!;
    expect(bare.differs).toBe(false);
    expect(row(bare, 'line').state).toBe('assumed');
  });

  it('self-weight asked and not switched on differs, and says where it is switched', () => {
    const snapshot = place('create_beam', { span: 6, q: -10 }) as unknown as Record<string, unknown>;
    const check = checkRequest('Viga simplemente apoyada de 6 m con 10 kN/m, con peso propio', null, snapshot, 'xy', { selfWeight: false })!;
    expect(differing(check)).toEqual(['selfWeight']);
    expect(row(check, 'selfWeight').where).toEqual({ kind: 'selfWeight' });
    expect(check.source).toBeNull();
    expect(checkRequest('Viga simplemente apoyada de 6 m con 10 kN/m, con peso propio', null, snapshot, 'xy', { selfWeight: true })!.differs).toBe(false);
    expect(differing(checkRequest('Viga simplemente apoyada de 6 m con 10 kN/m, sin peso propio', null, snapshot, 'xy', { selfWeight: true }))).toEqual(['selfWeight']);
  });

  it('a load over part of the member, and one that varies, are said as such', () => {
    const base = place('create_beam', { span: 6, q: -10 }) as unknown as Record<string, unknown>;
    const withLoad = (data: Record<string, unknown>) => ({ ...base, loads: [{ type: 'distributed', data: { id: 1, elementId: 1, ...data } }] });
    const text = 'Viga simplemente apoyada de 6 m con 10 kN/m';
    const part = checkRequest(text, null, withLoad({ qI: -10, qJ: -10, a: 0, b: 3 }), 'xy', { selfWeight: false })!;
    expect(sideSaid(row(part, 'line').drafted)).toBe('10 kN/m downward only from 0 m to 3 m');
    const varying = checkRequest(text, null, withLoad({ qI: 0, qJ: -20 }), 'xy', { selfWeight: false })!;
    expect(sideSaid(row(varying, 'line').drafted)).toBe('varies along the member');
    expect(part.differs && varying.differs).toBe(true);
  });

  it('a draft that is not one straight horizontal member differs in its structure, and nothing else is said of it', () => {
    const snapshot = place('create_portal_frame', { width: 6, height: 4, q_beam: -10 }) as unknown as Record<string, unknown>;
    const check = checkRequest('Viga simplemente apoyada de 6 m con 10 kN/m', null, snapshot, 'xy', { selfWeight: false })!;
    expect(check.rows.map((r) => [r.key, r.state, sideSaid(r.drafted)])).toEqual([['structure', 'differs', 'not one straight horizontal member']]);
  });
});

describe('nothing is said when the message or the model is not read', () => {
  const beam = () => place('create_beam', { span: 6, q: -10 }) as unknown as Record<string, unknown>;

  it.each([
    '¿Cuál es el momento máximo de una viga simplemente apoyada de 6 m con 10 kN/m?',
    'Agregá 5 kN/m a la viga',
    'Viga simplemente apoyada de 6 m con 10 kN/m en la mitad izquierda',
    'Pórtico de 8 m de luz y 4 m de altura con 20 kN/m',
    'hola',
  ])('%s', (text) => {
    expect(checkRequest(text, null, beam(), 'xy', { selfWeight: false })).toBeNull();
  });

  it.each([
    ['a hinge at a member end', (s: any) => ({ ...s, elements: s.elements.map(([id, e]: [number, any]) => [id, { ...e, releaseJ: { ...e.releaseJ, my: true } }]) })],
    ['a truss member', (s: any) => ({ ...s, elements: s.elements.map(([id, e]: [number, any]) => [id, { ...e, type: 'truss' }]) })],
    ['a spring support', (s: any) => ({ ...s, supports: s.supports.map(([id, x]: [number, any]) => [id, { ...x, type: 'spring', ky: 1000 }]) })],
    ['a roller at an angle', (s: any) => ({ ...s, supports: s.supports.map(([id, x]: [number, any]) => [id, x.type === 'rollerX' ? { ...x, angle: 30 } : x]) })],
    ['a settlement', (s: any) => ({ ...s, supports: s.supports.map(([id, x]: [number, any]) => [id, { ...x, dz: -0.01 }]) })],
    ['a load at an angle', (s: any) => ({ ...s, loads: s.loads.map((l: any) => ({ ...l, data: { ...l.data, angle: 30 } })) })],
    ['a load in global axes', (s: any) => ({ ...s, loads: s.loads.map((l: any) => ({ ...l, data: { ...l.data, isGlobal: true } })) })],
    ['a load of the space model', (s: any) => ({ ...s, loads: [{ type: 'distributed3d', data: { id: 1, elementId: 1, qZI: -10, qZJ: -10, qYI: 0, qYJ: 0 } }] })],
    ['a plate', (s: any) => ({ ...s, quads: [[1, { id: 1, nodes: [1, 2, 2, 1], materialId: 1, thickness: 0.2 }]] })],
    ['a node no member uses', (s: any) => ({ ...s, nodes: [...s.nodes, [9, { id: 9, x: 3, y: 2 }]] })],
    ['two members over the same stretch', (s: any) => ({ ...s, elements: [...s.elements, [2, { ...s.elements[0][1], id: 2 }]] })],
  ])('the model holds %s', (_what, change) => {
    expect(checkRequest('Viga simplemente apoyada de 6 m con 10 kN/m', null, change(beam()), 'xy', { selfWeight: false })).toBeNull();
  });
});

describe('the same beam, drawn either way and in any plane, is read the same and solved the same', () => {
  function drawn(plane: DrawPlane, reversed: boolean, over?: [number, number]): Record<string, unknown> {
    const at = [2, 5] as const;
    emptyPlane(plane);
    const node = (u: number, v: number) => { const p = to3D(plane, u, v, { x: 0, y: 0, z: 0 }); return modelStore.addNode(p.x, p.y, p.z); };
    const a = node(at[0], at[1]), b = node(at[0] + 6, at[1]);
    const member = reversed ? modelStore.addElement(b, a) : modelStore.addElement(a, b);
    modelStore.addSupport(a, 'pinned');
    modelStore.addSupport(b, 'rollerX');
    modelStore.addDistributedLoad(member, -10, -10, undefined, undefined, undefined, over?.[0], over?.[1]);
    return modelStore.snapshot() as unknown as Record<string, unknown>;
  }

  it.each(DRAW_PLANES.flatMap((plane) => [[plane, false], [plane, true]] as const))('plane %s, drawn right to left %s', (plane, reversed) => {
    const snapshot = drawn(plane, reversed);
    const check = checkRequest('Viga simplemente apoyada de 6 m con 10 kN/m', null, snapshot, plane, { selfWeight: false })!;
    expect(differing(check)).toEqual([]);
    expect(check.differs).toBe(false);
    expect(uiStore.drawPlane2D).toBe(plane);
    const got = solvedStatics();
    expect(got.up.map((v) => Math.round(v * 100) / 100)).toEqual([30, 30]);
    expect(near(got.moment, 45)).toBe(true);
  });

  it.each(DRAW_PLANES.flatMap((plane) => [[plane, false], [plane, true]] as const))('plane %s, drawn right to left %s: a load over the left half is read on the left, and the engine puts it there', (plane, reversed) => {
    const drafted = readDrafted(drawn(plane, reversed, reversed ? [3, 6] : [0, 3]), plane) as DraftedBeam;
    expect(drafted.lines.map((l) => [l.from, l.to, l.qFrom, l.qTo])).toEqual([[0, 3, -10, -10]]);
    const got = solvedStatics();
    expect(got.up.map((v) => Math.round(v * 100) / 100)).toEqual([22.5, 7.5]);
  });
});

describe('what counts as the same, and what does not', () => {
  const base = () => place('create_beam', { span: 6, q: -10 }) as unknown as Record<string, unknown>;
  const withLoads = (loads: unknown[]) => ({ ...base(), loads });
  const line = (q: number) => ({ type: 'distributed', data: { id: 1, elementId: 1, qI: q, qJ: q } });
  const said = (c: RequestCheck, key: Row['key']) => c.rows.filter((r) => r.key === key).map((r) => [r.state, sideSaid(r.drafted)]);
  const TEXT = 'Viga simplemente apoyada de 6 m con 10 kN/m';

  it('1000 kgf/m is 9.80665 kN/m: 9.81 drafted is the same, 10 is not', () => {
    const text = 'Viga simplemente apoyada de 6 m con 1000 kgf/m';
    expect(checkRequest(text, null, withLoads([line(-9.81)]), 'xy', { selfWeight: false })!.differs).toBe(false);
    expect(differing(checkRequest(text, null, withLoads([line(-10)]), 'xy', { selfWeight: false }))).toEqual(['line']);
  });

  it('10.5 kN/m for 10 differs, and so does 6.01 m for 6', () => {
    expect(differing(checkRequest(TEXT, null, withLoads([line(-10.5)]), 'xy', { selfWeight: false }))).toEqual(['line']);
    const longer = place('create_beam', { span: 6.01, q: -10 }) as unknown as Record<string, unknown>;
    expect(differing(checkRequest(TEXT, null, longer, 'xy', { selfWeight: false }))).toEqual(['length']);
  });

  it('two loads that add up to what was asked are the same; two that cancel are said to cancel', () => {
    expect(checkRequest(TEXT, null, withLoads([line(-4), { ...line(-6), data: { ...line(-6).data, id: 2 } }]), 'xy', { selfWeight: false })!.differs).toBe(false);
    const cancelled = checkRequest(TEXT, null, withLoads([line(-10), { ...line(10), data: { ...line(10).data, id: 2 } }]), 'xy', { selfWeight: false })!;
    expect(said(cancelled, 'line')).toEqual([['differs', 'loads that cancel each other']]);
  });

  const inCase = (q: number, id: number, caseId: number) => ({ type: 'distributed', data: { id, elementId: 1, qI: q, qJ: q, caseId } });
  const pointIn = (p: number, id: number, caseId: number, a = 3) => ({ type: 'pointOnElement', data: { id, elementId: 1, a, p, caseId } });

  it('loads of different cases are not added up: neither to what was asked nor to nothing', () => {
    const cancelled = checkRequest(TEXT, null, withLoads([inCase(-10, 1, 1), inCase(10, 2, 3)]), 'xy', { selfWeight: false })!;
    expect(said(cancelled, 'line')).toEqual([['same', '10 kN/m downward'], ['differs', '10 kN/m upward']]);
    const split = checkRequest(TEXT, null, withLoads([inCase(-4, 1, 1), inCase(-6, 2, 2)]), 'xy', { selfWeight: false })!;
    expect(said(split, 'line')).toEqual([['differs', '4 kN/m downward'], ['differs', '6 kN/m downward']]);
    expect(checkRequest(TEXT, null, withLoads([inCase(-4, 1, 2), inCase(-6, 2, 2)]), 'xy', { selfWeight: false })!.differs).toBe(false);
    const text = 'Viga simplemente apoyada de 6 m con 50 kN en el centro';
    const points = checkRequest(text, null, withLoads([pointIn(-20, 1, 1), pointIn(-50, 2, 2)]), 'xy', { selfWeight: false })!;
    expect(said(points, 'point')).toEqual([['same', '50 kN downward at midspan'], ['differs', '20 kN downward at midspan']]);
  });

  it('the line load and the point load of a message may be in a case each', () => {
    const text = 'Viga simplemente apoyada de 6 m con 10 kN/m y 50 kN en el centro';
    expect(checkRequest(text, null, withLoads([inCase(-10, 1, 1), pointIn(-50, 2, 2)]), 'xy', { selfWeight: false })!.differs).toBe(false);
  });

  it('a cantilever said to be fixed at its left end is not one fixed at its right end', () => {
    const s = place('create_cantilever', { length: 3, q: -2 }) as any;
    const right = { ...s, supports: s.supports.map(([id, x]: [number, any]) => [id, { ...x, nodeId: 2 }]) };
    for (const text of ['Cantilever of 3 m, fixed at the left end, with 2 kN/m downward', 'Viga empotrada a la izquierda y libre a la derecha de 3 m con 2 kN/m hacia abajo', 'Balanço de 3 m engastado à esquerda com 2 kN/m para baixo']) {
      expect(checkRequest(text, null, s, 'xy', { selfWeight: false })!.differs, text).toBe(false);
      const check = checkRequest(text, null, right, 'xy', { selfWeight: false })!;
      expect(differing(check), text).toEqual(['supports']);
      expect(said(check, 'supports')).toEqual([['differs', 'Fixed at 3 m']]);
      expect(sideSaid(check.rows.find((r) => r.key === 'supports')!.asked)).toBe('Fixed at 0 m');
    }
    for (const text of ['Cantilever of 3 m with 2 kN/m downward', 'A beam cantilevering 3 m from a wall with 2 kN/m']) expect(checkRequest(text, null, right, 'xy', { selfWeight: false })!.differs, text).toBe(false);
  });

  it('a draft of thousands of members and loads is compared at once, and its rows stay few', () => {
    const n = 15000, s = base() as any, element = s.elements[0][1];
    const model = {
      ...s,
      nodes: Array.from({ length: n + 1 }, (_, k) => [k + 1, { id: k + 1, x: 6 * k / n, y: 0 }]),
      elements: Array.from({ length: n }, (_, k) => [k + 1, { ...element, id: k + 1, nodeI: k + 1, nodeJ: k + 2 }]),
      supports: s.supports.map(([id, x]: [number, any]) => [id, { ...x, nodeId: x.nodeId === 1 ? 1 : n + 1 }]),
      loads: Array.from({ length: n }, (_, k) => ({ type: 'distributed', data: { id: k + 1, elementId: k + 1, qI: -10, qJ: -10 } })),
    };
    expect(checkRequest(TEXT, null, model, 'xy', { selfWeight: false })!.differs).toBe(false);
    const points = Array.from({ length: n }, (_, k) => ({ type: 'nodal', data: { id: k + 1, nodeId: k + 1, fx: 0, fz: -1, my: 0 } }));
    const many = checkRequest(TEXT, null, { ...model, loads: [...model.loads, ...points] }, 'xy', { selfWeight: false })!;
    expect(said(many, 'point')).toHaveLength(9);
    expect(said(many, 'point').at(-1)).toEqual(['differs', `and ${n - 8} more`]);
  });

  it('partial loads that overlap are added where they act together', () => {
    const part = (q: number, id: number, a: number, b: number) => ({ type: 'distributed', data: { id, elementId: 1, qI: q, qJ: q, a, b } });
    expect(checkRequest(TEXT, null, withLoads([part(-10, 1, 0, 4), part(-10, 2, 4, 6)]), 'xy', { selfWeight: false })!.differs).toBe(false);
    expect(checkRequest(TEXT, null, withLoads([part(-10, 1, 0, 4), part(-5, 2, 4, 6), part(-5, 3, 4, 6)]), 'xy', { selfWeight: false })!.differs).toBe(false);
    expect(said(checkRequest(TEXT, null, withLoads([part(-10, 1, 0, 4), part(-10, 2, 3, 6)]), 'xy', { selfWeight: false })!, 'line')).toEqual([['differs', 'varies along the member']]);
    const ramps = [{ type: 'distributed', data: { id: 1, elementId: 1, qI: -10, qJ: 0 } }, { type: 'distributed', data: { id: 2, elementId: 1, qI: 0, qJ: -10 } }];
    expect(checkRequest(TEXT, null, withLoads(ramps), 'xy', { selfWeight: false })!.differs).toBe(false);
  });

  it('a horizontal force, a moment and a temperature are loads the message does not ask for', () => {
    const others = [line(-10), { type: 'nodal', data: { id: 2, nodeId: 2, fx: 5, fz: 0, my: 0 } }, { type: 'nodal', data: { id: 3, nodeId: 2, fx: 0, fz: 0, my: 7 } }, { type: 'thermal', data: { id: 4, elementId: 1, dtUniform: 20, dtGradient: 0 } }];
    const check = checkRequest(TEXT, null, withLoads(others), 'xy', { selfWeight: false })!;
    expect(said(check, 'other')).toEqual([['differs', '3 that are not vertical forces (horizontal, moment or temperature)']]);
    expect(differing(check)).toEqual(['other']);
  });

  it('a roller that only holds along the member is not the roller of a simply supported beam', () => {
    const snapshot = place('create_beam', { span: 6, q: -10, support_right: 'rollerZ' }) as unknown as Record<string, unknown>;
    const check = checkRequest(TEXT, null, snapshot, 'xy', { selfWeight: false })!;
    expect(said(check, 'supports')).toEqual([['differs', 'Pinned at 0 m, Roller that holds only along the member at 6 m']]);
  });

  it('two pins are not a simply supported beam, and a support off the end is not either', () => {
    const pins = place('create_beam', { span: 6, q: -10, support_right: 'pinned' }) as unknown as Record<string, unknown>;
    expect(differing(checkRequest(TEXT, null, pins, 'xy', { selfWeight: false }))).toEqual(['supports']);
    const s = base() as any;
    const overhang = { ...s, nodes: [...s.nodes, [3, { id: 3, x: 8, y: 0 }]], elements: [...s.elements, [2, { ...s.elements[0][1], id: 2, nodeI: 2, nodeJ: 3 }]], loads: [line(-10), { type: 'distributed', data: { id: 2, elementId: 2, qI: -10, qJ: -10 } }] };
    expect(differing(checkRequest(TEXT, null, overhang, 'xy', { selfWeight: false }))).toEqual(['supports', 'length']);
  });

  it('a cantilever fixed at its right end has its tip at the left', () => {
    const s = place('create_cantilever', { length: 3, p_tip: -5 }) as any;
    const fixedRight = { ...s, supports: s.supports.map(([id, x]: [number, any]) => [id, { ...x, nodeId: 2 }]), loads: [{ type: 'nodal', data: { id: 1, nodeId: 1, fx: 0, fz: -5, my: 0 } }] };
    const check = checkRequest('Voladizo de 3 m con 5 kN en la punta', null, fixedRight, 'xy', { selfWeight: false })!;
    expect(check.differs).toBe(false);
    expect(said(check, 'point')).toEqual([['same', '5 kN downward at the tip']]);
    const atTheRoot = { ...fixedRight, loads: [{ type: 'nodal', data: { id: 1, nodeId: 2, fx: 0, fz: -5, my: 0 } }] };
    expect(said(checkRequest('Voladizo de 3 m con 5 kN en la punta', null, atTheRoot, 'xy', { selfWeight: false })!, 'point')).toEqual([['differs', '5 kN downward 3 m from the left end (on a support)']]);
  });

  it('a point load on a member, at its distance from the end it was drawn from, is read where it is', () => {
    const s = base() as any;
    const reversed = { ...s, elements: s.elements.map(([id, e]: [number, any]) => [id, { ...e, nodeI: e.nodeJ, nodeJ: e.nodeI }]) };
    const at = (model: Record<string, unknown>, a: number) => ({ ...model, loads: [{ type: 'pointOnElement', data: { id: 1, elementId: 1, a, p: -50 } }] });
    const text = 'Viga simplemente apoyada de 6 m con 50 kN en el centro';
    expect(checkRequest(text, null, at(s, 3), 'xy', { selfWeight: false })!.differs).toBe(false);
    expect(said(checkRequest(text, null, at(s, 1), 'xy', { selfWeight: false })!, 'point')).toEqual([['differs', '50 kN downward 1 m from the left end']]);
    expect(said(checkRequest(text, null, at(reversed, 1), 'xy', { selfWeight: false })!, 'point')).toEqual([['differs', '50 kN downward 5 m from the left end']]);
  });
});
