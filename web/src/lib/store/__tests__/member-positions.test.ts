import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { levelRise, placeMembers, syncMemberPositions } from '../member-positions';
import { seatMembers } from '../member-seats';
import { flushDefinedLoadsSync } from '../defined-loads';
import { createPlate, setPlateProperties } from '../physical-plates';
import { reflection, rotation } from '../../model/edit/affine';
import { carriedPlace } from '../../model/edit/transform-fields';
import { mergeCollinear } from '../../model/edit/merge-collinear';
import { BEAM_LEVELS } from '../../model/element-3d-metadata';

beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); });

const rect = (b: number, h: number) => modelStore.addSection({ name: `${b}×${h}`, a: b * h, iy: b * h ** 3 / 12, iz: h * b ** 3 / 12, j: 0.002, b, h, shape: 'rect' } as never);

/** A 5 × 4 m floor, its slab 15 cm thick on the nodes' level, 20 × 50 beams on 30 × 30 columns. Beams 0 and 2 run along X. */
function floor() {
  const concrete = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 } as never), col = rect(0.3, 0.3), bm = rect(0.2, 0.5);
  const xy: Array<[number, number]> = [[0, 0], [5, 0], [5, 4], [0, 4]];
  const base = xy.map(([x, y]) => modelStore.addNode(x, y, 0)), top = xy.map(([x, y]) => modelStore.addNode(x, y, 3));
  const member = (i: number, j: number, section: number) => { const e = modelStore.addElement(i, j, 'frame'); modelStore.updateElement(e, { sectionId: section, materialId: concrete }); return e; };
  const columns = base.map((b, k) => { modelStore.addSupport(b, 'fixed3d'); return member(b, top[k]!, col); });
  const beams = top.map((n, k) => member(n, top[(k + 1) % 4]!, bm));
  const plate = (createPlate({ outline: top, materialId: concrete, thickness: 0.15 }) as { id: number }).id;
  return { base, top, columns, beams, plate, concrete, col, bm, member };
}
const at = (id: number, end: 'i' | 'j' = 'i') => { const o = modelStore.elements.get(id)!.offset?.[end]; return [o?.x ?? 0, o?.y ?? 0, o?.z ?? 0]; };
const near = (got: number[], want: number[]) => want.forEach((w, k) => expect(got[k], `component ${k} of ${got.join(', ')}`).toBeCloseTo(w, 9));
const BACK = [0, 1, 0] as const, FRONT = [0, -1, 0] as const;

describe('a beam at a height of the slab over it', () => {
  it('has its top flush with the slab, hangs under it, is upturned or is centred on it', () => {
    const { beams } = floor();
    for (const [level, z] of [['flush', 0.075 - 0.25], ['under', -0.075 - 0.25], ['upturned', -0.075 + 0.25], ['centred', 0]] as const) {
      placeMembers([beams[0]!], { level });
      near(at(beams[0]!), [0, 0, z]);
      near(at(beams[0]!, 'j'), [0, 0, z]);
    }
  });

  it('counts a section from its own centroid, which a T does not have at mid-depth', () => {
    const t = { above: 0.18, below: 0.42 }, slab = { top: 0.05, soffit: -0.1 };
    expect(BEAM_LEVELS.map((l) => levelRise(l, t, slab))).toEqual([0.05 - 0.18, -0.1 - 0.18, expect.closeTo(-0.1 + 0.42, 12), expect.closeTo(-0.025, 12)]);
  });

  it('follows the slab and the section when they change, within the step that changed them', () => {
    const { beams, plate } = floor(), beam = beams[0]!;
    placeMembers([beam], { level: 'under' });
    historyStore.clear();
    setPlateProperties(plate, { thickness: 0.25 });
    flushDefinedLoadsSync();
    near(at(beam), [0, 0, -0.125 - 0.25]);
    modelStore.updateElement(beam, { sectionId: rect(0.2, 0.7) });
    flushDefinedLoadsSync();
    near(at(beam), [0, 0, -0.125 - 0.35]);
    const version = modelStore.modelVersion;
    expect(syncMemberPositions()).toBe(0);
    expect(modelStore.modelVersion).toBe(version);
  });

  it('with a section at each end, stands at its height at both', () => {
    const { beams } = floor(), beam = beams[0]!;
    modelStore.updateElement(beam, { variableSection: { sectionJ: rect(0.2, 0.9) } } as never);
    for (const [level, i, j] of [['flush', 0.075 - 0.25, 0.075 - 0.45], ['under', -0.075 - 0.25, -0.075 - 0.45], ['upturned', -0.075 + 0.25, -0.075 + 0.45], ['centred', 0, 0]] as const) {
      placeMembers([beam], { level });
      near(at(beam), [0, 0, i]);
      near(at(beam, 'j'), [0, 0, j]);
    }
  });

  it('inclined afterwards stays where it was, and follows the slab again once level', () => {
    const { beams, top, plate } = floor(), beam = beams[0]!;
    placeMembers([beam], { level: 'under' });
    modelStore.updateNode(top[1]!, 5, 0, 3.5);
    flushDefinedLoadsSync();
    near(at(beam), [0, 0, -0.325]);
    setPlateProperties(plate, { thickness: 0.25 });
    flushDefinedLoadsSync();
    near(at(beam), [0, 0, -0.325]);
    modelStore.updateNode(top[1]!, 5, 0, 3);
    flushDefinedLoadsSync();
    near(at(beam), [0, 0, -0.125 - 0.25]);
  });

  it('with no slab over it is measured from its nodes', () => {
    const { beams, member, bm } = floor();
    const a = modelStore.addNode(10, 0, 3), b = modelStore.addNode(14, 0, 3), alone = member(a, b, bm);
    placeMembers([alone], { level: 'flush' });
    near(at(alone), [0, 0, -0.25]);
    near(at(beams[0]!), [0, 0, 0]);
  });
});

describe('a beam kept to a face of its columns', () => {
  it('moves until both faces line up, on either side, and both choices hold together', () => {
    const { beams } = floor(), beam = beams[0]!;
    placeMembers([beam], { face: BACK });
    near(at(beam), [0, 0.05, 0]);
    placeMembers([beam], { face: FRONT, level: 'flush' });
    near(at(beam), [0, -0.05, 0.075 - 0.25]);
    placeMembers([beam], { face: null });
    near(at(beam), [0, 0, 0.075 - 0.25]);
    placeMembers([beam], { level: null });
    expect(modelStore.elements.get(beam)).not.toHaveProperty('offset.i');
    expect(modelStore.elements.get(beam)!.place).toBeUndefined();
  });

  it('reads the column where it stands: moved off its axis, turned, or wider at one end', () => {
    const { beams, columns, col } = floor(), beam = beams[0]!;
    modelStore.setElementOffset(columns[0]!, { frame: 'global', i: { x: 0, y: 0.1, z: 0 }, j: { x: 0, y: 0.1, z: 0 } });
    placeMembers([beam], { face: BACK });
    near(at(beam, 'i'), [0, 0.15, 0]);
    near(at(beam, 'j'), [0, 0.05, 0]);
    modelStore.updateElement(columns[1]!, { sectionId: rect(0.3, 0.8) });
    flushDefinedLoadsSync();
    const wide = at(beam, 'j')[1]!;
    modelStore.updateElement(columns[1]!, { rollAngle: 90 });
    flushDefinedLoadsSync();
    const turned = at(beam, 'j')[1]!;
    expect([wide, turned].sort((a, b) => a - b)).toEqual([expect.closeTo(0.05, 9), expect.closeTo(0.3, 9)]);
    expect(col).toBeGreaterThan(0);
  });

  it('lines up with the column under it, not with a narrower one over it', () => {
    const { beams, top, member } = floor();
    member(top[0]!, modelStore.addNode(0, 0, 6), rect(0.5, 0.5));
    placeMembers([beams[0]!], { face: BACK });
    near(at(beams[0]!), [0, 0.05, 0]);
  });

  it('runs straight between columns, past the nodes where it meets other beams', () => {
    const { top, columns, member, bm, beams } = floor();
    modelStore.removeElement(beams[0]!);
    const third = modelStore.addNode(2, 0, 3), first = member(top[0]!, third, bm), second = member(third, top[1]!, bm);
    modelStore.updateElement(columns[1]!, { sectionId: rect(0.5, 0.5) });
    placeMembers([first, second], { face: BACK });
    near(at(first, 'i'), [0, 0.05, 0]);
    near(at(first, 'j'), [0, 0.05 + 0.1 * 2 / 5, 0]);
    near(at(second, 'i'), [0, 0.05 + 0.1 * 2 / 5, 0]);
    near(at(second, 'j'), [0, 0.15, 0]);
  });

  it('with no column on its line stays on its axis', () => {
    const { member, bm } = floor(), alone = member(modelStore.addNode(1, 1, 3), modelStore.addNode(4, 1, 3), bm);
    placeMembers([alone], { face: BACK });
    near(at(alone), [0, 0, 0]);
    expect(modelStore.elements.get(alone)!.place).toEqual({ face: [0, 1, 0] });
  });
});

describe('what places a beam', () => {
  it('is one undo step, and gives way to an offset typed by hand, to a seat and to its nodes', () => {
    const { beams } = floor(), beam = beams[0]!;
    historyStore.clear();
    placeMembers(beams, { level: 'under' });
    expect(beams.map((b) => at(b)[2])).toEqual(beams.map(() => expect.closeTo(-0.325, 9)));
    historyStore.undo();
    expect(beams.map((b) => modelStore.elements.get(b)!.offset)).toEqual(beams.map(() => undefined));
    historyStore.redo();
    modelStore.setElementOffset(beam, { frame: 'global', i: { x: 0, y: 0, z: -0.1 }, j: { x: 0, y: 0, z: -0.1 } });
    flushDefinedLoadsSync();
    near(at(beam), [0, 0, -0.1]);
    expect(modelStore.elements.get(beam)!.place).toBeUndefined();
    placeMembers([beam], { level: 'flush' });
    seatMembers([beam], [0, 0, 1]);
    expect(modelStore.elements.get(beam)!.place).toBeUndefined();
    placeMembers([beam], { level: 'flush' });
    expect(modelStore.elements.get(beam)!.seat).toBeUndefined();
  });

  it('leaves columns and inclined members alone', () => {
    const { columns, base, top, member, bm } = floor(), brace = member(base[0]!, top[1]!, bm);
    placeMembers([columns[0]!, brace], { level: 'flush', face: BACK });
    for (const id of [columns[0]!, brace]) expect(modelStore.elements.get(id)!.place).toBeUndefined();
  });

  it('puts what rests on the beam where the beam went', () => {
    const { beams, member } = floor();
    const a = modelStore.addNode(2, 0, 3), b = modelStore.addNode(2, 4, 3);
    for (const [beam, n] of [[beams[0]!, a], [beams[2]!, b]] as const) {
      const e = modelStore.elements.get(beam)!, far = e.nodeJ;
      modelStore.updateElement(beam, { nodeJ: n });
      placeMembers([beam, member(n, far, e.sectionId)], { level: 'under' });
    }
    const joist = member(a, b, rect(0.1, 0.2));
    seatMembers([joist], [0, 0, 1]);
    near(at(joist), [0, 0, -0.325 + 0.25 + 0.1]);
    placeMembers([...modelStore.elements.values()].filter((e) => e.place).map((e) => e.id), { level: 'centred' });
    near(at(joist), [0, 0, 0.25 + 0.1]);
  });

  it('is kept when the model is saved, turned or joined, and dropped when up is no longer up', () => {
    const { beams } = floor();
    placeMembers([beams[0]!], { level: 'flush', face: BACK });
    const saved = JSON.parse(JSON.stringify(modelStore.snapshot()));
    modelStore.clear();
    modelStore.restore(saved);
    expect(modelStore.elements.get(beams[0]!)!.place).toEqual({ level: 'flush', face: [0, 1, 0] });
    const place = { level: 'flush' as const, face: [0, 1, 0] as [number, number, number] };
    const turned = carriedPlace(rotation([0, 0, 0], [0, 0, 1], 90), place)!;
    expect(turned.level).toBe('flush');
    near(turned.face!, [-1, 0, 0]);
    near(carriedPlace(reflection([0, 0, 0], [0, 1, 0]), place)!.face!, [0, -1, 0]);
    expect(carriedPlace(rotation([0, 0, 0], [1, 0, 0], 90), place)).toBeUndefined();
    expect(carriedPlace(reflection([0, 0, 0], [0, 0, 1]), place)).toBeUndefined();
  });

  it('two stretches placed alike join into one, and placed apart do not', () => {
    for (const same of [true, false]) {
      modelStore.clear();
      const { top, beams, member, bm } = floor(), mid = modelStore.addNode(2.5, 0, 3);
      modelStore.removeElement(beams[0]!);
      const first = member(top[0]!, mid, bm), second = member(mid, top[1]!, bm);
      placeMembers([first], { level: 'under' });
      placeMembers([second], { level: same ? 'under' : 'flush' });
      const before = modelStore.elements.size;
      mergeCollinear([first, second]);
      expect(before - modelStore.elements.size).toBe(same ? 1 : 0);
    }
  });
});
