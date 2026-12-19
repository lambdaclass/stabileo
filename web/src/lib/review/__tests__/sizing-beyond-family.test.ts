import { describe, it, expect, beforeAll } from 'vitest';
import { parseShed } from '../../ai/capabilities/parametric';
import { placeGenerated } from '../../ai/generated-place';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { autoSizeSteel, type SizingPass } from '../auto-size';
import { seniorReviewWithSheet } from '../senior-review';
import { catalogueProfileOf } from '../../store/steel-optimise.svelte';

beforeAll(async () => { await initSolver(); });

describe('sizing a section a few of its members outgrow', () => {
  it('moves the members no profile of the family passes to a section of their own, sizes them in a stiffer family, and the rest stay light', { timeout: 600_000 }, async () => {
    uiStore.analysisMode = 'pro';
    modelStore.clear(); historyStore.clear();
    const { spec, topology } = parseShed({ span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } });
    placeGenerated(spec, '2026-12-08T10:00:00Z');
    const ids = [...modelStore.elements.keys()].sort((a, b) => a - b);
    const purlins = ids.filter((_, k) => topology.members[k]?.role === 'purlin');
    const purlinSection = modelStore.elements.get(purlins[0]!)!.sectionId;
    const all = purlins.filter((id) => modelStore.elements.get(id)!.sectionId === purlinSection);
    const loaded = all.slice(0, 2);
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
    for (const id of loaded) {
      const e = modelStore.elements.get(id)!;
      const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      const L = Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
      modelStore.addPointLoadOnElement3D(id, L / 2, -120, -120, dead);
    }
    expect(await runGlobalSolve()).toMatchObject({ ok: true });

    const passes: SizingPass[] = [];
    const run = await autoSizeSteel((p) => passes.push(p));
    expect(run.converged).toBe(true);
    expect(passes.flatMap((p) => p.unresolved)).toEqual([]);
    const beyond = passes.flatMap((p) => p.split).filter((s) => s.why === 'beyond');
    expect(beyond[0]).toMatchObject({ of: all.length });
    expect(beyond[0]!.moved).toBeLessThan(all.length / 2);

    const familyOf = (id: number) => catalogueProfileOf(modelStore.sections.get(modelStore.elements.get(id)!.sectionId))!.family;
    const start = familyOf(all.at(-1)!);
    expect(start).toBe('UPN');
    for (const id of loaded) expect(familyOf(id)).not.toBe('UPN');
    expect(new Set(loaded.map((id) => modelStore.elements.get(id)!.sectionId)).size).toBe(1);
    expect(modelStore.elements.get(loaded[0]!)!.sectionId).not.toBe(modelStore.elements.get(all.at(-1)!)!.sectionId);
    for (const id of loaded) expect(modelStore.elements.get(id)!.tensionConnection?.i).toMatchObject({ kind: 'welded', connected: 'all' });

    const r = await seniorReviewWithSheet();
    expect(r.items.filter((i) => i.key.startsWith('steel-') && (i.status === 'fail' || i.key === 'steel-held'))).toEqual([]);
  });
});
