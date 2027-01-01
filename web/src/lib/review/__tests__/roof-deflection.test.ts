import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../store/index';
import { uiStore } from '../../store';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { runGlobalSolve } from '../../engine/live-calc';
import { findProfile } from '../../engine/generators/profile-resolve';
import type { TrussParams } from '../../engine/generators/truss-topology';
import { parseShed, parseTruss, topologyOf, type GeneratedSpec } from '../../ai/capabilities/parametric';
import { placeGenerated } from '../../ai/generated-place';
import { hasRoof, roofDeflectionN, wholeDivisor } from '../roof-deflection';
import { overDeflection, passes } from '../compare-run';

beforeEach(() => { uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false; modelStore.clear(); historyStore.clear(); resultsStore.clear(); });

const E_KPA = 2e8;

interface Areas { top: number; bottom: number; web: number; post: number }

/**
 * Midspan deflection of a flat Pratt loaded on its top nodes, by virtual work on statics alone.
 * With R the reaction net of the end node's load: a top chord panel carries M at its inner station
 * over h, a bottom one M at its outer station, a diagonal the panel shear, a post the shear of the
 * panel outside it.
 */
function prattByVirtualWork(p: TrussParams, w: number, A: Areas): number {
  const n = p.panelsPerHalf * 2, a = p.spanM / n, h = p.depthM, d = Math.hypot(a, h), P = w * a, R = (P * (n - 1)) / 2;
  const M = (i: number) => R * i * a - (P * a * i * (i - 1)) / 2, m = (i: number) => (i * a) / 2, V = (i: number) => R - P * i;
  let half = ((R + P / 2) * 0.5 * h) / A.post;
  for (let i = 0; i < n / 2; i++) {
    half += (M(i + 1) * m(i + 1) * a) / (h * h * A.top) + (M(i) * m(i) * a) / (h * h * A.bottom) + (V(i) * 0.5 * d ** 3) / (h * h * A.web);
    if (i > 0) half += (V(i - 1) * 0.5 * h) / A.post;
  }
  return (2 * half) / E_KPA;
}

describe('the deflection an option is read by', () => {
  it.each([[18, 2.4, 3], [24, 3.4, 4], [30, 2.2, 5]])('of a %i m truss is its panel points\' between bearings, as virtual work gives it, not a chord\'s own between two nodes', async (spanM, depthM, half) => {
    const { spec } = parseTruss({ span_m: spanM, spacing_m: 6, kind: 'pratt', web: 'pratt', depth_m: depthM, panels_per_half: half, dead_load: 0.35, live_load: 1, steel_grade: 'S275', profiles: { chord: 'CF SHS 120x120x4', diagonal: 'CF SHS 70x70x3', post: 'CF SHS 100x100x3' } });
    placeGenerated(spec, 'x');
    await runGlobalSolve();
    const n = roofDeflectionN(spec)!;
    const area = (name: string) => findProfile(name)!.a * 1e-4;
    expect(modelStore.elements.size).toBe(topologyOf(spec).members.length);
    const byHand = prattByVirtualWork(spec.params as TrussParams, (0.35 + 1) * 6, { top: area('CF SHS 120x120x4'), bottom: area('CF SHS 120x120x4'), web: area('CF SHS 70x70x3'), post: area('CF SHS 100x100x3') });
    expect(spanM / byHand / n).toBeGreaterThan(0.97);
    expect(spanM / byHand / n).toBeLessThan(1.03);
  }, 120_000);

  it('does not count the bearings going down, together or one more than the other', async () => {
    const { spec } = parseTruss({ span_m: 18, spacing_m: 6, kind: 'pratt', web: 'pratt', depth_m: 2.4, panels_per_half: 3, dead_load: 0.35, live_load: 1 });
    placeGenerated(spec, 'x');
    await runGlobalSolve();
    const n = roofDeflectionN(spec)!;
    const settled = new Map([...resultsStore.perCase3D].map(([id, r]) => [id, { ...r, displacements: r.displacements.map((d) => ({ ...d, uz: d.uz - 0.04 - 0.003 * modelStore.nodes.get(d.nodeId)!.x })) }]));
    const spy = vi.spyOn(resultsStore, 'perCase3D', 'get').mockReturnValue(settled);
    try { expect(Math.abs(roofDeflectionN(spec)! - n)).toBeLessThanOrEqual(1); } finally { spy.mockRestore(); }
  }, 120_000);

  it('of a shed is its roof\'s, not the sway or the settling of what carries it; null before a solve', async () => {
    const shed = (clear_height_m: number): GeneratedSpec => parseShed({ span_m: 20, bay_m: 6, frames: 3, clear_height_m, dead_load: 0.35, live_load: 1, truss: { kind: 'pratt', web: 'pratt', depth_m: 2, panels_per_half: 4 }, profiles: { chord: 'CF SHS 120x120x4', diagonal: 'CF SHS 70x70x3', post: 'CF SHS 100x100x3' } }).spec;
    const low = shed(5);
    expect(hasRoof(low)).toBe(true);
    placeGenerated(low, 'x');
    expect(roofDeflectionN(low)).toBeNull();
    await runGlobalSolve();
    const a = roofDeflectionN(low)!;
    expect(a).toBeGreaterThan(200);
    modelStore.clear(); resultsStore.clear();
    const high = shed(9);
    placeGenerated(high, 'x');
    await runGlobalSolve();
    expect(roofDeflectionN(high)! / a).toBeGreaterThan(0.85);
    expect(roofDeflectionN(high)! / a).toBeLessThan(1.15);
  }, 240_000);

  it('takes the snow arrangements that exclude each other one at a time, at the worst of them', async () => {
    const { spec } = parseShed({ span_m: 20, bay_m: 6, frames: 2, clear_height_m: 5, dead_load: 0.35, live_load: 1, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 3 }, site: { place: 'Neuquén, Neuquén', wind_speed_m_s: 55, exposure: 'C', altitude_m: 270, ground_snow_kn_m2: 1.5, seismic_zone: 2, soil: 'SD' }, interpretation: 'x' });
    placeGenerated(spec, 'x');
    const snow = modelStore.loadCases.filter((c) => c.type === 'S' && c.alternatives && c.snowBasis !== 'flatRoof').map((c) => c.id);
    expect(snow.length).toBeGreaterThan(1);
    expect(modelStore.loadCases.some((c) => c.snowBasis === 'flatRoof')).toBe(true);
    await runGlobalSolve();
    const solved = new Map(resultsStore.perCase3D);
    const spy = vi.spyOn(resultsStore, 'perCase3D', 'get');
    const withOnly = (keep: readonly number[]) => {
      spy.mockReturnValue(new Map([...solved].map(([id, r]) => [id, snow.includes(id) && !keep.includes(id) ? { ...r, displacements: r.displacements.map((d) => ({ ...d, uz: 0 })) } : r])));
      return roofDeflectionN(spec)!;
    };
    try {
      const alone = snow.map((id) => withOnly([id]));
      expect(withOnly(snow)).toBe(Math.min(...alone));
      expect(Math.min(...alone)).toBeLessThan(withOnly([]));
    } finally { spy.mockRestore(); }
  }, 240_000);
});

describe('an option and the deflection asked for', () => {
  const row = { label: '', summary: '', kg: 1, perM2: 1, code: 'cirsoc301-2018' as const, worst: 0.9, converged: true, unresolved: [], pending: 0 };
  it('passes at the limit, not past it, nor unread against one; with none asked, it is not judged by it', () => {
    expect(passes({ ...row, deflection: { n: 300, limit: 300 } })).toBe(true);
    expect(passes({ ...row, deflection: { n: 299, limit: 300 } })).toBe(false);
    expect(overDeflection({ deflection: { n: 299, limit: 300 } })).toBe(true);
    expect(passes({ ...row, deflection: null, deflectionUnread: true })).toBe(false);
    expect(passes({ ...row, deflection: { n: 100, limit: 0 } })).toBe(true);
  });

  it('just past the limit is not rounded up to it, and exactly at it is not rounded below', () => {
    expect([299.6, 299.999, 300, 300 - 1e-10, 300.4].map(wholeDivisor)).toEqual([299, 299, 300, 300, 300]);
    expect(overDeflection({ deflection: { n: wholeDivisor(299.6), limit: 300 } })).toBe(true);
  });
});
