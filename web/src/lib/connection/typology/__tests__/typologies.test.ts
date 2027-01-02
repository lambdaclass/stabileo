/**
 * Every typology against a hand calculation. IPE 360 beam (d 360, bf 170, tf 12,7, tw 8, F-24),
 * HEB 240 column (d 240, bf 240, tf 17, tw 10, r 21), A325 Ø20 bolts: φ·Fnv·Ab = 0,75·330·3,1416/10
 * = 77,75 kN, φ·Fnt·Ab = 146,08 kN; fillets E70 (FEXX 480): 17,28 kN per cm² of throat area.
 */
import { describe, it, expect } from 'vitest';
import { defaultParams, designTypology, proposeTypology, sizeTypology, type JointMember, type TypologyContext } from '../index';
import { holeOf } from '../shared';

const IPE360 = { name: 'IPE 360', shape: 'I', d: 360, bf: 170, tf: 12.7, tw: 8, r: 18, A: 7270, Fy: 240, Fu: 370 };
const HEB240 = { name: 'HEB 240', shape: 'H', d: 240, bf: 240, tf: 17, tw: 10, r: 21, A: 10600, Fy: 240, Fu: 370 };
const M = (o: Partial<JointMember> & Pick<JointMember, 'id' | 'kind'>): JointMember => ({ dir: { x: 1, y: 0, z: 0 }, inclination: 0, section: IPE360, N: 0, V: 0, M: 0, released: false, ...o });
const ctx = (members: JointMember[], support: TypologyContext['support'] = null): TypologyContext => ({ nodeId: 1, origin: { x: 0, y: 0, z: 3 }, members, support });
const P = { plateT: 10, boltD: 20, boltGrade: 'A325' as const, rows: 3, weldLeg: 6 };
const get = (d: ReturnType<typeof designTypology>, label: string) => d.checks.find((c) => c.labelKey === label)!;

describe('shear tab', () => {
  // V = 100 kN, three bolts at 60 mm, 35 mm ends: plate 190 × 10.
  const d = designTypology('shearTab', ctx([M({ id: 1, kind: 'beam', V: 100, released: true }), M({ id: 2, kind: 'column', section: HEB240, dir: { x: 0, y: 0, z: -1 }, inclination: -90 })]), P, 1);
  it('bolts, bearing on the web, plate shear and block shear by hand', () => {
    expect(get(d, 'joint.typ.check.boltShear').capacity).toBeCloseTo(77.75, 1);
    // Web 8 mm, J.3.10 with tear-out, holes 22 mm: end bolt Lc = 35 − 11 = 24, 1,2·24·8·370 = 85,25 kN (< 2,4·20·8·370 = 142,08);
    // interior Lc = 60 − 22 = 38, 134,98 kN; 0,75·(85,25 + 2·134,98)/3 = 88,80 kN per bolt (106,56 without tear-out).
    expect(get(d, 'joint.typ.check.bearing').capacity).toBeCloseTo(88.8, 1);
    expect(get(d, 'joint.typ.check.plateShear').capacity).toBeCloseTo(206.46, 1); // rupture, Anv = (190 − 66)·10
    expect(get(d, 'joint.typ.check.blockShear').capacity).toBeCloseTo(233.1, 1);
    expect(get(d, 'joint.typ.check.weld').capacity).toBeCloseTo(17.28 * (4.2426 * 190 * 2) / 100, 0);
    expect(d.state).toBe('designed');
  });
});

describe('standard holes, Tabla J.3.3', () => {
  it('are d + 2 mm up to Ø22 and d + 3 mm from Ø24', () => {
    expect([holeOf(16), holeOf(20), holeOf(22), holeOf(24), holeOf(27)]).toEqual([18, 22, 24, 27, 30]);
  });
});

describe('end plate', () => {
  // M = 100 kN·m: Ff = 100/0,3473 = 287,9 kN on two bolts: 144,0 kN each. Plate 20 mm, g 90,
  // bp 190: b' = 31, a' = 60, tc = √(4·146080·31/(0,9·95·370)) = 23,93 mm; with t = 20 the bolt
  // takes 146,08·(20/23,93)²·(1 + 0,768·0,370) = 131,1 kN: prying governs.
  const members = [M({ id: 1, kind: 'beam', M: 100, V: 50 }), M({ id: 2, kind: 'column', section: HEB240, dir: { x: 0, y: 0, z: -1 }, inclination: -90 })];
  const d = designTypology('endPlate', ctx(members), { ...P, plateT: 20, rows: 1, weldLeg: 8 }, 1);
  it('carries the flange force on the tension bolts, with prying', () => {
    expect(get(d, 'joint.typ.check.boltTensionShear').demand).toBeCloseTo(143.97, 1);
    expect(get(d, 'joint.typ.check.prying').capacity).toBeCloseTo(131.1, 0);
    expect(d.state).toBe('exceeded');
  });
  it('checks the column: flange bending, web yielding and the panel', () => {
    expect(get(d, 'joint.typ.check.flangeBending').capacity).toBeCloseTo(390.15, 1);
    expect(get(d, 'joint.typ.check.panelZone').capacity).toBeCloseTo(311.04, 1);
  });
  it('is sized until it holds: a thicker plate', () => {
    const s = sizeTypology('endPlate', ctx(members), 1, { plateT: 20, rows: 1, weldLeg: 8, boltD: 20 });
    expect(s.state).toBe('designed');
    expect(s.params.plateT).toBeGreaterThan(20);
  });
});

describe('base plate', () => {
  // HEB 240 on 340 × 340 × 20, 800 kN: l = n = 74, t = 74·√(2·800000/(0,9·240·115600)) = 18,73 mm.
  const d = designTypology('basePinned', ctx([M({ id: 1, kind: 'column', section: HEB240, dir: { x: 0, y: 0, z: 1 }, inclination: 90, N: -800, V: 30 })], 'pinned'), { ...P, plateT: 20 }, 1);
  it('bears on the concrete and bends the plate', () => {
    expect(get(d, 'joint.typ.check.base.plate').demand).toBeCloseTo(18.73, 1);
    expect(get(d, 'joint.typ.check.base.bearing').demand).toBeCloseTo(800000 / (340 * 340), 3);
    expect(get(d, 'joint.typ.check.base.anchorShear').capacity).toBeCloseTo(34.87, 1);
  });
});

describe('splice', () => {
  // 80 kN·m: Ff = 230,3 kN on four bolts per flange side: 57,6 kN; plate 170 × 12 with two holes:
  // An = 15,12 cm² < 0,85·20,4 → φRn = 0,75·370·15,12/10 = 419,6 kN.
  const d = designTypology('splice', ctx([M({ id: 1, kind: 'beam', M: 80, V: 40 }), M({ id: 2, kind: 'beam', dir: { x: -1, y: 0, z: 0 }, M: 80, V: 40 })]), { ...P, plateT: 12, rows: 2 }, 1);
  it('carries the flange force across the cut', () => {
    expect(get(d, 'joint.typ.check.boltShear').demand).toBeCloseTo(57.59, 1);
    expect(get(d, 'joint.typ.check.plateTension').capacity).toBeCloseTo(419.6, 1);
    expect(get(d, 'joint.typ.check.webBolts').capacity).toBeCloseTo(155.5, 1);
  });
});

describe('gusset', () => {
  // 200 kN, three bolts at 60: L = 120, lw = 2·120·tan 30° + 70 = 208,6 mm; yielding 0,9·240·20,86 = 450,5 kN.
  const d = designTypology('gusset', ctx([M({ id: 3, kind: 'brace', section: null, dir: { x: 0.707, y: 0, z: 0.707 }, inclination: 45, N: 200 })]), P, 3);
  it('spreads the brace force over the Whitmore width', () => {
    expect(get(d, 'joint.typ.check.whitmore').capacity).toBeCloseTo(450.5, 1);
    expect(get(d, 'joint.typ.check.boltShear').demand).toBeCloseTo(66.67, 1);
  });
  it('under NBR 8800 takes 45 kN at least, but for a tie of round bar (6.1.5.2)', () => {
    const demand = (shape: string) => get(designTypology('gusset', { ...ctx([M({ id: 3, kind: 'brace', section: { ...IPE360, shape }, dir: { x: 0.707, y: 0, z: 0.707 }, inclination: 45, N: 9 })]), code: 'nbr8800' }, P, 3), 'joint.typ.check.boltShear').demand;
    expect(demand('CHS')).toBeCloseTo(15, 6);
    expect(demand('round')).toBeCloseTo(3, 6);
  });
});

describe('the proposal', () => {
  const col = M({ id: 2, kind: 'column', section: HEB240, dir: { x: 0, y: 0, z: -1 }, inclination: -90 });
  it('reads the roles at the joint', () => {
    expect(proposeTypology([col], 'fixed').kind).toBe('baseFixed');
    expect(proposeTypology([col], 'pinned').kind).toBe('basePinned');
    expect(proposeTypology([M({ id: 1, kind: 'beam' }), col], null).kind).toBe('endPlate');
    expect(proposeTypology([M({ id: 1, kind: 'beam', released: true }), col], null).kind).toBe('shearTab');
    expect(proposeTypology([M({ id: 1, kind: 'beam', inclination: 10 }), col], null).kind).toBe('knee');
    expect(proposeTypology([M({ id: 1, kind: 'beam', inclination: -10, dir: { x: 0.98, y: 0, z: -0.17 } }), M({ id: 4, kind: 'beam', inclination: -10, dir: { x: -0.98, y: 0, z: -0.17 } })], null).kind).toBe('apex');
    expect(proposeTypology([M({ id: 1, kind: 'beam' }), M({ id: 4, kind: 'beam', dir: { x: -1, y: 0, z: 0 } })], null).kind).toBe('splice');
    expect(proposeTypology([M({ id: 3, kind: 'brace' }), col], null).kind).toBe('gusset');
    // A lattice of angles: a gusset, on its most loaded member.
    const L = { name: '2L100', shape: 'L', d: 100, bf: 100, tf: 10, tw: 10, A: 1900, Fy: 240, Fu: 370 };
    const lat = proposeTypology([M({ id: 5, kind: 'beam', section: L, N: 20 }), M({ id: 6, kind: 'beam', section: L, N: -180, dir: { x: 0, y: 0, z: -1 } })], null);
    expect(lat).toEqual({ kind: 'gusset', mainId: 6 });
  });
  it('a knee checks the column like an end plate, an apex does not', () => {
    const knee = designTypology('knee', ctx([M({ id: 1, kind: 'beam', inclination: 10, M: 60, V: 30 }), col]), { ...P, plateT: 20, rows: 1 }, 1);
    expect(knee.checks.some((c) => c.labelKey === 'joint.typ.check.panelZone')).toBe(true);
    const apex = designTypology('apex', ctx([M({ id: 1, kind: 'beam', inclination: -10, M: 60 }), M({ id: 4, kind: 'beam', inclination: -10, M: 60 })]), { ...P, plateT: 20, rows: 1 }, 1);
    expect(apex.checks.some((c) => c.labelKey === 'joint.typ.check.panelZone')).toBe(false);
    expect(apex.parts.filter((p) => p.kind === 'plate')).toHaveLength(2);
  });
});

describe('weak-axis moment (#532)', () => {
  const below = M({ id: 2, kind: 'column', section: HEB240, dir: { x: 0, y: 0, z: -1 }, inclination: -90 });
  const above = M({ id: 3, kind: 'column', section: HEB240, dir: { x: 0, y: 0, z: 1 }, inclination: 90 });
  const through = [{ ...below, Mw: 40, M: 10 }, { ...above, Mw: 40, M: 10 }];
  const plate = { ...P, plateT: 20, rows: 1, weldLeg: 8 };
  it('a beam end with a weak-axis moment leaves the joint unresolved instead of designing it without', () => {
    const d = designTypology('endPlate', ctx([M({ id: 1, kind: 'beam', M: 100, V: 50, Mw: 5 }), ...through]), plate, 1);
    expect(d.state).toBe('unresolved');
    expect(d.unresolvedKey).toBe('joint.typ.unresolved.weakAxisMoment');
    const tab = designTypology('shearTab', ctx([M({ id: 1, kind: 'beam', V: 100, released: true, Mw: 0.5 }), ...through]), P, 1);
    expect(tab.unresolvedKey).toBe('joint.typ.unresolved.weakAxisMoment');
  });
  it('a fixed base with a weak-axis column moment is unresolved', () => {
    const d = designTypology('baseFixed', ctx([M({ id: 1, kind: 'column', section: HEB240, dir: { x: 0, y: 0, z: 1 }, inclination: 90, N: -800, V: 30, M: 50, Mw: 20 })], 'fixed'), { ...P, plateT: 20 }, 1);
    expect(d.unresolvedKey).toBe('joint.typ.unresolved.weakAxisMoment');
  });
  it('a column ending at the joint (knee) or the other column of a splice counts', () => {
    const knee = designTypology('knee', ctx([M({ id: 1, kind: 'beam', M: 100, V: 50 }), { ...below, Mw: 5, M: 100 }]), plate, 1);
    expect(knee.unresolvedKey).toBe('joint.typ.unresolved.weakAxisMoment');
    const kinked = { ...above, dir: { x: Math.sin(Math.PI / 90), y: 0, z: Math.cos(Math.PI / 90) }, Mw: 40, M: 10 };
    const cranked = designTypology('endPlate', ctx([M({ id: 1, kind: 'beam', M: 100, V: 50 }), { ...below, Mw: 40, M: 10 }, kinked]), plate, 1);
    expect(cranked.unresolvedKey).toBe('joint.typ.unresolved.weakAxisMoment');
    const splice = designTypology('splice', ctx([{ ...below, M: 50 }, { ...above, M: 50, Mw: 5 }]), plate, 2);
    expect(splice.unresolvedKey).toBe('joint.typ.unresolved.weakAxisMoment');
  });
  it('a column continuing through the joint does not count; a beam weak moment below 0,01 kN·m does not either', () => {
    const tab = designTypology('shearTab', ctx([M({ id: 1, kind: 'beam', V: 100, released: true }), ...through]), P, 1);
    expect(tab.state).toBe('designed');
    const end = (Mw: number) => designTypology('endPlate', ctx([M({ id: 1, kind: 'beam', M: 100, V: 50, Mw }), ...through]), plate, 1);
    expect(end(0.009).unresolvedKey).not.toBe('joint.typ.unresolved.weakAxisMoment');
    expect(end(0.9).unresolvedKey).toBe('joint.typ.unresolved.weakAxisMoment');
  });
});

describe('the typologies under NBR 8800:2024', () => {
  const nbr = (members: JointMember[], extra: Partial<TypologyContext> = {}) => ({ ...ctx(members), ...extra, code: 'nbr8800' as const });
  const column = M({ id: 2, kind: 'column', section: HEB240, dir: { x: 0, y: 0, z: 1 }, inclination: 90, N: -300 });

  it('every row names a clause of the code, in each typology', () => {
    const cases = [
      sizeTypology('shearTab', nbr([M({ id: 1, kind: 'beam', V: 100, released: true }), column]), 1),
      sizeTypology('endPlate', nbr([M({ id: 1, kind: 'beam', M: 80, V: 60 }), column]), 1),
      sizeTypology('splice', nbr([M({ id: 1, kind: 'beam', M: 60, V: 60, N: 60 }), M({ id: 2, kind: 'beam', dir: { x: -1, y: 0, z: 0 } })]), 1),
      sizeTypology('gusset', nbr([M({ id: 3, kind: 'brace', section: null, dir: { x: 0.707, y: 0, z: 0.707 }, N: 90 })]), 3),
      sizeTypology('baseFixed', nbr([{ ...column, id: 1, M: 60, V: 40 }], { support: 'fixed', concreteFc: 25 }), 1),
    ];
    for (const d of cases) {
      expect(d.state, d.kind).toBe('designed');
      for (const c of d.checks) expect(c.key, d.kind).toMatch(/^(5\.7|6\.|Tabela|geom)/);
    }
  });

  it('a small force is raised to 45 kN and says so', () => {
    const d = designTypology('shearTab', nbr([M({ id: 1, kind: 'beam', V: 10, released: true }), column]), { ...defaultParams('shearTab') }, 1);
    expect(d.checks[0]!.demand).toBeCloseTo(45 / 2, 9);
    expect(d.assumptions).toEqual(['joint.typ.assume.minimumForce']);
  });
});

describe('the weld of a column to its plate', () => {
  const column = (shape: string, over: Partial<JointMember> = {}) => M({ id: 1, kind: 'column', section: { ...HEB240, shape }, dir: { x: 0, y: 0, z: 1 }, inclination: 90, N: -800, V: 20, M: 140, ...over });
  const held = { ...P, plateT: 50, plateN: 600, plateB: 500, anchors: 4, anchorD: 24, weldLeg: 8 };
  const base = (kind: 'baseFixed' | 'basePinned', m: JointMember, p: Partial<typeof held> = {}) => designTypology(kind, { ...ctx([m], kind === 'baseFixed' ? 'fixed' : 'pinned'), concreteFc: 30 }, { ...held, ...p }, 1);
  it('takes the moment at the tip of its flanges, not shared by the whole weld', () => {
    // HEB 240: 480 + 460 + 412 = 1352 mm of weld and 480·120² + 460·103² + 206³/6 = 13,249·10⁶ mm³.
    // 140000·120/13,249·10⁶ = 1,2680 kN/mm beside 20/1352 of shear: 1714 kN, and 8 mm hold 0,977 kN/mm.
    const d = base('baseFixed', column('H')), weld = get(d, 'joint.typ.check.weld');
    expect(weld.demand).toBeCloseTo(1352 * Math.hypot((140000 * 120) / 13.24949e6, 20 / 1352), 0);
    expect(weld.ratio).toBeGreaterThan(1.29);
  });
  it('with the fillet that held while the moment was shared, the base does not pass', () => {
    const shared = Math.hypot(20, 140 / 0.24) / (0.977 * 892);
    expect(shared).toBeLessThan(0.7);
    const d = base('baseFixed', column('H'));
    expect(d.checks.filter((c) => c.ratio > 1).map((c) => c.labelKey)).toEqual(['joint.typ.check.weld']);
    expect(d.state).toBe('exceeded');
    // J.2.1 takes 1,2 − 0,002·1352/w of a weld longer than 100 legs: 10 mm hold 1,135 kN/mm and 11 mm, 1,282.
    expect([10, 11].map((weldLeg) => base('baseFixed', column('H'), { weldLeg }).state)).toEqual(['exceeded', 'designed']);
    expect(get(base('baseFixed', column('H'), { weldLeg: 11 }), 'joint.typ.check.weld').ratio).toBeCloseTo(1.2681 / 1.2817, 2);
  });
  it('of a pinned base takes the pull and the shear over its whole length', () => {
    const weld = get(base('basePinned', column('H', { N: 150, V: 80 })), 'joint.typ.check.weld');
    expect(weld.demand).toBeCloseTo(Math.hypot(150, 80), 6);
  });
});
