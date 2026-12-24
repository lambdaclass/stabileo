/**
 * One stair of the model, one stair of the desk per flight, whatever PRO, the joint with the slab or
 * a new layout do to its plates: each designed stair names all and only the plates of its own flight,
 * keeps what its engineer set, and starts from the flight's own loads. A stair PRO made several plates
 * of is still one stair: laid out again, it is replaced whole, never placed a second time beside itself.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { historyStore, modelStore, uiStore } from '..';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../../model/building/draw-on-plan';
import { placeSlabOnPlan } from '../../model/building/slab-on-plan';
import { layoutCirculation, type CirculationSpec } from '../../model/building/circulation';
import { deleteCirculation, placeCirculation, storedCirculations } from '../../model/building/circulation-on-plan';
import { editCirculationWhy } from '../../model/building/element-edits';
import { meshBeforeAnalysis, preparePlatesForAnalysis } from '../physical-plates';
import { ensurePlates } from '../plates-from-shells';
import { applyStairReactions, saveStair, saveStairs, stairChecks, stairEntries, type StairEntry } from '../stairs-pt';
import { stairHypotheses, stairLinks, stairPlates } from '../stair-link';
import { deserializeProjectOrThrow, serializeProject } from '../file';
import { concreteId } from '../../pro/ai-building/draft';
import type { Level } from '../../model/grid';

const RUNS = Number(process.env.FC_RUNS ?? 8);
const SEED = Number(process.env.FC_SEED ?? 20261222);
const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];

beforeEach(() => { meshBeforeAnalysis.value = true; });

/** A 6 × 5 m bay on four columns, beams round its top, a slab over it; a stair `path` inside it. */
function bay(path: Array<[number, number]>, o: { live?: number; width?: number } = {}) {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.setGrid({ axes: [], levels });
  for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
  for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
  placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level: levels[1]!, thickness: 0.15, materialId: 1 });
  const spec: CirculationSpec = { path: path.map(([x, y]) => ({ x, y })), width: o.width ?? 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08, kinds: [] };
  const placed = placeCirculation(spec, layoutCirculation(spec), { materialId: concreteId(), waist: 0.15, live: o.live ?? 7 });
  expect(placed.created).toBe(1);
  return { id: placed.groupId!, layout: layoutCirculation(spec) };
}

const STRAIGHT: Array<[number, number]> = [[0.8, 1.2], [5, 1.2]];
const U: Array<[number, number]> = [[0.8, 1.2], [4, 1.2], [4, 3.6], [0.8, 3.6]];
/** Its three legs are flights of steps, one designed stair each. */
const U_NAMES = ['E1', 'E2', 'E3'];
const modelRow = (id: string) => stairChecks().find((c) => c.entry.id === id)!.rows.find((r) => r.code === 'model');

/**
 * The model's inclined plates, by the flight they lie on, read here from where each one is: its
 * centroid between the flight's ends along its walking line and at its height there.
 */
function inclinedByFlight(): number[][] {
  const st = storedCirculations()[0]!;
  return st.layout.flights.map((f) => [...modelStore.quads.values()].filter((q) => {
    const P = q.nodes.map((n) => modelStore.nodes.get(n)!);
    const zs = P.map((p) => p.z ?? 0);
    if (Math.max(...zs) - Math.min(...zs) < 1e-4) return false;
    const c = { x: P.reduce((s, p) => s + p.x, 0) / P.length, y: P.reduce((s, p) => s + p.y, 0) / P.length, z: zs.reduce((s, z) => s + z, 0) / P.length };
    const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y), u = { x: (f.b.x - f.a.x) / L, y: (f.b.y - f.a.y) / L };
    const t = (c.x - f.a.x) * u.x + (c.y - f.a.y) * u.y, off = Math.abs((c.x - f.a.x) * -u.y + (c.y - f.a.y) * u.x);
    return t > 0 && t < L && off < st.circulation.width / 2 && Math.abs(c.z - (f.zA + (f.zB - f.zA) * t / L)) < 0.05;
  }).map((q) => q.id).sort((a, b) => a - b));
}

/** Each designed stair names exactly the plates of its own flight, and every flight has one. */
function linkedExactly(names: string[]) {
  const flights = inclinedByFlight();
  const entries = stairEntries();
  expect(entries.map((e) => e.name)).toEqual(names);
  expect(entries.map((e) => stairLinks().get(e.id))).toEqual(names.map(() => 'linked'));
  entries.forEach((e, k) => expect([...stairPlates(e)].sort((a, b) => a - b), e.name).toEqual(flights[k]));
  expect(flights.every((f) => f.length > 0)).toBe(true);
}

const inclinedCount = () => inclinedByFlight().reduce((n, f) => n + f.length, 0);

describe('a stair joined to the slab it rests on', () => {
  it('keeps one designed stair, and only that one names the flight once it is meshed with the slab', () => {
    const { id } = bay(STRAIGHT);
    linkedExactly(['E1']);
    const first = stairEntries()[0]!.id;
    expect('id' in editCirculationWhy(id, { joined: true }, 1)).toBe(true);
    expect(stairEntries().map((e) => e.id), 'the same designed stair, not a second one').toEqual([first]);
    expect(preparePlatesForAnalysis()).toMatchObject({ ok: true });
    linkedExactly(['E1']);
  });

  it('whether PRO made it plates first or not, and however many times it is meshed again', () => {
    const { id } = bay(STRAIGHT);
    ensurePlates();
    editCirculationWhy(id, { joined: true }, 1);
    ensurePlates();
    for (let k = 0; k < 3; k++) {
      expect(preparePlatesForAnalysis()).toMatchObject({ ok: true });
      linkedExactly(['E1']);
    }
  });
});

describe('a U stair, which PRO makes a plate of each flight and landing', () => {
  it('is one stair: laid out again it is replaced whole, and each flight keeps its designed stair', () => {
    const { id } = bay(U);
    const placedQuads = inclinedCount();
    ensurePlates();
    expect(storedCirculations()).toHaveLength(1);
    expect(storedCirculations()[0]!.groups.length, 'its parts are plates of their own').toBeGreaterThan(1);
    const ids = stairEntries().map((e) => e.id);
    expect('id' in editCirculationWhy(id, { joined: true }, 1)).toBe(true);
    expect(storedCirculations()).toHaveLength(1);
    expect(inclinedCount(), 'not a second stair beside the first').toBe(placedQuads);
    expect(stairEntries().map((e) => e.id)).toEqual(ids);
    linkedExactly(U_NAMES);
    ensurePlates();
    expect(preparePlatesForAnalysis()).toMatchObject({ ok: true });
    linkedExactly(U_NAMES);
  });

  it('laid out again from any of its parts', () => {
    const { id } = bay(U);
    ensurePlates();
    const part = storedCirculations()[0]!.groups.find((g) => g !== id)!;
    expect('id' in editCirculationWhy(part, { width: 1.1 }, 1)).toBe(true);
    expect(storedCirculations()).toHaveLength(1);
    expect(storedCirculations()[0]!.circulation.width).toBe(1.1);
    linkedExactly(U_NAMES);
  });

  it('deleted from any of its parts, goes whole; its designed stairs stay, detached and out of the checks that hold, and come back with undo', () => {
    const { id } = bay(U);
    ensurePlates();
    historyStore.clear();
    const part = storedCirculations()[0]!.groups.find((g) => g !== id)!;
    expect(deleteCirculation(part)).toBe(true);
    expect(storedCirculations()).toEqual([]);
    expect(modelStore.quads.size, 'only the slab\'s own shells, if any').toBe([...modelStore.quads.values()].filter((q) => q.nodes.every((n) => (modelStore.nodes.get(n)!.z ?? 0) === 3)).length);
    expect(stairEntries().map((e) => stairLinks().get(e.id))).toEqual(U_NAMES.map(() => 'detached'));
    for (const c of stairChecks()) expect(modelRow(c.entry.id)?.status, c.entry.name).toBe('notVerified');
    historyStore.undo();
    expect(storedCirculations()).toHaveLength(1);
    linkedExactly(U_NAMES);
  });
});

describe('a designed stair through every change of its flight', () => {
  it('as loads it is detached; back as plates, it is that flight\'s again, as it was', () => {
    const { id } = bay(STRAIGHT);
    saveStair({ ...stairEntries()[0]!, finishes: 1.6, barDia: 10 });
    const loads = editCirculationWhy(id, { asLoads: true }, 1);
    expect('id' in loads).toBe(true);
    expect(stairLinks().get(stairEntries()[0]!.id)).toBe('detached');
    const back = editCirculationWhy((loads as { id: number }).id, { asLoads: false }, 1);
    expect('id' in back).toBe(true);
    expect(stairEntries()).toHaveLength(1);
    expect(stairEntries()[0]).toMatchObject({ name: 'E1', finishes: 1.6, barDia: 10, live: 7 });
    linkedExactly(['E1']);
  });

  it('is saved and opened linked', () => {
    bay(U);
    ensurePlates();
    preparePlatesForAnalysis();
    const text = serializeProject();
    modelStore.clear();
    deserializeProjectOrThrow(text);
    uiStore.analysisMode = 'pro';
    linkedExactly(U_NAMES);
  });

  it('two stairs keep apart: each designed stair names its own flight only', () => {
    bay(STRAIGHT);
    const spec: CirculationSpec = { path: [{ x: 0.8, y: 3.8 }, { x: 5, y: 3.8 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08, kinds: [] };
    placeCirculation(spec, layoutCirculation(spec), { materialId: concreteId(), waist: 0.15, live: 7 });
    for (const st of storedCirculations()) editCirculationWhy(st.id, { joined: true }, 1);
    ensurePlates();
    expect(preparePlatesForAnalysis()).toMatchObject({ ok: true });
    const [a, b] = stairEntries();
    const pa = new Set(stairPlates(a!)), pb = stairPlates(b!);
    expect(pa.size).toBeGreaterThan(0);
    expect(pb.length).toBeGreaterThan(0);
    expect(pb.filter((q) => pa.has(q))).toEqual([]);
  });

  it('any sequence of joins, widths, loads and plates keeps one stair, one designed stair per flight, its plates exact', () => {
    fc.assert(fc.property(fc.array(fc.constantFrom('join', 'unjoin', 'wider', 'narrower', 'loads', 'plates', 'mesh', 'ensure'), { minLength: 1, maxLength: 6 }), (steps) => {
      bay(U);
      let asLoads = false;
      for (const s of steps) {
        const id = storedCirculations()[0]!.id;
        if (s === 'mesh') { if (!asLoads) preparePlatesForAnalysis(); continue; }
        if (s === 'ensure') { ensurePlates(); continue; }
        const c = s === 'join' ? { joined: true } : s === 'unjoin' ? { joined: false } : s === 'wider' ? { width: 1.3 } : s === 'narrower' ? { width: 1.1 } : { asLoads: s === 'loads' };
        const r = editCirculationWhy(id, c, 1);
        expect('id' in r, `${s}: ${JSON.stringify(r)}`).toBe(true);
        if (s === 'loads' || s === 'plates') asLoads = s === 'loads';
        expect(storedCirculations()).toHaveLength(1);
        expect(storedCirculations()[0]!.circulation.asLoads?.live ?? storedCirculations()[0]!.circulation.live, 'its live load').toBe(7);
      }
      expect(stairEntries()).toHaveLength(U_NAMES.length);
      if (asLoads) expect(stairEntries().map((e) => stairLinks().get(e.id))).toEqual(U_NAMES.map(() => 'detached'));
      else linkedExactly(U_NAMES);
    }), { numRuns: RUNS, seed: SEED });
  });
});

describe('a designed stair\'s hypotheses against its flight\'s', () => {
  it('a stair given 7 kN/m² is designed for 7, and the sheet says its hypotheses are the flight\'s', () => {
    bay(STRAIGHT, { live: 7 });
    const e = stairEntries()[0]!;
    expect(e.live).toBe(7);
    expect(stairHypotheses(e)).toEqual([]);
    const row = stairChecks()[0]!.rows.find((r) => r.titleKey === 'check.stair.model')!;
    expect(row.status).toBe('ok');
  });

  it.each([[0.5], [2], [3]])('a flight given %s kN/m² is designed for CIRSOC 101\'s 5, said to be on the safe side and where it comes from', (live) => {
    bay(STRAIGHT, { live });
    expect(stairEntries()[0]!.live).toBe(5);
    expect(stairHypotheses(stairEntries()[0]!)).toEqual([{ what: 'live', sheet: 5, model: live, unit: 'kN/m²', effect: 'safe', source: 'code' }]);
    expect(modelRow(stairEntries()[0]!.id)?.status).toBe('ok');
  });

  it('a flight given 12 kN/m² is designed for 12', () => {
    bay(STRAIGHT, { live: 12 });
    expect(stairEntries()[0]!.live).toBe(12);
    expect(stairHypotheses(stairEntries()[0]!)).toEqual([]);
  });

  it('a live load the engineer types below the code\'s, to the flight\'s, is kept and agrees with the model', () => {
    const { id } = bay(STRAIGHT, { live: 2 });
    saveStair({ ...stairEntries()[0]!, live: 2, liveEdited: true });
    expect(stairHypotheses(stairEntries()[0]!)).toEqual([]);
    editCirculationWhy(id, { width: 1.1 }, 1);
    expect(stairEntries()[0]!.live).toBe(2);
  });

  it('a live load typed below the flight\'s keeps the verification from holding, said with both values, and survives a new layout', () => {
    const { id } = bay(STRAIGHT, { live: 7 });
    saveStair({ ...stairEntries()[0]!, live: 5, liveEdited: true });
    expect(stairHypotheses(stairEntries()[0]!)).toEqual([{ what: 'live', sheet: 5, model: 7, unit: 'kN/m²', effect: 'unsafe' }]);
    const own = stairEntries()[0]!.id;
    expect(modelRow(own)?.status).toBe('notVerified');
    expect(stairChecks()[0]!.status).not.toBe('ok');
    editCirculationWhy(id, { width: 1.3 }, 1);
    expect(stairEntries()[0]!.live, 'the engineer\'s, kept').toBe(5);
    expect(modelRow(own)?.status).toBe('notVerified');
  });

  it('in an older project, whose stair does not state its live load, the one its plates carry is compared', () => {
    const { id } = bay(STRAIGHT, { live: 7 });
    saveStair({ ...stairEntries()[0]!, live: 5, liveEdited: true });
    delete (modelStore.model.groups.get(id)!.data as { circulation: { live?: number } }).circulation.live;
    const [h, ...rest] = stairHypotheses(stairEntries()[0]!)!;
    expect(rest).toEqual([]);
    expect(h).toMatchObject({ what: 'live', sheet: 5, effect: 'unsafe' });
    expect(h!.model).toBeCloseTo(7, 6);
  });

  it('a live load typed above the flight\'s is on the safe side: said, and the design holds', () => {
    bay(STRAIGHT, { live: 7 });
    saveStair({ ...stairEntries()[0]!, live: 9, liveEdited: true });
    expect(stairHypotheses(stairEntries()[0]!)).toEqual([{ what: 'live', sheet: 9, model: 7, unit: 'kN/m²', effect: 'safe' }]);
    expect(stairChecks()[0]!.rows.find((r) => r.titleKey === 'check.stair.model')!.status).toBe('ok');
  });

  it('a later change of the flight\'s live load reaches a designed stair its engineer did not type one for', () => {
    const { id } = bay(STRAIGHT, { live: 7 });
    editCirculationWhy(id, { live: 8 }, 1);
    expect(stairEntries()[0]!.live).toBe(8);
    expect(stairHypotheses(stairEntries()[0]!)).toEqual([]);
  });

  it('a waist, steps or landings other than the flight\'s keep the verification from holding', () => {
    bay(U);
    const [a] = stairEntries();
    expect(stairHypotheses(a!), 'landings as the stair has them').toEqual([]);
    expect(a!.landingTop).toBeGreaterThan(0);
    saveStair({ ...a!, waist: 0.12, landingTop: 0 });
    const e = stairEntries().find((x) => x.id === a!.id)!;
    expect(stairHypotheses(e)!.map((h) => [h.what, h.effect])).toEqual([['waist', 'differs'], ['landingTop', 'differs']]);
    expect(modelRow(e.id)?.status).toBe('notVerified');
  });

  it('a stair of steel designed as concrete is said to be another stair', () => {
    modelStore.clear();
    const { id } = bay(STRAIGHT);
    expect('id' in editCirculationWhy(id, { materialId: 1 }, 1)).toBe(true);
    concreteId();
    expect(stairHypotheses(stairEntries()[0]!)!.map((h) => [h.what, h.sheet, h.model, h.effect])).toEqual([['density', 25, 78.5, 'unsafe']]);
  });

  it('a stair stated on the desk alone is left as it is: no hypotheses compared, no row added', () => {
    bay(STRAIGHT);
    const own: StairEntry = { id: 'own', name: 'Mine', riser: 0.17, tread: 0.28, steps: 16, waist: 0.15, width: 1.2, landingBottom: 1, landingTop: 1, ends: 'simple', finishes: 1, live: 5 };
    saveStair(own);
    expect(stairLinks().get('own')).toBe('free');
    expect(stairHypotheses(own)).toBeNull();
    expect(stairChecks().find((c) => c.entry.id === 'own')!.rows.some((r) => r.code === 'model')).toBe(false);
  });

  it('refuses to put on the beams the reactions of a stair the model already carries, and does it for one it does not', () => {
    bay(STRAIGHT);
    const beam = [...modelStore.elements.keys()][0]!;
    expect(applyStairReactions(stairEntries()[0]!.id, { head: { elementId: beam, a: 0 } })).toBe(-1);
    const own: StairEntry = { id: 'own', name: 'Mine', riser: 0.17, tread: 0.28, steps: 16, waist: 0.15, width: 1.2, landingBottom: 0, landingTop: 0, ends: 'simple', finishes: 1, live: 5 };
    saveStair(own);
    expect(applyStairReactions('own', { head: { elementId: beam, a: 0 } })).toBeGreaterThan(0);
  });
});

describe('the desk\'s stairs of an older project', () => {
  it('a stair whose plates are all gone is lost, not linked again by guess; a second one naming the same plates is a duplicate', () => {
    bay(STRAIGHT);
    const real = stairEntries()[0]!;
    const { flightOf: _f, ...legacy } = real;
    saveStairs([
      { ...legacy, id: 'a', name: 'E1' },
      { ...legacy, id: 'b', name: 'E2' },
      { ...legacy, id: 'c', name: 'E3', analysisQuads: [99990, 99991] },
    ]);
    expect([...stairLinks().entries()]).toEqual([['a', 'linked'], ['b', 'duplicate'], ['c', 'lost']]);
    expect(['a', 'b', 'c'].map((id) => modelRow(id)?.status)).toEqual(['ok', 'notVerified', 'notVerified']);
  });
});
