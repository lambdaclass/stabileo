import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { architecture } from '../../store/architecture';
import type { PlanPicture } from '../../engine/architecture/architecture';
import { currentBuilding, startBuilding } from '../project';
import { addPicture, MOST_PICTURES, movePicture, removePicture, scalePicture, updatePicture, type ReadPage } from '../pictures';
import type { P2 } from '../wall-bodies';

const page = (image = 'data:image/jpeg;base64,AAAA'): ReadPage => ({ name: 'Planta', image, width: 1600, height: 1000 });
const only = (): PlanPicture => architecture().pictures![0]!;
const level = () => currentBuilding().levels[0]!.id;
const pixelOf = (p: PlanPicture, q: P2) => [(q.x - p.x) / p.scale, (p.y - q.y) / p.scale] as const;
const add = (): string => { const r = addPicture(level(), page()); if ('problem' in r) throw new Error(r.problem); return r.id; };

beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  startBuilding({ storeys: 2, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
});

describe('a picture under the plan', () => {
  it('measures what was said between the two points, and the first stays over the same pixel', () => {
    const id = add(), a = { x: 2, y: 3 }, b = { x: 6, y: 6 }, [ax, ay] = pixelOf(only(), a), [bx, by] = pixelOf(only(), b);
    expect(only().scaled).toBeUndefined();
    expect(scalePicture(id, a, b, 12.5)).toBe(true);
    const p = only(), at = (x: number, y: number) => ({ x: p.x + x * p.scale, y: p.y - y * p.scale }), A = at(ax, ay), B = at(bx, by);
    expect(A.x).toBeCloseTo(2, 9); expect(A.y).toBeCloseTo(3, 9);
    expect(Math.hypot(B.x - A.x, B.y - A.y)).toBeCloseTo(12.5, 9);
    expect(p.scaled).toBe(true);
  });
  it('is left as it was by two equal points or a length that says nothing', () => {
    const id = add(), before = JSON.stringify(only());
    for (const [b, m] of [[{ x: 1, y: 1 }, 5], [{ x: 4, y: 1 }, 0], [{ x: 4, y: 1 }, -2], [{ x: 4, y: 1 }, NaN]] as const) expect(scalePicture(id, { x: 1, y: 1 }, b, m)).toBe(false);
    expect(JSON.stringify(only())).toBe(before);
  });
  it('moves without changing its scale, and the building never counts it', () => {
    const count = currentBuilding().elements.length, id = add(), { x, y, scale } = only();
    movePicture(id, { x: 1, y: 1 }, { x: 4, y: -1 });
    expect([only().x - x, only().y - y, only().scale]).toEqual([3, -2, scale]);
    updatePicture(id, { hidden: true }); expect(only().hidden).toBe(true);
    expect(currentBuilding().elements).toHaveLength(count);
  });
  it('does not weigh a project down: past the limit it is refused and nothing changes', () => {
    const big = 'x'.repeat(MOST_PICTURES / 2 + 1);
    expect(addPicture(level(), page(big))).toHaveProperty('id');
    expect(addPicture(level(), page(big))).toEqual({ problem: 'tooBig' });
    expect(architecture().pictures).toHaveLength(1);
    removePicture(only().id); expect(architecture().pictures ?? []).toHaveLength(0);
  });
  it('is saved with the project and undone as one step', () => {
    add(); const saved = JSON.stringify(modelStore.snapshot()); expect(saved).toContain('"pictures"');
    historyStore.undo(); expect(architecture().pictures ?? []).toHaveLength(0);
  });
});
