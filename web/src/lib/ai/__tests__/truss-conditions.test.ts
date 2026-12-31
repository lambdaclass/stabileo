import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../../store/index';
import { uiStore } from '../../store';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { parseTruss } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { parseBrief } from '../knowledge/brief';
import { asCompareSpec, knowledgeFor, rankResults } from '../knowledge/alternatives';
import { steelBasis } from '../knowledge/project-basis';
import { passes, runComparison } from '../../review/compare-run';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); steelSheets.clear(); });

const AT = '2026-12-28T00:00:00Z';
const caseOf = (type: string) => modelStore.model.loadCases.find((c) => c.type === type)!.id;
const reactions = (type: string) => resultsStore.perCase3D.get(caseOf(type))!.reactions.reduce((s, r) => ({ x: s.x + r.fx, z: s.z + r.fz }), { x: 0, z: 0 });
/** The nodal loads of a case and their moment about the left bearing, positive clockwise. */
const applied = (type: string) => modelStore.model.loads.filter((l) => l.type === 'nodal3d' && (l.data as { caseId?: number }).caseId === caseOf(type)).reduce((s, l) => {
  const d = l.data as { nodeId: number; fx: number; fz: number }, n = modelStore.nodes.get(d.nodeId)!;
  return { x: s.x + d.fx, z: s.z + d.fz, m: s.m + (n.z ?? 0) * d.fx - n.x * d.fz };
}, { x: 0, z: 0, m: 0 });

const PITCHED = { span_m: 24, spacing_m: 6, kind: 'trapezoidal', web: 'pratt', rise_m: 12 * Math.tan((10 * Math.PI) / 180), end_depth_m: 0.5, panels_per_half: 6, dead_load: 0.35, live_load: 1, wind_suction_kn_m2: 1.2, second_order: true, interpretation: '' };

describe('the conditions a brief puts on a lone truss reach its model', () => {
  it('loads dead along the slope, live in plan and suction normal to each slope, in balance with the bearings', { timeout: 60_000 }, async () => {
    placeGenerated(parseTruss(PITCHED).spec, AT);
    const slope = (10 * Math.PI) / 180;
    expect(applied('D').z).toBeCloseTo(-0.35 * (24 / Math.cos(slope)) * 6, 6);
    expect(applied('Lr').z).toBeCloseTo(-1 * 24 * 6, 6);
    expect(applied('W').z).toBeCloseTo(1.2 * 24 * 6, 6);
    expect(applied('W').x).toBeCloseTo(0, 6);
    const left = modelStore.model.loads.filter((l) => (l.data as { caseId?: number }).caseId === caseOf('W') && modelStore.nodes.get((l.data as { nodeId: number }).nodeId)!.x < 11.9).reduce((s, l) => s + (l.data as { fx: number }).fx, 0);
    expect(left, 'the ridge takes half a panel of each slope, whose pushes cancel').toBeCloseTo(-1.2 * 11 * Math.tan(slope) * 6, 6);
    for (const type of ['D', 'Lr', 'W']) expect(applied(type).m, type).toBeCloseTo(-12 * applied(type).z, 4);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    for (const type of ['Lr', 'W']) expect(reactions(type).z, type).toBeCloseTo(-applied(type).z, 1);
    expect(reactions('W').z).toBeLessThan(0);
  });

  it('combines the suction by the basis code against the least dead load and never against more live load than it lets', () => {
    placeGenerated(parseTruss(PITCHED).spec, AT);
    const [D, Lr, W] = [caseOf('D'), caseOf('Lr'), caseOf('W')];
    const withWind = modelStore.model.combinations.map((c) => Object.fromEntries(c.factors.map((f) => [f.caseId, f.factor]))).filter((f) => f[W]);
    expect(withWind.some((f) => f[D] === 0.9 && !f[Lr] && f[W]! > 0)).toBe(true);
    expect(modelStore.model.combinations.some((c) => c.factors.some((f) => f.caseId === Lr && f.factor === 1.6))).toBe(true);
    expect(modelStore.analysis?.perCombination).toBe('pdelta');
  });

  it('holds the bottom chord where the brief says and nowhere else', () => {
    const lengths = (held?: string) => {
      placeGenerated(parseTruss({ ...PITCHED, kind: 'pratt', depth_m: 2.4, ...(held ? { bottom_chord_bracing: held } : {}) }).spec, AT);
      const chord = (z: number) => [...modelStore.elements.values()].filter((e) => { const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!; return Math.abs((a.z ?? 0) - z) < 1e-6 && Math.abs((b.z ?? 0) - z) < 1e-6; });
      return { bottom: new Set(chord(0).map((e) => e.bracing?.Ly)), top: new Set(chord(2.4).map((e) => e.bracing?.Ly)), count: chord(0).length };
    };
    expect(lengths()).toEqual({ bottom: new Set([undefined]), top: new Set([undefined]), count: 12 });
    expect(lengths('every2')).toEqual({ bottom: new Set([4]), top: new Set([undefined]), count: 12 });
    expect(lengths('supports')).toEqual({ bottom: new Set([24]), top: new Set([undefined]), count: 12 });
  });

  it('leaves a truss with no such conditions as it was: its own cases, no second order', () => {
    const { wind_suction_kn_m2: _, second_order: __, ...plain } = PITCHED;
    placeGenerated(parseTruss(plain).spec, AT);
    expect(modelStore.model.loads.some((l) => (l.data as { caseId?: number }).caseId === modelStore.model.loadCases.find((c) => c.type === 'W')?.id)).toBe(false);
    expect(modelStore.analysis?.perCombination).toBeUndefined();
  });
});

describe('a comparison of trusses names a winner the steel sheet verified whole', () => {
  const compare = async (brief: Record<string, unknown>) => {
    const b = parseBrief({ kind: 'truss', deflection: 300, objective: 'weight', ...brief }), k = knowledgeFor(b, steelBasis()!);
    const results = await runComparison(asCompareSpec(k.alternatives, b.deflection), () => {});
    return { k, results, ranked: rankResults(results, b.objective, k.unmodelled) };
  };

  it('under uplift: suction on every model, the winner verified, and one held only at its bearings heavier', { timeout: 300_000 }, async () => {
    const each = await compare({ span_m: 24, spacing_m: 6, live_load: 1, dead_load: 0.35, wind_suction_kn_m2: 1.2 });
    expect(each.k.unmodelled ?? []).toEqual([]);
    expect(each.results.every((r) => r.snapshot.loadCases!.some((c) => c.type === 'W'))).toBe(true);
    expect(each.ranked[0]!.sound).toBe(true);
    expect(passes(each.results[each.ranked[0]!.index]!)).toBe(true);
    const held = await compare({ span_m: 24, spacing_m: 6, live_load: 1, dead_load: 0.35, wind_suction_kn_m2: 1.2, bottom_chord_bracing: 'supports' });
    expect(held.ranked[0]!.kg).toBeGreaterThan(each.ranked[0]!.kg);
  });
});
