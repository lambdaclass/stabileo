import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { placeSlabOnPlan } from '../slab-on-plan';
import { syncSubgradeSprings } from '../subgrade';
import { preparePlatesForAnalysis } from '../../../store/physical-plates';
import type { Level } from '../../grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];

describe('a slab on grade', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('rests on vertical springs that add up to k times its area, written again for each mesh without piling up', () => {
    const r = placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level: levels[0]!, thickness: 0.15, materialId: 1, typology: 'onGrade' });
    const g = modelStore.model.groups.get(r.groupId!)!;
    modelStore.setGroupData(g.id, { ...(g.data ?? {}), subgrade: 40_000 });
    preparePlatesForAnalysis();
    const n = syncSubgradeSprings();
    expect(n).toBeGreaterThan(4);
    const total = [...modelStore.supports.values()].reduce((s, sp) => s + ((sp.type === 'spring3d' ? sp.kz : 0) ?? 0), 0);
    expect(total).toBeCloseTo(40_000 * 30, 3);
    const version = modelStore.modelVersion;
    expect(syncSubgradeSprings()).toBe(n);
    expect(modelStore.modelVersion, 'run again on the same mesh, it changes nothing, or live calc would never rest').toBe(version);
    expect(modelStore.supports.size).toBe(n);
  });
});
