/**
 * A prestressed girder drawn node by node is checked from the model's own solve as a girder of
 * bridge mode is from the bridge's analysis; and bridge mode writes each of its girders as one, so
 * the girders of a generated bridge are listed, edited and exported the same way.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore, uiStore, historyStore, resultsStore } from '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { applyBridge, ownStrands } from '../../bridge/apply';
import { analyzeBridge, type StationResult } from '../../bridge/analysis';
import { checkGirders, checkPrecastGirder } from '../../bridge/checks';
import { defaultBridgeSpec } from '../../bridge/spec';
import { PRESTRESSED_KIND, beamOf, beamProps, memberChain, precastGirder, responsesOf, type PrestressedBeam } from '../beam';
import { editPrestressed, prestressedChecks, prestressedFromSelection } from '../../store/prestressed.svelte';
import { bridgeUi } from '../../store/bridge.svelte';

const NAMES = { DC1: 'DC girders', DC2: 'DC slab', DC3: 'DC barriers', DW: 'DW', PS: 'PS', PSLT: 'PS long term', TU: 'TU', BR: 'BR' };
const L = 30, N = 6, W = { girder: 12, slab: 13, deck: 4, live: 30 };

beforeAll(async () => { await initSolver(); });
beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); resultsStore.clear3D(); });

/** A simply supported girder of six members along x, the fourth drawn backwards, with a case per role. */
function handGirder(): { members: number[]; cases: Record<keyof typeof W, number> } {
  const nodes = Array.from({ length: N + 1 }, (_, i) => modelStore.addNode((L * i) / N, 0, 0));
  const mat = modelStore.addMaterial({ name: 'H-45', e: 34000, nu: 0.2, rho: 0, fc: 45 } as never);
  const sec = modelStore.addSection({ name: 'Composite', a: 0.9, iy: 0.55, iz: 0.2, j: 0.02, declared: true } as never);
  const members = nodes.slice(0, -1).map((n, i) => (i === 3 ? modelStore.addElement(nodes[i + 1]!, n, 'frame') : modelStore.addElement(n, nodes[i + 1]!, 'frame')));
  for (const id of members) modelStore.updateElement(id, { materialId: mat, sectionId: sec });
  modelStore.addSupportEntry({ nodeId: nodes[0]!, type: 'pinned', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
  modelStore.addSupportEntry({ nodeId: nodes[N]!, type: 'rollerX', dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } } as never);
  for (const c of [...modelStore.model.loadCases]) modelStore.removeLoadCase(c.id);
  modelStore.setAnalysis({ selfWeight: [] });
  const cases = {
    girder: modelStore.addLoadCase('Girder', 'D'), slab: modelStore.addLoadCase('Slab', 'D'),
    deck: modelStore.addLoadCase('Barriers', 'D'), live: modelStore.addLoadCase('Lane', 'L'),
  };
  for (const [k, w] of Object.entries(W)) for (const id of members) modelStore.addDistributedLoad3D(id, 0, 0, -w, -w, undefined, undefined, cases[k as keyof typeof W], { frame: 'global' });
  modelStore.addCombination?.('All', Object.values(cases).map((caseId) => ({ caseId, factor: 1 })) as never);
  return { members, cases };
}

describe('a prestressed girder drawn by hand', () => {
  it('reads its effects from the model and is checked as the closed form of the same beam is', async () => {
    const { members, cases } = handGirder();
    uiStore.selectElements(members);
    const id = prestressedFromSelection('G1')!;
    expect(modelStore.model.groups.get(id)!.kind).toBe(PRESTRESSED_KIND);
    editPrestressed(id, (b) => { b.roles = { [cases.girder]: 'girder', [cases.slab]: 'slab', [cases.deck]: 'superimposed', [cases.live]: 'live' }; });
    const outcome = await runGlobalSolve();
    expect(outcome.ok).toBe(true);
    const [got] = prestressedChecks();
    expect(got!.problem).toBeNull();
    expect(got!.source).toBe('model');
    expect(got!.stations.map((s) => s.s)).toEqual(Array.from({ length: N + 1 }, (_, i) => expect.closeTo((L * i) / N, 9)));

    const beam = beamOf(modelStore.model.groups.get(id)!);
    const closed: StationResult[] = got!.stations.map((st, i) => {
      const at = (w: number) => ({ n: 0, my: (w * st.s * (L - st.s)) / 2, vz: w * (L / 2 - st.s) });
      const dead = { DC1: responsesOf(beam, at(W.girder), false), DC2: responsesOf(beam, at(W.slab), false), DC3: responsesOf(beam, at(W.deck), true), DW: {}, PS: {}, PSLT: {}, TU: {}, BR: {} };
      const live = responsesOf(beam, at(W.live), true);
      const ll = Object.fromEntries(Object.entries(live).map(([k, v]) => [k, { max: Math.max(0, v), min: Math.min(0, v) }]));
      return { s: st.s, span: 0, x: i / N, dead, ll } as StationResult;
    });
    const expected = checkPrecastGirder(precastGirder(beam), closed, { line: 0, span: 0, t: 0 });
    const mid = got!.check!.stations[N / 2]!;
    expect(mid.mu.pos).toBeCloseTo(expected.stations[N / 2]!.mu.pos, 3);
    expect(mid.perm.bot).toBeCloseTo(expected.stations[N / 2]!.perm.bot, 6);
    for (const row of expected.rows) {
      const r = got!.check!.rows.find((x) => x.key === row.key)!;
      expect(r.ratio, row.key).toBeCloseTo(row.ratio, 4);
    }
    const g = beamProps(beam);
    expect(got!.check!.stations[N / 2]!.transfer.bot).toBeLessThan(0);
    expect(g.h).toBeGreaterThan(1);
  });

  it('is refused over members that are not one line', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(5, 0, 0), c = modelStore.addNode(5, 5, 0), d = modelStore.addNode(10, 0, 0);
    const m = [modelStore.addElement(a, b, 'frame'), modelStore.addElement(b, c, 'frame'), modelStore.addElement(b, d, 'frame')];
    uiStore.selectElements(m);
    expect(prestressedFromSelection('Y')).toBeNull();
    expect(memberChain([m[0]!, m[2]!], (id) => modelStore.elements.get(id))!.map((x) => x.id)).toEqual([m[0], m[2]]);
  });
});

describe('the girders of a bridge', () => {
  it('are prestressed girders of the model, one per girder and span, and strands changed on one are kept and checked', async () => {
    const spec = defaultBridgeSpec();
    let map = applyBridge(spec, NAMES, 'Bridge');
    const groups = () => [...modelStore.model.groups.values()].filter((g) => g.kind === PRESTRESSED_KIND);
    expect(groups()).toHaveLength(10);
    for (const g of groups()) {
      const b = g.data as unknown as PrestressedBeam;
      const line = map.lines[b.bridge!.line]!;
      expect(new Set(g.members.elements)).toEqual(new Set(line.stations.filter((s) => s.span === b.bridge!.span).map((s) => s.member)));
      expect(b.simpleStart).toBe(b.bridge!.span === 0);
    }
    const first = groups().find((g) => (g.data as unknown as PrestressedBeam).bridge!.line === 0 && (g.data as unknown as PrestressedBeam).bridge!.span === 0)!;
    editPrestressed(first.id, (b) => { b.prestress.rows[0]!.count = 8; });
    expect(ownStrands(0, 0)!.rows[0]!.count).toBe(8);

    map = applyBridge(spec, NAMES, 'Bridge');
    expect(groups()).toHaveLength(10);
    expect(ownStrands(0, 0)!.rows[0]!.count).toBe(8);
    expect(ownStrands(1, 0)).toBeUndefined();
    expect(prestressedChecks().map((c) => c.problem)).toEqual(Array(10).fill('bridge'));

    const r = await analyzeBridge(spec, map);
    const base = checkGirders(spec, r), own = checkGirders(spec, r, ownStrands);
    const flex = (cs: typeof base, line: number) => cs.find((c) => c.line === line && c.span === 0)!.rows.find((x) => x.key === 'flexure')!.capacity;
    expect(flex(own, 0)).toBeLessThan(flex(base, 0));
    expect(flex(own, 1)).toBeCloseTo(flex(base, 1), 9);
  });

  it('take their own strands again when edited after the bridge\'s, and drop them when the bridge has other girders', () => {
    const spec = defaultBridgeSpec();
    applyBridge(spec, NAMES, 'Bridge');
    const first = () => [...modelStore.model.groups.values()].find((g) => g.kind === PRESTRESSED_KIND && (g.data as unknown as PrestressedBeam).bridge!.line === 0 && (g.data as unknown as PrestressedBeam).bridge!.span === 0)!;
    editPrestressed(first().id, (b) => { b.prestress.rows[0]!.count = 8; });
    editPrestressed(first().id, (b) => { b.prestress = structuredClone(spec.prestress); b.bridge = { ...b.bridge!, ownStrands: false }; });
    expect(ownStrands(0, 0)).toBeUndefined();
    editPrestressed(first().id, (b) => { b.prestress.rows[0]!.count = 9; });
    expect(ownStrands(0, 0)!.rows[0]!.count).toBe(9);
    spec.deck.girderCount = 4;
    applyBridge(spec, NAMES, 'Bridge');
    expect(ownStrands(0, 0)).toBeUndefined();
  });

  it('are checked again at once when their strands change, the analysis standing', async () => {
    bridgeUi.restore(undefined);
    await bridgeUi.run();
    const before = bridgeUi.checks.find((c) => c.line === 0 && c.span === 0)!.rows.find((x) => x.key === 'flexure')!.capacity;
    const g = [...modelStore.model.groups.values()].find((x) => x.kind === PRESTRESSED_KIND && (x.data as unknown as PrestressedBeam).bridge!.line === 0 && (x.data as unknown as PrestressedBeam).bridge!.span === 0)!;
    editPrestressed(g.id, (b) => { b.prestress.rows[0]!.count = 6; });
    expect(bridgeUi.checks.find((c) => c.line === 0 && c.span === 0)!.rows.find((x) => x.key === 'flexure')!.capacity).toBeLessThan(before);
    bridgeUi.restore(undefined);
  }, 120000);
});
