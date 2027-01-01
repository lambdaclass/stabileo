import { afterEach, describe, expect, it } from 'vitest';
import type { BuildingSpec } from '../../../pro/ai-building/spec';
import { parsePlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { outcomeFromToolCall } from '../../capabilities/build-model';
import { predimensionBuilding } from '../building-sizes';
import { predimensionPlanBuilding } from '../plan-sizes';
import { bayWeight, columnFloorLoad, rcColumn, type StatedLoads } from '../predimension';
import { KNOWLEDGE_CODES, type KnowledgeCode } from '../rules';
import { historyStore, modelStore, uiStore } from '../../../store';
import { setStoreyLoad } from '../../../model/building/storey-loads';

const AR: KnowledgeCode = 'cirsoc-201-2025';
const all = (n: number) => Array.from({ length: n * n }, (_, k) => [Math.floor(k / n), k % n] as [number, number]);
const grid = (span: number, storeys: number, dead: number, live: number) => {
  const ax = [0, 1, 2, 3].map((i) => i * span), beams = [0, 1, 2, 3].flatMap((k) => [{ from: [0, k], to: [3, k] }, { from: [k, 0], to: [k, 3] }]);
  return { axes_x: ax, axes_y: ax, levels: [{ name: 'PB', elevation: 0 }, ...Array.from({ length: storeys }, (_, k) => ({ name: `P${k + 1}`, elevation: 3 * (k + 1), columns: all(4), beams, slabs: all(3) }))], dead_load: dead, live_load: live, predimension: true };
};
const placed = (call: ReturnType<typeof grid>) => (outcomeFromToolCall('create_building', call, undefined, true) as { spec: BuildingSpec }).spec;
/** The steel a tied column needs under a centred load, 22.4.2 with Table 21.2.2: written apart from the rule. */
const steelFor = (puKn: number, side: number, fc = 25, fy = 420) => (puKn / 1000 / (0.65 * 0.8 * side * side) - 0.85 * fc) / (fy - 0.85 * fc);

afterEach(() => { modelStore.clear(); historyStore.clear(); });

describe('the floor a column is sized for', () => {
  const beam = { b: 0.2, h: 0.5 };
  const floor = (average: number, s: StatedLoads, bay: [number, number], slab: number, b = beam, code: KnowledgeCode = AR) => columnFloorLoad(average, s, bayWeight(bay, slab, b, AR), code);

  it('is the building\'s own where it weighs more than the rule\'s average, and the average otherwise', () => {
    expect(floor(10, { deadLoad: 2.5, liveLoad: 5 }, [6, 6], 0.14)).toBeCloseTo(25 * (0.14 + (0.2 * 0.36 * 12) / 36) + 7.5, 9);
    expect(floor(10, { deadLoad: 1, liveLoad: 2 }, [6, 6], 0.12)).toBe(10);
    expect(floor(8, { deadLoad: 2.5, liveLoad: 2 }, [5, 5], 0.13, { b: 0.2, h: 0.45 })).toBeGreaterThan(8);
  });

  it('counts each weight once, in service: the slab over the bay, the beams only below it, and the loads as they are stated', () => {
    const [slab, below, dead, live] = [25 * 0.14, (25 * 0.2 * (0.5 - 0.14) * (6 + 6)) / (6 * 6), 2.5, 5];
    expect([slab, below, slab + below + dead + live].map((x) => +x.toFixed(6))).toEqual([3.5, 0.6, 11.6]);
    expect(floor(10, { deadLoad: dead, liveLoad: live }, [6, 6], 0.14)).toBeCloseTo(11.6, 9);
    expect(floor(0, { deadLoad: dead, liveLoad: live }, [6, 6], 0.5)).toBeCloseTo(25 * 0.5 + dead + live, 9);
    const n = (11.6 * 36 * 4) / 1000, area = (2.1 * n) / (0.01 * 420 + 0.85 * 25);
    expect([n, Math.sqrt(area)].map((x) => +x.toFixed(3))).toEqual([1.67, 0.371]);
    expect(rcColumn(36, 4, { code: AR, floorLoadKnM2: 11.6 }).value).toBe(0.4);
    expect(rcColumn(36, 4, { code: AR }).value).toBe(0.35);
  });

  it('takes a load of zero, or one left out, for no load: what is stated still counts', () => {
    for (const s of [{ liveLoad: 7.5 }, { deadLoad: 0, liveLoad: 7.5 }, { deadLoad: 7.5 }, { deadLoad: 7.5, liveLoad: 0 }]) expect(floor(10, s, [6, 6], 0.14)).toBeCloseTo(11.6, 9);
    for (const s of [{}, { deadLoad: 0, liveLoad: 0 }, { deadLoad: 3 }]) expect(floor(10, s, [6, 6], 0.14)).toBe(10);
  });

  it('is the average under every code it was not measured with', () => {
    for (const code of KNOWLEDGE_CODES.filter((c) => c !== AR)) expect(floor(10, { deadLoad: 3, liveLoad: 7.5 }, [6, 6], 0.14, beam, code), code).toBe(10);
  });
});

describe('the columns of a building the AI sizes', () => {
  it('are today\'s, whatever it is loaded with: its own loads are asked for, never taken by themselves', () => {
    for (const [span, n, live] of [[4, 2, 2], [6, 10, 2.5], [6, 10, 5]] as const) {
      const s = placed(grid(span, n, 2.5, live)), now = predimensionBuilding(s);
      expect(s.column).toEqual(now.column);
      expect(now).toEqual(predimensionBuilding({ ...s, deadLoad: undefined, liveLoad: undefined }));
      expect(predimensionBuilding(s, 'aci-318-19', { ownLoads: true })).toEqual(predimensionBuilding(s, 'aci-318-19'));
    }
  });

  it('for a file room stop needing more than 3 % of steel, where today\'s need over 4 %, and only the columns change', () => {
    for (const [span, n] of [[6, 4], [6, 10]] as const) {
      const s = placed(grid(span, n, 2.5, 5)), asked = predimensionBuilding(s, AR, { ownLoads: true });
      const floor = 25 * (s.slabThickness + (s.beam.b * (s.beam.h - s.slabThickness) * 2) / span);
      const pu = (side: number) => (1.2 * (floor + 2.5 + 25 * side * side * 3 / (span * span)) + 1.6 * 5) * span * span * n;
      expect(steelFor(pu(s.column.b), s.column.b), `${span} m, ${n}`).toBeGreaterThan(0.04);
      expect(steelFor(pu(asked.column.b), asked.column.b), `${span} m, ${n}`).toBeLessThan(0.03);
      expect({ ...asked, column: s.column }).toEqual(predimensionBuilding(s, AR));
    }
  });

  it('never come out smaller, and grow with the load, the storeys and the span', () => {
    const side = (span: number, n: number, live: number, ownLoads: boolean) => predimensionBuilding(placed(grid(span, n, 2.5, live)), AR, { ownLoads }).column.b;
    for (const span of [4, 6]) for (const n of [2, 10]) {
      const own = [2, 5, 7.5].map((live) => side(span, n, live, true));
      expect(own).toEqual([...own].sort((a, b) => a - b));
      for (const [k, live] of [2, 5, 7.5].entries()) expect(own[k]).toBeGreaterThanOrEqual(side(span, n, live, false));
    }
    expect(side(6, 10, 7.5, true)).toBeGreaterThan(side(6, 4, 7.5, true));
    expect(rcColumn(36, 10, { code: AR }).value).toBe(0.55);
  });

  it('take the bay with the largest area where the spans are unequal', () => {
    const s = { ...placed(grid(6, 4, 2.5, 5)), axesX: [0, 4, 12, 17], axesY: [0, 6, 11, 18] }, asked = predimensionBuilding(s, AR, { ownLoads: true });
    const bay: [number, number] = [(8 + 5) / 2, (5 + 7) / 2], floorLoadKnM2 = columnFloorLoad(10, s, bayWeight(bay, asked.slabThickness, asked.beam, AR), AR);
    expect(floorLoadKnM2).toBeGreaterThan(10);
    expect(asked.column.b).toBe(rcColumn(bay[0] * bay[1], 4, { code: AR, floorLoadKnM2, clearHeightM: 3 - asked.beam.h, position: 'corner' }).value);
  });

  it('are the ones stated when the request gives them, whatever it is loaded with', () => {
    const given = { ...grid(6, 4, 2.5, 7.5), predimension: false, column_section: { b: 0.3, h: 0.6 } };
    expect(placed(given).column).toEqual({ b: 0.3, h: 0.6 });
  });

  it('of a model already drafted stay as they were saved, and when a floor changes its use', () => {
    uiStore.analysisMode = 'pro';
    draftBuilding(placed(grid(6, 4, 2.5, 5)));
    const sizes = () => [...modelStore.sections.values()].map((x) => [x.name, x.b, x.h]), before = sizes();
    modelStore.restore(structuredClone(modelStore.snapshot()));
    expect(sizes()).toEqual(before);
    const level = modelStore.grid!.levels.find((l) => l.z === 6)!;
    setStoreyLoad(level, 'live', 2);
    expect(sizes()).toEqual(before);
  });
});

describe('the columns of a building on a plan', () => {
  const at = [0, 6, 12].flatMap((x) => [0, 6, 12].map((y) => [x, y] as [number, number]));
  const levels = Array.from({ length: 9 }, (_, k) => ({ name: `N${k}`, elevation: 3 * k })), up = levels.slice(1);
  const plan = (live: number) => parsePlanBuildingSpec({
    levels, dead_load: 2.5, live_load: live, columns: at.map((p) => ({ at: p, b: 0.3, h: 0.3, from: 'N0', to: 'N8' })),
    beams: up.flatMap((l) => [0, 6, 12].flatMap((k) => [{ level: l.name, from: [0, k], to: [12, k], b: 0.2, h: 0.5 }, { level: l.name, from: [k, 0], to: [k, 12], b: 0.2, h: 0.5 }])),
    slabs: up.flatMap((l) => [3, 9].flatMap((x) => [3, 9].map((y) => ({ level: l.name, at: [x, y], thickness: 0.14 })))),
  } as never);

  it('take their own area at the corner, the edge and inside, with the load of their floors only when asked', () => {
    const s = plan(7.5), now = predimensionPlanBuilding(s, { code: AR }), asked = predimensionPlanBuilding(s, { code: AR, ownLoads: true });
    expect(predimensionPlanBuilding(s)).toEqual(now);
    expect([asked.spec.beams, asked.spec.slabs]).toEqual([now.spec.beams, now.spec.slabs]);
    const side = (r: typeof now, x: number, y: number) => r.spec.columns.find((c) => c.at[0] === x && c.at[1] === y)!.b;
    expect(side(asked, 6, 6)).toBeGreaterThan(side(now, 6, 6));
    expect(side(asked, 6, 6)).toBeGreaterThan(side(asked, 0, 6));
    expect(side(asked, 0, 6)).toBeGreaterThanOrEqual(side(asked, 0, 0));
    for (const [x, y] of at) expect(side(asked, x, y)).toBeGreaterThanOrEqual(side(now, x, y));
    expect(predimensionPlanBuilding(s, { code: 'en-1992-1-1', ownLoads: true })).toEqual(predimensionPlanBuilding(s, { code: 'en-1992-1-1' }));
  });

  type Over = { beams?: (level: string) => unknown[]; slabs?: (level: string) => unknown[]; live?: number };
  const building = (o: Over) => parsePlanBuildingSpec({
    levels, dead_load: 2.5, live_load: o.live ?? 7.5, columns: at.map((p) => ({ at: p, b: 0.3, h: 0.3, from: 'N0', to: 'N8' })),
    beams: up.flatMap((l) => o.beams?.(l.name) ?? [0, 6, 12].flatMap((k) => [{ level: l.name, from: [0, k], to: [12, k], b: 0.2, h: 0.5 }, { level: l.name, from: [k, 0], to: [k, 12], b: 0.2, h: 0.5 }])),
    slabs: up.flatMap((l) => o.slabs?.(l.name) ?? [3, 9].flatMap((x) => [3, 9].map((y) => ({ level: l.name, at: [x, y], thickness: 0.14 })))),
  } as never);
  const sized = (o: Over) => predimensionPlanBuilding(building(o), { code: AR, ownLoads: true }).spec;
  const sideAt = (s: ReturnType<typeof sized>, x: number, y: number) => s.columns.find((c) => c.at[0] === x && c.at[1] === y)!.b;
  /** The side of an inner column for a floor weighed apart from the code under test. */
  const inner = (floorLoadKnM2: number, clear: number) => {
    const size = (extraKn: number) => rcColumn(36, 8, { code: AR, position: 'interior', clearHeightM: clear, floorLoadKnM2, extraKn }).value;
    let side = size(0);
    for (let k = 0; k < 2; k++) side = size(side * side * 25 * 3 * 8);
    return side;
  };

  it('carry the dropped beams they hold where a wider flat one runs elsewhere', () => {
    const wide = (level: string) => [0, 6, 12].flatMap((k) => [{ level, from: [0, k], to: [12, k], b: 0.2, h: 0.5 }, { level, from: [k, 0], to: [k, 12], ...(k === 12 ? { b: 1.5, h: 0.14, flat: true } : { b: 0.2, h: 0.5 }) }]);
    const s = sized({ beams: wide }), slab = s.slabs[0]!.thickness, along = s.beams.find((b) => !b.flat && b.from[1] === b.to[1] && b.from[1] === 6)!, across = s.beams.find((b) => !b.flat && b.from[0] === 6 && b.to[0] === 6)!;
    expect(s.beams.some((b) => b.flat && b.b * b.h > along.b * along.h)).toBe(true);
    const own = 25 * (slab + (6 * (along.b * (along.h - slab) + across.b * (across.h - slab))) / 36) + 10;
    expect(sideAt(s, 6, 6)).toBe(inner(own, 3 - Math.max(...s.beams.map((b) => b.h))));
  });

  it('carry a hollow-core floor for what its planks weigh, and not for as much solid concrete', () => {
    const planks = (level: string) => [3, 9].flatMap((x) => [3, 9].map((y) => ({ level, at: [x, y], thickness: 0.4, type: 'hollowCore' })));
    const s = sized({ slabs: planks }), b = s.beams[0]!, own = 5 + (25 * 12 * b.b * Math.max(0, b.h - 0.4)) / 36 + 10;
    expect(sideAt(s, 6, 6)).toBe(inner(own, 3 - b.h));
    expect(sideAt(s, 6, 6)).toBeLessThan(inner(own + 5, 3 - b.h));
  });

  it('are not charged for a heavier panel they do not hold, and those under it are', () => {
    const one = (level: string) => [3, 9].flatMap((x) => [3, 9].map((y) => ({ level, outline: [[x - 3, y - 3], [x + 3, y - 3], [x + 3, y + 3], [x - 3, y + 3]], thickness: 0.14, ...(x === 9 && y === 9 ? { type: 'waffle', thickness: 0.8 } : {}) })));
    const even = sized({}), s = sized({ slabs: one });
    expect(sideAt(s, 0, 0)).toBe(sideAt(even, 0, 0));
    expect(sideAt(s, 6, 6)).toBeGreaterThan(sideAt(even, 6, 6));
  });

  it('take a slab whose outline is not found for one they could hold', () => {
    const lost = (level: string) => [...[3, 9].flatMap((x) => [3, 9].map((y) => ({ level, at: [x, y], thickness: 0.14 }))), { level, at: [30, 30], thickness: 0.6, type: 'hollowCore' }];
    expect(sideAt(sized({ slabs: lost }), 6, 6)).toBeGreaterThanOrEqual(sideAt(sized({}), 6, 6));
  });
});
