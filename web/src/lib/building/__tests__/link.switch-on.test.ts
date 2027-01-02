import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, tabManager, uiStore } from '../../store';
import { architecture } from '../../store/architecture';
import { storeyHeightOwned } from '../../store/storey-owner';
import { storedCirculations } from '../../model/building/circulation-on-plan';
import { setPhysicalSection } from '../../store/physical';
import { rectSection } from '../../store/rect-section';
import { roomMeasure } from '../building';
import { moveStructure, resizeStructure, sizeOf } from '../edit-structure';
import { exampleHouse, exampleWorks } from '../examples';
import { currentBuilding } from '../project';
import { ownTheStoreys, setStoreyHeight, storeyHeight } from '../storey-height';
import { weightReport, weightsCurrent, syncWeights } from '../weights';
import { today, works } from '../works/records';
import { summaryOf } from '../works/state';

const say = (k: string, p?: Record<string, string | number>) => `${k}${p ? Object.values(p).join('|') : ''}`;
const el = (mark: string, level = 0) => { const b = currentBuilding(), l = b.levels[level]!.id; return b.elements.find((e) => e.mark === mark && e.levelId === l)!; };
const volume = (kind: string) => currentBuilding().elements.filter((e) => e.kind === kind).reduce((s, e) => s + e.volume, 0);
const levels = () => currentBuilding().levels;

beforeEach(() => { modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; tabManager.init(); exampleHouse(say); });

describe('a size changed in BIM', () => {
  it('a column of one storey: the calculation has its section, and it keeps its identity', () => {
    const c = el('C1'), v = modelStore.modelVersion; expect(sizeOf(c)).toEqual({ b: 0.3, h: 0.3 });
    expect(resizeStructure(c, { b: 0.3, h: 0.5 })).toBeNull();
    const now = currentBuilding().byUid.get(c.uid)!; expect(sizeOf(now)).toEqual({ b: 0.3, h: 0.5 }); expect(now.volume / c.volume).toBeCloseTo(5 / 3, 6);
    expect(modelStore.sections.get(modelStore.elements.get(now.piece!.elements[0]!)!.sectionId)).toMatchObject({ b: 0.3, h: 0.5 });
    expect(sizeOf(el('C1', 1))).toEqual({ b: 0.3, h: 0.3 }); expect(modelStore.modelVersion).toBeGreaterThan(v);
    historyStore.undo(); expect(sizeOf(currentBuilding().byUid.get(c.uid)!)).toEqual({ b: 0.3, h: 0.3 });
  });
  it('a beam keeps its top on the level, and a slab its own', () => {
    const v = el('V1', 1), top = v.box![5]; expect(resizeStructure(v, { b: 0.25, h: 0.6 })).toBeNull();
    const now = currentBuilding().byUid.get(v.uid)!; expect(now.mark).toBe('V1'); expect(sizeOf(now)).toEqual({ b: 0.25, h: 0.6 }); expect(now.box![5]).toBeCloseTo(top, 6);
    const l = el('L1', 1), before = l.volume; expect(resizeStructure(l, { thickness: 0.2 })).toBeNull();
    expect(currentBuilding().byUid.get(l.uid)!.volume / before).toBeCloseTo(0.2 / 0.18, 2);
  });
  it('a size nobody builds is refused and nothing changes', () => {
    const s = JSON.stringify(modelStore.snapshot()); for (const x of [{ b: 0, h: 0.3 }, { b: 0.3, h: NaN }, { b: 0.3, h: 9 }]) expect(resizeStructure(el('C1'), x)).toBe('size');
    expect(resizeStructure(el('L1', 1), { thickness: 0.01 })).toBe('size'); expect(JSON.stringify(modelStore.snapshot())).toBe(s);
  });
});

describe('a storey made taller', () => {
  it('everything above moves, what is in it stretches, and its rooms, walls and stair fill it', () => {
    const was = { col: volume('column'), slab: volume('slab'), stair: storedCirculations()[0]!.layout.risers, roof: el('CU1', 2).box!, room: roomMeasure(el('001')).volume, upper: roomMeasure(el('101', 1)).volume, walls: el('MA1').line!, above: el('MA8', 1).line! };
    expect(setStoreyHeight(levels()[0]!.id, 3.4)).toBe(true);
    expect(levels().map((l) => +l.z.toFixed(6))).toEqual([0, 3.4, 6.2]); expect(storeyHeight(levels()[0]!.id)).toBeCloseTo(3.4, 9);
    expect(volume('column') - was.col).toBeCloseTo(6 * 0.09 * 0.6, 6); expect(volume('slab')).toBeGreaterThanOrEqual(was.slab - 1e-6); expect(volume('slab') - was.slab).toBeLessThan(0.2);
    expect(el('MA1').line!.z1 - was.walls.z1).toBeCloseTo(0.6, 6); expect([el('MA8', 1).line!.z0 - was.above.z0, el('MA8', 1).line!.z1 - was.above.z1]).toEqual([expect.closeTo(0.6, 6), expect.closeTo(0.6, 6)]);
    expect(el('CU1', 2).box![2] - was.roof[2]).toBeCloseTo(0.6, 6);
    expect(roomMeasure(el('001')).volume / was.room).toBeCloseTo(3.4 / 2.8, 6); expect(roomMeasure(el('101', 1)).volume).toBeCloseTo(was.upper, 6);
    const s = storedCirculations(); expect(s).toHaveLength(1); expect([s[0]!.circulation.zFrom, s[0]!.circulation.zTo]).toEqual([0, 3.4]); expect(s[0]!.layout.risers).toBeGreaterThan(was.stair); expect(el('E1').kind).toBe('stair');
    for (const n of modelStore.nodes.values()) expect(n.z ?? 0).toBeLessThanOrEqual(6.2 + 1e-6);
    expect(currentBuilding().elements.filter((e) => e.kind === 'room' && e.space === null)).toEqual([]);
  });
  it('and back, it is the same building; one undo step each', () => {
    const look = () => currentBuilding().elements.map((e) => `${e.kind} ${e.mark} ${e.levelId} ${e.volume.toFixed(3)}`).sort(), was = look(), id = levels()[0]!.id, steps = historyStore.getStacks().undo.length;
    setStoreyHeight(id, 3.1); expect(historyStore.getStacks().undo.length).toBe(steps + 1); expect(look()).not.toEqual(was); setStoreyHeight(id, 2.8); expect(look()).toEqual(was);
    setStoreyHeight(id, 3.1); historyStore.undo(); expect(look()).toEqual(was);
  });
  it('from PRO it is the same change, and a height nobody builds is refused', () => {
    ownTheStoreys(); const eaves = el('CU1', 2).box![2]; expect(storeyHeightOwned(levels()[1]!.id, 3.2)).toBe(true); expect(el('CU1', 2).box![2] - eaves).toBeCloseTo(0.4, 6); expect(Math.max(...[...modelStore.nodes.values()].map((n) => n.z ?? 0))).toBeCloseTo(6, 6);
    const s = JSON.stringify(modelStore.snapshot()); expect(setStoreyHeight(levels()[0]!.id, 0.5)).toBe(false); expect(setStoreyHeight(levels()[2]!.id, 3)).toBe(false); expect(JSON.stringify(modelStore.snapshot())).toBe(s);
  });
});

describe('what depends on the structure follows it', () => {
  it('moved in BIM or resized in PRO, the building, its quantities and its weights are those of now', () => {
    const c = el('C3'); syncWeights(); expect(weightsCurrent()).toBe(true);
    expect(moveStructure([c], { x: 0.4, y: 0 })).toBe(1); expect(currentBuilding().byUid.get(c.uid)!.box![0] - c.box![0]).toBeCloseTo(0.4, 6);
    const g = el('V1', 1), before = volume('beam'); setPhysicalSection(g.piece!.groupId!, rectSection(0.2, 0.7)); expect(volume('beam')).toBeGreaterThan(before); expect(sizeOf(currentBuilding().byUid.get(g.uid)!)).toEqual({ b: 0.2, h: 0.7 });
    resizeStructure(el('L1', 1), { thickness: 0.2 }); syncWeights(); expect(weightsCurrent()).toBe(true); expect(weightReport().left).toEqual([]);
  });
  it('the site is told that what it built has changed: by its size, its place and its storey', () => {
    modelStore.clear(); exampleWorks(say); const built = () => summaryOf(works(), currentBuilding(), today()).changed.length; expect(built()).toBe(0);
    resizeStructure(el('C1'), { b: 0.35, h: 0.45 }); expect(built()).toBe(1); historyStore.undo(); expect(built()).toBe(0);
    setStoreyHeight(levels()[0]!.id, 3.3); expect(built()).toBeGreaterThanOrEqual(12); historyStore.undo(); expect(built()).toBe(0);
  });
  it('a project with no building keeps PRO\'s own way with its levels', () => { modelStore.clear(); ownTheStoreys(); modelStore.setGrid({ axes: [], levels: [{ id: 'a', name: 'A', z: 0 }, { id: 'b', name: 'B', z: 3 }] } as never); expect(storeyHeightOwned('a', 4)).toBe(false); expect(architecture().walls).toHaveLength(0); });
});
