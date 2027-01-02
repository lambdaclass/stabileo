import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { planIntersection, polygonArea, type PlanPolygon } from '../../engine/physical/physical-frame';
import { architecture } from '../../store/architecture';
import { currentBuilding, startBuilding } from '../project';
import { addOpening, addRoof, addRoomsEverywhere, addWall } from '../edit-architecture';
import { addBeam, addColumn, addSlab } from '../edit-structure';
import { planDrawing, sectionDrawing } from '../views';

const area = (ps: readonly PlanPolygon[]) => ps.reduce((s, p) => s + polygonArea(p), 0);
const levels = () => currentBuilding().levels;
const wall = (ax: number, ay: number, bx: number, by: number, c = 'bim-w20') => addWall({ a: { x: ax, y: ay }, b: { x: bx, y: by }, levelId: levels()[0]!.id, topLevelId: levels()[1]!.id, constructionId: c, exterior: true });
let front = '';

beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  startBuilding({ storeys: 1, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
  front = wall(0, 0, 8, 0); wall(8, 0, 8, 5); wall(8, 5, 0, 5); wall(0, 5, 0, 0);
  addOpening(front, 'bim-d90', 1.5); addOpening(front, 'bim-v180', 5.5);
});

describe('the plan', () => {
  const plan = () => planDrawing(currentBuilding(), levels()[0]!.id, { types: architecture().openingTypes });
  it('cuts the walls through their doors and windows, drawn once each', () => {
    const d = plan(), walls = d.areas.filter((a) => a.tone === 'masonry');
    expect(walls.reduce((s, a) => s + area(a.polygons), 0)).toBeCloseTo(0.21 * (2 * 8 + 2 * 5) - 0.21 * (0.9 + 1.8), 6);
    for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) expect(area(planIntersection(walls[i]!.polygons, walls[j]!.polygons))).toBeCloseTo(0, 9);
    expect(d.arcs).toHaveLength(1);
    expect(d.arcs[0]!.r).toBeCloseTo(0.9, 9);
  });
  it('names each room with its area, at a point inside it', () => {
    addRoomsEverywhere(levels()[0]!.id, 'Estar');
    const d = plan(), [l] = d.labels;
    expect(l).toMatchObject({ text: '001 Estar', area: expect.closeTo(7.79 * 4.79, 6) });
    expect(l!.at[0]).toBeGreaterThan(0.105); expect(l!.at[0]).toBeLessThan(7.895);
    expect(l!.at[1] - l!.tall![0]).toBeCloseTo(0.105, 6); expect(l!.at[1] + l!.tall![1]).toBeCloseTo(4.895, 6);
    expect(l!.wide! / 2).toBeCloseTo(Math.min(l!.at[0] - 0.105, 7.895 - l!.at[0]), 6);
  });
  it('draws the beams of its ceiling dashed, and none of another storey', () => {
    addColumn({ x: 0, y: 0 }, levels()[0]!.id, 0.3, 0.3); addColumn({ x: 8, y: 0 }, levels()[0]!.id, 0.3, 0.3);
    addBeam({ x: 0, y: 0 }, { x: 8, y: 0 }, levels()[1]!.id, 0.2, 0.5);
    expect(plan().lines.filter((l) => l.stroke === 'over')).toHaveLength(1);
    expect(planDrawing(currentBuilding(), levels()[1]!.id).lines.filter((l) => l.stroke === 'over')).toHaveLength(0);
  });
});

describe('the section', () => {
  const cut = (b: { a: { x: number; y: number }; b: { x: number; y: number } }, depth = 10) => sectionDrawing(currentBuilding(), { ...b, depth });
  const across = { a: { x: 5.5, y: -1 }, b: { x: 5.5, y: 6 } };
  it('cuts the window out of the wall it passes through', () => {
    const d = cut(across), walls = d.areas.filter((a) => a.tone === 'masonry');
    expect(walls.reduce((s, a) => s + area(a.polygons), 0)).toBeCloseTo(0.21 * (3 - 1.1) + 0.21 * 3, 6);
  });
  it('shows what lies beyond the line on the side it looks to, and nothing behind it', () => {
    const left = cut(across).areas.filter((a) => a.tone === 'seen'), right = cut({ a: across.b, b: across.a }).areas.filter((a) => a.tone === 'seen');
    const w = currentBuilding().elements.find((e) => e.mark === 'MA4')!.uid, e = currentBuilding().elements.find((x) => x.mark === 'MA2')!.uid;
    expect(left.some((a) => a.uid === w)).toBe(true); expect(left.some((a) => a.uid === e)).toBe(false);
    expect(right.some((a) => a.uid === e)).toBe(true); expect(right.some((a) => a.uid === w)).toBe(false);
  });
  it('is no deeper than asked', () => expect(cut(across, 1).areas.filter((a) => a.uid === currentBuilding().elements.find((e) => e.mark === 'MA4')!.uid)).toEqual([]));
  it('cuts a slab as its thickness and a gable roof as its slopes', () => {
    addSlab([{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 5 }, { x: 0, y: 5 }], levels()[1]!.id, 0.15);
    addRoof({ levelId: levels()[1]!.id, outline: [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 5 }, { x: 0, y: 5 }], slopes: [30, 0, 30, 0], offset: 0, constructionId: 'bim-r1' });
    const d = cut(across), of = (kind: string) => area(d.areas.filter((a) => a.uid === currentBuilding().elements.find((e) => e.kind === kind)!.uid && a.tone !== 'seen').flatMap((a) => a.polygons));
    expect(of('slab')).toBeCloseTo(0.15 * 5, 6);
    expect(of('roof')).toBeCloseTo((0.101 / Math.cos(Math.PI / 6)) * 5, 3);
    expect(d.high).toBeCloseTo(3 + 2.5 * Math.tan(Math.PI / 6) + 0.101 / Math.cos(Math.PI / 6), 6);
  });
  it('stays within its own line', () => {
    const d = cut({ a: { x: 5.5, y: 1 }, b: { x: 5.5, y: 4 } });
    expect(Math.min(...d.areas.flatMap((a) => a.polygons.flatMap((p) => p.outer.map((q) => q[0]))))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...d.areas.flatMap((a) => a.polygons.flatMap((p) => p.outer.map((q) => q[0]))))).toBeLessThanOrEqual(3);
  });
});
