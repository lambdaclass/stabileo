import { beforeAll, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { TRUSS_KINDS } from '../../engine/generators/truss-topology';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { setWorkingCountry } from '../../store/working-country';
import { compactSnapshotForAi } from '../build-model';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { placeGenerated } from '../generated-place';

const seed = Number(process.env.FC_SEED ?? 20261225);
const runs = (n: number) => ({ numRuns: Number(process.env.FC_RUNS ?? n), seed });

function empty() {
  uiStore.analysisMode = 'pro';
  setWorkingCountry('US');
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
}
function edit(...changes: unknown[]) {
  const now = { ...(compactSnapshotForAi(modelStore.snapshot() as unknown as Record<string, unknown>) as object), analysisMode: '3d' };
  const o = outcomeFromToolCall('edit_model', { changes, interpretation: 'x' }, now as never, true);
  if (o?.kind !== 'snapshot') throw new Error(`edit_model answered ${o?.kind}: ${JSON.stringify(o).slice(0, 400)}`);
  modelStore.restore(o.snapshot as never);
}
async function solve() {
  modelStore.model.combinations = [];
  resultsStore.clear();
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
  return [...resultsStore.perCase3D];
}

beforeAll(async () => { await initSolver(); });

/** ∫₀ᴸ f(x) dx by Simpson's rule. */
const integral = (f: (x: number) => number, L: number, n = 2000) => {
  let s = f(0) + f(L);
  for (let k = 1; k < n; k++) s += f((k * L) / n) * (k % 2 ? 4 : 2);
  return (s * L) / (3 * n);
};

describe('a tapered cantilever the assistant draws', () => {
  it('within what twelve pieces give, bends as the integral of M²/EI along it says, whatever its depths', async () => {
    const cm = (lo: number, hi: number) => fc.integer({ min: lo, max: hi }).map((v) => v / 100);
    await fc.assert(fc.asyncProperty(cm(400, 1200), cm(30, 90), cm(30, 90), cm(15, 30), fc.constantFrom(0.006, 0.008, 0.012), fc.constantFrom(0.01, 0.016, 0.02), fc.integer({ min: 1, max: 4 }), async (L, h0, h1, b, tw, tf, pieces) => {
      if (Math.abs(h0 - h1) < 0.02) return;
      empty();
      const P = 20, q = 5, x = (k: number) => (L * k) / pieces;
      edit(
        { do: 'add', what: 'member', data: Array.from({ length: pieces }, (_, k) => ({ from: [x(k), 0, 3], to: [x(k + 1), 0, 3], section: { shape: 'I', h: h0, b, tw, tf } })) },
        { do: 'add', what: 'support', where: { x: [0, 0] }, data: { type: 'fixed3d' } },
        { do: 'set', what: 'member', where: { x: [0, L] }, data: { taper: { stations: [{ at: 0, h: h0 }, { at: 1, h: h1 }] } } },
        { do: 'add', what: 'load', where: { x: [L, L] }, data: { type: 'nodal3d', case: 'L', fz: -P } },
        { do: 'add', what: 'load', where: { x: [0, L] }, data: { type: 'distributed3d', case: 'W', qZI: -q, qZJ: -q } },
      );
      const E = [...modelStore.materials.values()].find((m) => [...modelStore.elements.values()][0]!.materialId === m.id)!.e * 1000;
      const inertia = (s: number) => { const h = h0 + ((h1 - h0) * s) / L; return (b * h ** 3 - (b - tw) * (h - 2 * tf) ** 3) / 12; };
      const tip = [...modelStore.nodes.values()].find((n) => Math.abs(n.x - L) < 1e-6)!.id, root = [...modelStore.supports.values()][0]!.nodeId;
      const cases = new Map((await solve()).map(([id, r]) => [modelStore.model.loadCases.find((c) => c.id === id)!.type as string, r]));
      for (const [type, moment] of [['L', (s: number) => P * (L - s)], ['W', (s: number) => (q * (L - s) ** 2) / 2]] as const) {
        const r = cases.get(type)!, exact = integral((s) => (moment(s) * (L - s)) / (E * inertia(s)), L);
        expect(Math.abs(r.displacements.find((d) => d.nodeId === tip)!.uz)).toBeGreaterThan(0.985 * exact);
        expect(Math.abs(r.displacements.find((d) => d.nodeId === tip)!.uz)).toBeLessThan(1.015 * exact);
        expect(Math.abs(r.reactions.find((d) => d.nodeId === root)!.my)).toBeCloseTo(moment(0), 4);
      }
    }), runs(15));
  }, 60_000);
});

describe('any shed on solid-web or tapered members', () => {
  const some = fc.record({
    span_m: fc.integer({ min: 10, max: 40 }), bay_m: fc.integer({ min: 4, max: 9 }), frames: fc.integer({ min: 2, max: 4 }), clear_height_m: fc.integer({ min: 4, max: 11 }), spans: fc.integer({ min: 1, max: 2 }),
    dead_load: fc.constantFrom(0.1, 0.25, 0.6), live_load: fc.constantFrom(0.57, 0.96, 2), purlins: fc.boolean(), eave_beams: fc.boolean(),
    truss: fc.record({ kind: fc.constantFrom(...TRUSS_KINDS), monopitch: fc.boolean() }), columns: fc.record({ kind: fc.constantFrom('solid', 'lattice'), tapered: fc.boolean() }), tapered: fc.boolean(),
  });
  it('stands on its supports with all the load of its roof and all its own weight', async () => {
    await fc.assert(fc.asyncProperty(some, async ({ truss, columns, tapered, ...rest }) => {
      empty();
      const portal = tapered ? { kind: 'rolledPortal', monopitch: truss.monopitch, taper: {} } : truss;
      const o = outcomeFromToolCall('create_shed', { ...rest, purlins: rest.purlins || portal.kind !== 'rolledPortal', bracing: { bays: rest.eave_beams ? 'end' : 'all' }, truss: portal, columns: columns.kind === 'solid' && columns.tapered ? { kind: 'solid', taper: {} } : { kind: columns.kind }, interpretation: 'x' }, undefined, true);
      if (o?.kind !== 'generated') throw new Error(`create_shed answered ${o?.kind}`);
      placeGenerated(o.spec, '2026-12-25T00:00:00Z');
      const { nodes, elements, sections, materials, supports } = modelStore, applied = new Map<number, number>();
      const length = (id: number) => { const e = elements.get(id)!, a = nodes.get(e.nodeI)!, b = nodes.get(e.nodeJ)!; return Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0)); };
      for (const l of modelStore.loads) {
        const d = l.data as unknown as Record<string, number>;
        applied.set(d.caseId!, (applied.get(d.caseId!) ?? 0) - (l.type === 'distributed3d' ? ((d.qZI! + d.qZJ!) / 2) * length(d.elementId!) : d.fz!));
      }
      const plan = rest.span_m * rest.spans * rest.bay_m * (rest.frames - 1), dead = modelStore.model.loadCases.find((c) => c.type === 'D')!.id, live = modelStore.model.loadCases.find((c) => c.type === 'L' || c.type === 'Lr')!.id;
      expect(applied.get(live)! / (rest.live_load * plan)).toBeCloseTo(1, 6);
      expect(applied.get(dead)! / (rest.dead_load * plan)).toBeGreaterThan(1 - 1e-6);
      const steel = [...elements.values()].reduce((s, e) => s + length(e.id) * materials.get(e.materialId)!.rho * (sections.get(e.sectionId)!.a + sections.get(e.variableSection?.sectionJ ?? e.sectionId)!.a) / 2, 0);
      for (const [id, r] of await solve()) {
        const up = r.reactions.reduce((s, x) => s + x.fz, 0), across = r.reactions.reduce((s, x) => s + Math.abs(x.fx), 0);
        const down = (applied.get(id) ?? 0) + (id === dead ? steel : 0);
        expect((up - down) / Math.max(1, down)).toBeCloseTo(0, 6);
        expect(Number.isFinite(across)).toBe(true);
        expect(Math.max(...r.displacements.map((d) => Math.hypot(d.ux, d.uy, d.uz)))).toBeLessThan(rest.span_m / 4);
      }
      expect(supports.size).toBeGreaterThanOrEqual(rest.frames * (rest.spans + 1));
    }), runs(12));
  }, 90_000);
});
