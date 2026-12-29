import { beforeAll, describe, expect, it } from 'vitest';
import { TRUSS_KINDS } from '../../engine/generators/truss-topology';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { setWorkingCountry } from '../../store/working-country';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { placeGenerated } from '../generated-place';

const SITE = { place: 'Salt Lake City, Utah', wind_speed_m_s: 47, exposure: 'C', ground_snow_kn_m2: 2, sds_g: 0.9, sd1_g: 0.4, s1_g: 0.45, tl_s: 8 };
beforeAll(async () => { await initSolver(); });

describe('the least shed there is, of two frames, stands under every load and combination', () => {
  it.each(TRUSS_KINDS.flatMap((kind) => [[kind, false], [kind, true]] as const))('%s, one slope: %s', async (kind, monopitch) => {
    uiStore.analysisMode = 'pro';
    setWorkingCountry('US');
    modelStore.clear();
    historyStore.clear();
    resultsStore.clear();
    const o = outcomeFromToolCall('create_shed', { span_m: 10, bay_m: 4, frames: 2, clear_height_m: 4, truss: { kind, monopitch }, columns: { kind: 'solid' }, site: SITE, interpretation: 'x' }, undefined, true);
    if (o?.kind !== 'generated') throw new Error(`create_shed answered ${o?.kind}`);
    placeGenerated(o.spec, '2026-12-25T00:00:00Z');
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    expect(modelStore.model.combinations.length).toBeGreaterThan(5);
    expect(resultsStore.perCombo3D.size).toBe(modelStore.model.combinations.length);
    for (const r of resultsStore.perCombo3D.values()) expect(Math.max(...r.displacements.map((d) => Math.hypot(d.ux, d.uy, d.uz)))).toBeLessThan(1);
    const z = (id: number) => modelStore.nodes.get(id)!.z ?? 0, x = (id: number) => modelStore.nodes.get(id)!.x, y = (id: number) => modelStore.nodes.get(id)!.y;
    const high = [...modelStore.elements.values()].filter((e) => x(e.nodeI) === x(e.nodeJ) && y(e.nodeI) !== y(e.nodeJ) && Math.min(z(e.nodeI), z(e.nodeJ)) < 0.01);
    for (const e of high) expect([...modelStore.nodes.values()].some((n) => n.x === x(e.nodeI) && (n.z ?? 0) > Math.max(z(e.nodeI), z(e.nodeJ)) + 0.05) || kind === 'rolledPortal', 'a brace from the ground ends at a column head').toBe(true);
  }, 30_000);
});
