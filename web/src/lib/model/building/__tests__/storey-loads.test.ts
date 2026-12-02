import { describe, it, expect, beforeEach } from 'vitest';
import { historyStore, modelStore } from '../../../store';
import type { Level } from '../../grid';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { placeSlabOnPlan } from '../slab-on-plan';
import { setStoreyLoad, storeyLoad } from '../storey-loads';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import { preparePlatesForAnalysis } from '../../../store/physical-plates';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
const corners: Array<[number, number]> = [[0, 0], [6, 0], [6, 4], [0, 4]];

function frame() {
  modelStore.setGrid({ axes: [], levels });
  for (const [x, y] of corners) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
  corners.forEach(([x, y], i) => { const [x2, y2] = corners[(i + 1) % 4]!; placeBeamOnPlan({ a: { x, y }, b: { x: x2, y: y2 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 }); });
}

const fromStorey = (kind: 'surface3d' | 'distributed3d') => modelStore.model.loads.filter((l) => l.type === kind && (l.data as { fromDef?: number }).fromDef !== undefined);

describe('a storey\'s load', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('stated before its slabs are drawn goes onto the beams, and onto the slab once there is one', () => {
    frame();
    expect(setStoreyLoad(levels[1]!, 'live', 3)).toBe(true);
    expect(storeyLoad(levels[1]!, 'live')).toBe(3);
    syncDefinedLoadsForAnalysis();
    expect(fromStorey('distributed3d').length, 'no slab yet: two-way onto the four beams').toBeGreaterThan(0);
    expect(fromStorey('surface3d')).toHaveLength(0);
    placeSlabOnPlan({ corners: corners.map(([x, y]) => ({ x, y })), level: levels[1]!, thickness: 0.15, materialId: 1 });
    expect(preparePlatesForAnalysis().ok).toBe(true);
    syncDefinedLoadsForAnalysis();
    expect(fromStorey('surface3d').length, 'the slab carries it').toBeGreaterThan(0);
    expect(fromStorey('distributed3d'), 'and the beams no longer take it straight').toHaveLength(0);
  });
});
