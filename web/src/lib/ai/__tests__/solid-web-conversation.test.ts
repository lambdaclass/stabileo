import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { setWorkingCountry } from '../../store/working-country';
import { compactSnapshotForAi } from '../build-model';
import { placeGenerated } from '../generated-place';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { modelSummary } from '../capabilities/model-summary';
import { roofParts } from '../capabilities/changes/roofs';

beforeAll(async () => { await initSolver(); }, 60_000);

const now = () => ({ ...(compactSnapshotForAi(modelStore.snapshot() as never) as object), analysisMode: '3d' }) as unknown as Record<string, never>;
const edit = (...changes: unknown[]) => {
  const o = outcomeFromToolCall('edit_model', { changes, interpretation: 'x' }, now() as never, true);
  if (o?.kind !== 'snapshot') throw new Error(`answered ${o?.kind}`);
  modelStore.restore(o.snapshot as never);
  return o.changeSummary!;
};

/** A 24 × 24 m steel shed in Salt Lake City, asked for in one message and changed in three more. */
describe('a shed whose columns, and then whose trusses, are asked for in solid web', () => {
  beforeAll(() => {
    uiStore.analysisMode = 'pro';
    setWorkingCountry('US');
    modelStore.clear();
    historyStore.clear();
    resultsStore.clear();
    const o = outcomeFromToolCall('create_shed', { span_m: 24, bay_m: 6, frames: 5, clear_height_m: 7, columns: { kind: 'lattice' }, interpretation: 'x',
      site: { place: 'Salt Lake City, Utah', wind_speed_m_s: 47, exposure: 'C', ground_snow_kn_m2: 2, sds_g: 0.9, sd1_g: 0.4, s1_g: 0.45, tl_s: 8 } } as never, undefined, true);
    if (o?.kind !== 'generated') throw new Error('no shed');
    placeGenerated(o.spec, '2026-12-25T00:00:00Z');
  });
  const live = () => { const c = modelStore.model.loadCases.find((x) => x.type === 'Lr')!.id; return resultsStore.perCase3D.get(c)!.reactions.reduce((s, r) => s + r.fz, 0); };

  it('"make the columns solid I profiles instead of latticed ones"', () => {
    expect(modelSummary(now())).toMatch(/Trusses: 5, of \d+ members; where: \{part: "truss"\}/);
    expect(edit({ do: 'replace', what: 'member', where: { part: 'column' }, data: { section: 'HEB 300' } })).toMatch(/^Members \+\d+ −\d+/);
    expect(modelSummary(now())).toMatch(/none latticed/);
  });

  it('"can you make the trusses solid-web beams of constant section?"', async () => {
    edit({ do: 'replace', what: 'member', where: { part: 'truss' }, data: { section: 'IPE 500' } });
    expect(modelSummary(now())).toMatch(/Solid-web rafters: \d+ sloped members/);
    expect(modelSummary(now())).not.toMatch(/Trusses:/);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    expect(live()).toBeCloseTo(0.958 * 24 * 24, 0);
  }, 60_000);

  it('"and of variable section?"', async () => {
    const before = live(), summary = edit({ do: 'set', what: 'member', where: { part: 'rafter' }, data: { taper: { stations: [{ at: 0, h: 0.7 }, { at: 1, h: 0.4 }] } } });
    expect(summary).toMatch(/Tapered beams and columns: 10/);
    const depth = (x: number) => { const e = [...modelStore.elements.values()].find((m) => { const [a, b] = [m.nodeI, m.nodeJ].map((n) => modelStore.nodes.get(n)!); return m.type === 'frame' && a!.y === 0 && b!.y === 0 && a!.z !== b!.z && Math.abs((a!.x + b!.x) / 2 - x) < Math.abs(a!.x - b!.x) / 2; })!; return modelStore.sections.get(e.sectionId)!.h; };
    expect(depth(0.2)).toBeCloseTo(0.7, 3);
    expect(depth(23.8)).toBeCloseTo(0.7, 3);
    expect(modelSummary(now())).toMatch(/tapered along their length, to/);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    expect(live()).toBeCloseTo(before, 3);
  }, 60_000);

  it('"then in steps, so the sheet can check them"', () => {
    edit({ do: 'set', what: 'member', where: { part: 'rafter' }, data: { stepped: ['IPE 500', 'IPE 400', 'IPE 300'] } });
    const { rafters } = roofParts(now() as never, true);
    expect([...rafters].every((id) => modelStore.elements.get(id)!.variableSection === undefined)).toBe(true);
    expect(new Set([...rafters].map((id) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)!.name))).toEqual(new Set(['IPE 500', 'IPE 400', 'IPE 300']));
  });
});
