import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../../../../store/index';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../../store';
import { runGlobalSolve } from '../../../../engine/live-calc';
import { initSolver } from '../../../../engine/wasm-solver';
import { setWorkingCountry } from '../../../../store/working-country';
import { compactSnapshotForAi } from '../../../build-model';
import { footprintOf } from '../../../flow/footprint';
import { snapshotErrors } from '../../../flow/snapshot-checks';
import { placeGenerated } from '../../../generated-place';
import { outcomeFromToolCall } from '../../build-model';
import { parseShed } from '../../parametric';

type Row = Record<string, unknown>;
type Rows = Array<[number, Row]>;
interface Snap extends Row { nodes: Rows; elements: Rows; sections: Rows; supports: Rows; loads: Array<{ type: string; data: Record<string, number> }>; loadCases: Array<{ id: number; type: string; name: string; alternatives?: string }>; combinations: Array<{ id: number; factors: Array<{ caseId: number; factor: number }> }> }

const FRAMES = 5, SPAN = 20, HEAD = 8;
const snapshot = () => ({ ...(JSON.parse(JSON.stringify(modelStore.snapshot())) as Row), analysisMode: '3d' }) as unknown as Snap;

function shed(over: Row = {}): Snap {
  placeGenerated(parseShed({ span_m: SPAN, bay_m: 6, frames: FRAMES, clear_height_m: HEAD, ...over }).spec as never, '');
  return snapshot();
}
/** The same shed turned a quarter, its frames spanning along Y. */
function turned(s: Snap): Snap {
  const t = structuredClone(s);
  for (const [, n] of t.nodes) [n.x, n.y] = [-Number(n.y), n.x];
  t.loads = t.loads.map((l) => (l.type === 'nodal3d' ? { ...l, data: { ...l.data, fx: -l.data.fy!, fy: l.data.fx!, mx: -l.data.my!, my: l.data.mx! } } : l));
  for (const [, e] of t.elements) if (!e.rollAngle && t.nodes.find(([id]) => id === e.nodeI)![1].z !== t.nodes.find(([id]) => id === e.nodeJ)![1].z) e.rollAngle = 90;
  modelStore.restore(t as never);
  return snapshot();
}
function add(data: Row): Snap {
  const sent = { ...compactSnapshotForAi(modelStore.snapshot() as unknown as Row), analysisMode: '3d' };
  const o = outcomeFromToolCall('edit_model', { changes: [{ do: 'add', what: 'crane', data: { rail_height_m: 6, ...data } }], interpretation: 'x' }, sent as never, true);
  if (o?.kind !== 'snapshot') throw new Error(`edit_model answered ${o?.kind}`);
  expect(snapshotErrors(o.snapshot as never)).toEqual([]);
  modelStore.restore(o.snapshot as never);
  return snapshot();
}
const at = (s: Snap) => new Map(s.nodes.map(([id, n]) => [id, [Number(n.x), Number(n.y), Number(n.z ?? 0)] as const]));
const runways = (s: Snap) => s.elements.filter(([, e]) => (e.releaseI as Row | undefined)?.my && String(new Map(s.sections).get(e.sectionId as number)!.name).startsWith('IPE 450'));

type V = [number, number, number];
/** Every force of a case and its moment about the origin, against what the supports give back. */
function residual(s: Snap, caseId: number, reactions: ReadonlyArray<{ nodeId: number; fx: number; fy: number; fz: number; mx: number; my: number; mz: number }>) {
  const p = at(s), F: V = [0, 0, 0], M: V = [0, 0, 0], elements = new Map(s.elements);
  let applied = 0;
  const put = (q: readonly number[], f: V, m: V = [0, 0, 0]) => {
    for (let k = 0; k < 3; k++) F[k]! += f[k]!;
    M[0] += q[1]! * f[2] - q[2]! * f[1] + m[0];
    M[1] += q[2]! * f[0] - q[0]! * f[2] + m[1];
    M[2] += q[0]! * f[1] - q[1]! * f[0] + m[2];
  };
  for (const { type, data: d } of s.loads) {
    if ((d.caseId ?? 1) !== caseId) continue;
    if (type === 'nodal3d') { put(p.get(d.nodeId!)!, [d.fx ?? 0, d.fy ?? 0, d.fz ?? 0], [d.mx ?? 0, d.my ?? 0, d.mz ?? 0]); applied -= d.fz ?? 0; continue; }
    if (type !== 'distributed3d') throw new Error(type);
    const e = elements.get(d.elementId!)!, a = p.get(e.nodeI as number)!, b = p.get(e.nodeJ as number)!, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const from = d.a ?? 0, to = d.b ?? L, x = (from + to) / 2 / L, w = to - from;
    put([0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * x), [(d.qXI ?? 0) * w, (d.qYI ?? 0) * w, (d.qZI ?? 0) * w]);
    applied -= (d.qZI ?? 0) * w;
  }
  for (const r of reactions) put(p.get(r.nodeId)!, [r.fx, r.fy, r.fz], [r.mx, r.my, r.mz]);
  return { out: Math.max(...F.map(Math.abs), ...M.map(Math.abs)), applied };
}
async function solved(s: Snap) {
  // The combinations only add these cases up; the last test solves with them.
  modelStore.restore({ ...s, combinations: [] } as never);
  const r = await runGlobalSolve({ acceptExperimental: true });
  expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
  const crane = s.loadCases.filter((c) => c.alternatives === 'crane');
  expect(crane.length).toBeGreaterThan(0);
  for (const c of crane) {
    const res = resultsStore.perCase3D.get(c.id)!, { out, applied } = residual(s, c.id, res.reactions as never);
    expect(applied, c.name).toBeGreaterThan(0);
    expect(out, c.name).toBeLessThan(1e-3 * applied);
    expect(Math.max(...res.displacements.map((d) => Math.hypot(d.ux, d.uy, d.uz))), c.name).toBeLessThan(0.25);
  }
  return crane;
}

beforeAll(async () => { await initSolver(); }, 60_000);
beforeEach(() => { uiStore.analysisMode = 'pro'; setWorkingCountry('AR'); modelStore.clear(); historyStore.clear(); resultsStore.clear(); });

describe('an overhead crane on a shed that is there', () => {
  it.each([
    ['solid', 'keep'], ['solid', 'latticed'], ['solid', 'stepped'], ['lattice', 'keep'], ['lattice', 'latticed'],
  ])('on %s columns, %s: stands, in equilibrium in every crane position', async (kind, columns) => {
    shed({ columns: { kind }, frames: 3 });
    await solved(add({ capacity_t: 10, trolley_t: 1.5, wheel_base_m: 3, columns }));
  }, 60_000);

  it('carries a crane in one span of a latticed shed of two, on a crane leg at the wall and a bracket inside', async () => {
    shed({ columns: { kind: 'lattice' }, frames: 3, spans: 2 });
    await solved(add({ capacity_t: 16, trolley_t: 1.5, in_spans: [1] }));
  }, 60_000);

  it.each(['keep', 'latticed', 'stepped'])('reads a shed whose frames span along Y, %s', async (columns) => {
    turned(shed({ columns: { kind: 'solid' }, frames: 3 }));
    const s = add({ capacity_t: 10, columns }), p = at(s);
    for (const [, e] of runways(s)) expect(p.get(e.nodeI as number)![1]).toBeCloseTo(p.get(e.nodeJ as number)![1], 6);
    await solved(s);
  }, 60_000);

  it.each(['solid', 'lattice'])('leaves the roof of a shed on %s columns, its loads and every other member as they were', (kind) => {
    const before = shed({ columns: { kind } }), after = add({ capacity_t: 16 }), p = at(before), now = new Map(after.elements);
    for (const [id, e] of before.elements) {
      const [a, b] = [p.get(e.nodeI as number)!, p.get(e.nodeJ as number)!];
      const ofColumn = Math.min(a[2], b[2]) < HEAD - 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
      if (!ofColumn) expect(now.get(id), `member ${id} ${JSON.stringify([a, b, e, now.get(id)])}`).toEqual(e);
    }
    const crane = new Set(after.loadCases.filter((c) => c.alternatives === 'crane').map((c) => c.id));
    expect(after.loads.filter((l) => !crane.has(l.data.caseId!))).toEqual(before.loads);
    const f = footprintOf(before, after);
    expect(f.same).toBeGreaterThan(0.6 * before.elements.length);
  });

  it('gives each column a crane leg up to the runway, laced to it, and the column goes on to the end of the truss', () => {
    const before = shed({ columns: { kind: 'solid' } }), after = add({ capacity_t: 16, columns: 'latticed', width_m: 0.8 }), p = at(after);
    const beams = runways(after);
    expect(beams).toHaveLength(2 * (FRAMES - 1));
    const seats = new Set(beams.flatMap(([, e]) => [e.nodeI as number, e.nodeJ as number]));
    expect(seats.size).toBe(2 * FRAMES);
    expect([...new Set([...seats].map((n) => +p.get(n)![0].toFixed(3)))].sort((a, b) => a - b)).toEqual([0.8, SPAN - 0.8]);
    const top = Math.max(...[...seats].map((n) => p.get(n)![2]));
    expect(top).toBeCloseTo(6 - 0.1 - 0.5, 2);
    const supports = new Set(after.supports.map(([, x]) => x.nodeId as number));
    expect(supports.size).toBe(4 * FRAMES);
    for (const x of [0.8, SPAN - 0.8]) for (let f = 0; f < FRAMES; f++) expect([...supports].some((n) => Math.hypot(p.get(n)![0] - x, p.get(n)![1] - 6 * f, p.get(n)![2]) < 1e-6)).toBe(true);
    for (const [, n] of before.nodes) if (Number(n.z) === HEAD) expect(after.nodes.some(([, m]) => m.x === n.x && m.y === n.y && m.z === HEAD)).toBe(true);
    expect(after.elements.filter(([, e]) => { const [a, b] = [p.get(e.nodeI as number)!, p.get(e.nodeJ as number)!]; return Math.abs(a[0] - 0.8) < 1e-6 && Math.abs(b[0] - 0.8) < 1e-6 && Math.max(a[2], b[2]) > top + 1e-6 && Math.abs(a[1] - b[1]) < 1e-6; })).toEqual([]);
  });

  it('braces a latticed runway line along the shed in its two end bays, unless told not to', () => {
    const under = (over: Row) => {
      modelStore.clear();
      const before = shed({ columns: { kind: 'lattice' } }), after = add({ capacity_t: 16, ...over }), was = new Set(before.elements.map(([id]) => id)), p = at(after);
      return after.elements.filter(([id, e]) => { const [a, b] = [p.get(e.nodeI as number)!, p.get(e.nodeJ as number)!]; return !was.has(id) && e.type === 'truss' && a[1] !== b[1]; })
        .map(([, e]) => [p.get(e.nodeI as number)!, p.get(e.nodeJ as number)!].map(([, y, z]) => [y, +z.toFixed(1)]));
    };
    const cross = (y: number) => [[[y, 0], [y + 6, 5.4]], [[y, 5.4], [y + 6, 0]]];
    expect(under({})).toEqual([0, 1].flatMap(() => [...cross(0), ...cross(18)]));
    expect(under({ bracing: false })).toEqual([]);
  });

  it('widens a solid column below the runway toward the crane, its outer face where it was', () => {
    shed({ columns: { kind: 'solid' } });
    const s = add({ capacity_t: 16, columns: 'stepped', width_m: 0.6 }), p = at(s), section = new Map(s.sections);
    const plumb = s.elements.filter(([, e]) => { const [a, b] = [p.get(e.nodeI as number)!, p.get(e.nodeJ as number)!]; return a[0] === b[0] && a[1] === b[1] && Math.min(a[2], b[2]) < HEAD - 1e-6; });
    const [low, high] = [plumb.filter(([, e]) => e.offset), plumb.filter(([, e]) => !e.offset)];
    expect(low).toHaveLength(2 * FRAMES);
    expect(high).toHaveLength(2 * FRAMES);
    const upper = Number(section.get(high[0]![1].sectionId as number)!.h);
    for (const [, e] of low) {
      const h = Number(section.get(e.sectionId as number)!.h), off = e.offset as { frame: string; i: { x: number }; j: { x: number } }, x = p.get(e.nodeI as number)![0], side = x === 0 ? 1 : -1;
      expect(h).toBeGreaterThan(upper);
      expect(off.i).toEqual(off.j);
      expect(x + off.i.x - (side * h) / 2).toBeCloseTo(x - (side * upper) / 2, 9);
    }
  });

  it('gives an interior column a leg on the side of each crane, and only the span asked has one', () => {
    shed({ columns: { kind: 'solid' }, spans: 2 });
    const s = add({ capacity_t: 16, in_spans: [2], columns: 'latticed', width_m: 0.8 }), p = at(s);
    const xs = new Set(runways(s).map(([, e]) => +p.get(e.nodeI as number)![0].toFixed(3)));
    expect([...xs].sort((a, b) => a - b)).toEqual([SPAN + 0.8, 2 * SPAN - 0.8]);
  });

  it('writes the same crane loads as a shed asked for with its crane from the start', () => {
    const crane = { rail_height_m: 6, capacity_t: 10, trolley_t: 1.5, wheel_base_m: 3, bracket_m: 0.5 };
    const whole = shed({ columns: { kind: 'solid' }, crane });
    modelStore.clear();
    shed({ columns: { kind: 'solid' } });
    const added = add({ ...crane, columns: 'keep' });
    const byCase = (s: Snap) => s.loadCases.filter((c) => c.alternatives === 'crane').map((c) => {
      const p = at(s), e = new Map(s.elements), of = s.loads.filter((l) => l.data.caseId === c.id), n = (v: number | undefined) => +(v ?? 0).toFixed(6) + 0;
      return [c.name, of.map((l) => (l.type === 'nodal3d' ? [p.get(l.data.nodeId!), n(l.data.fx), n(l.data.fy), n(l.data.fz), n(l.data.mx), n(l.data.my)] : [p.get(e.get(l.data.elementId!)!.nodeI as number), n(l.data.a), n(l.data.b), n(l.data.qXI), n(l.data.qYI), n(l.data.qZI)])).map((x) => JSON.stringify(x)).sort()];
    }).sort(([a], [b]) => (a! < b! ? -1 : 1));
    expect(byCase(added)).toEqual(byCase(whole));
    const combos = (s: Snap) => s.combinations.filter((c) => c.factors.some((f) => s.loadCases.find((k) => k.id === f.caseId)?.alternatives)).length;
    expect(combos(added)).toBeGreaterThanOrEqual(combos(whole));
  });

  it('says what it lacks instead of making it up', () => {
    shed({ columns: { kind: 'solid' } });
    const s = add({});
    expect(s.loadCases.some((c) => c.alternatives)).toBe(false);
    expect(runways(s)).toHaveLength(2 * (FRAMES - 1));
    expect(() => add({})).toThrow(/already where the runway/);
  });

  it.each([
    [{ rail_height_m: 9 }, /between 1 m above their foot and 0\.5 m below their head/],
    [{ columns: 'wide' }, /columns must be one of keep, latticed, stepped/],
    [{ lattice: true }, /has no lattice; it takes rail_height_m/],
    [{ bracing: 'yes' }, /bracing must be true or false/],
    [{ width_m: 5, columns: 'latticed' }, /width_m must be between/],
    [{ between: [3, 9] }, /column lines at x = 0\.00, 20\.00/],
    [{ in_spans: [2] }, /in_spans must list spans from 1 to 1/],
  ])('refuses %j', (data, why) => {
    shed({ columns: { kind: 'solid' } });
    const before = snapshot();
    expect(() => add(data)).toThrow(why);
    expect(snapshot()).toEqual(before);
  });
});
