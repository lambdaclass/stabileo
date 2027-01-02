import { beforeEach, describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { architecture } from '../../store/architecture';
import { axesStore } from '../../axes/axes.svelte';
import { polygonArea, type PlanPolygon } from '../../engine/physical/physical-frame';
import { bounds } from '../../sheets/primitives';
import { formatGeometry } from '../../sheets/formats';
import { commitArchitecture, currentBuilding, startBuilding } from '../project';
import { addDimension, addFloor, addOpening, addRoof, addRoomsEverywhere, addSection, addWall, moveWalls } from '../edit-architecture';
import { addBeam, addBearingOpening, addColumn, addSlab, makeBearing, removeStructure } from '../edit-structure';
import { addStair, stairsOnPlan } from '../stairs';
import { copyStorey } from '../copy-storey';
import { keptDimensions, outerDimensions } from '../dimensions';
import { hatch, toPaper, withoutHidden } from '../paper';
import { FACADES, behindFirst, facadeLine, planDrawing, sectionDrawing } from '../views';
import { buildingSheets, sheetItems, sheetsDxfZip, sheetsPdfBytes, sheetPicture } from '../sheets';

const levels = () => currentBuilding().levels;
const at = (l: number) => currentBuilding().elements.filter((e) => e.levelId === levels()[l]!.id);
const marks = (l: number, kind: string) => at(l).filter((e) => e.kind === kind).length;
const say = (k: string, p?: Record<string, string | number>) => `${k}${p ? JSON.stringify(p) : ''}`;
const area = (ps: readonly PlanPolygon[]) => ps.reduce((s, p) => s + polygonArea(p), 0);

beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  startBuilding({ storeys: 3, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
});
function house(): string[] {
  const [l0, l1] = levels(), w = (ax: number, ay: number, bx: number, by: number) => addWall({ a: { x: ax, y: ay }, b: { x: bx, y: by }, levelId: l0!.id, topLevelId: l1!.id, constructionId: 'bim-w20', exterior: true });
  const ids = [w(0, 0, 8, 0), w(8, 0, 8, 5), w(8, 5, 0, 5), w(0, 5, 0, 0)];
  addOpening(ids[0]!, 'bim-d90', 2); addOpening(ids[0]!, 'bim-v120', 6); addOpening(ids[1]!, 'bim-v120', 2.5);
  addRoomsEverywhere(l0!.id, 'Estar');
  return ids;
}

describe('a storey on other levels', () => {
  it('goes whole, structure and architecture, in one step', () => {
    house();
    const [l0, l1, l2] = levels();
    for (const [x, y] of [[0, 0], [8, 0], [8, 5], [0, 5]] as const) addColumn({ x, y }, l0!.id, 0.3, 0.3);
    addBeam({ x: 0, y: 0 }, { x: 8, y: 0 }, l1!.id, 0.2, 0.5); addSlab([{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 5 }, { x: 0, y: 5 }], l1!.id, 0.15);
    const before = { bars: modelStore.elements.size, undo: historyStore.canUndo };
    expect(copyStorey(l0!.id, [l1!.id, l2!.id])).toEqual({ architecture: 10, structure: expect.any(Number), other: [] });
    for (const k of [0, 1, 2]) expect([marks(k, 'wall'), marks(k, 'column'), marks(k, 'door'), marks(k, 'window'), marks(k, 'room')]).toEqual([4, 4, 1, 2, 1]);
    for (const k of [1, 2, 3]) expect([marks(k, 'beam'), marks(k, 'slab')]).toEqual([1, 1]);
    const volume = (k: number, kind: string) => at(k).filter((e) => e.kind === kind).reduce((s, e) => s + e.volume, 0);
    for (const [kind, k] of [['wall', 0], ['column', 0], ['slab', 1], ['beam', 1]] as const) expect(volume(k + 1, kind), kind).toBeCloseTo(volume(k, kind), 6);
    expect(new Set(at(1).concat(at(0), at(2)).map((e) => e.uid)).size).toBe(at(0).length + at(1).length + at(2).length);
    historyStore.undo();
    expect([modelStore.elements.size, marks(1, 'wall'), marks(1, 'column')]).toEqual([before.bars, 0, 0]);
  });
  it('a bearing wall takes its doors and windows along', () => {
    const [id] = house(), [l0, l1] = levels();
    makeBearing(id!);
    const wall = at(0).find((e) => e.source === 'structure' && e.kind === 'wall')!;
    addBearingOpening(wall.uid, 'bim-v60', 4);
    const now = at(0).find((e) => e.uid === wall.uid)!;
    copyStorey(l0!.id, [l1!.id]);
    const over = at(1).find((e) => e.source === 'structure' && e.kind === 'wall')!;
    expect(at(1).filter((e) => e.opening && e.host === over.uid).map((e) => e.typeName).sort()).toEqual(at(0).filter((e) => e.opening && e.host === wall.uid).map((e) => e.typeName).sort());
    expect(over.volume).toBeCloseTo(now.volume, 6);
  });
  it('says where the storey has another height, and there takes only the architecture, to its own', () => {
    house();
    const [l0, l1] = levels(), grid = modelStore.grid!;
    addColumn({ x: 0, y: 0 }, l0!.id, 0.3, 0.3);
    modelStore.setGrid({ ...grid, levels: grid.levels.map((l, i) => (i >= 2 ? { ...l, z: l.z + 1 } : l)) });
    expect(copyStorey(l0!.id, [l1!.id])).toMatchObject({ structure: 0, architecture: 5, other: [levels()[1]!.name] });
    expect(at(1).find((e) => e.kind === 'wall')!.line!.z1 - levels()[1]!.z).toBeCloseTo(4, 9);
  });
  it('copied again it replaces the architecture and does not double the structure', () => {
    house(); const [l0, l1] = levels();
    addColumn({ x: 0, y: 0 }, l0!.id, 0.3, 0.3);
    copyStorey(l0!.id, [l1!.id]); copyStorey(l0!.id, [l1!.id]);
    expect([marks(1, 'wall'), marks(1, 'column'), marks(1, 'room')]).toEqual([4, 1, 1]);
  });
});

describe('dimensions', () => {
  it('each side is measured by its corners and openings, which add up to the whole', () => {
    house();
    const all = outerDimensions(currentBuilding(), levels()[0]!.id), len = (d: { a: { x: number; y: number }; b: { x: number; y: number } }) => Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y);
    const t = 0.21, front = all.filter((d) => d.a.y < 0 && d.b.y < 0);
    expect(front.map(len).sort((a, b) => a - b).map((v) => Number(v.toFixed(3)))).toEqual([0.9, 1.2, 1.55 + t / 2, 1.4 + t / 2, 2.95, 8 + t].map((v) => Number(v.toFixed(3))).sort((a, b) => a - b));
    const sides = [all.filter((d) => d.a.y < 0 && d.b.y < 0), all.filter((d) => d.a.y > 5 && d.b.y > 5), all.filter((d) => d.a.x > 8 && d.b.x > 8 && Math.abs(d.a.x - d.b.x) < 1e-9), all.filter((d) => d.a.x < 0 && d.b.x < 0 && Math.abs(d.a.x - d.b.x) < 1e-9)];
    expect(all.some((d) => len(d) < 0.08)).toBe(false);
    for (const s of sides) { const whole = Math.max(...s.map(len)); expect(s.length === 1 ? whole : s.map(len).reduce((x, y) => x + y, 0) - whole).toBeCloseTo(whole, 9); }
    for (const d of all) { const L = len(d), n = { x: -(d.b.y - d.a.y) / L, y: (d.b.x - d.a.x) / L }, out = { x: (d.a.x + d.b.x) / 2 + n.x * d.offset, y: (d.a.y + d.b.y) / 2 + n.y * d.offset }; expect(out.x < 0 || out.x > 8 || out.y < 0 || out.y > 5).toBe(true); }
  });
  it('a wall behind another is not measured through it', () => {
    house(); const [l0, l1] = levels();
    const inner = addWall({ a: { x: 3, y: 2 }, b: { x: 5, y: 2 }, levelId: l0!.id, topLevelId: l1!.id, constructionId: 'bim-w10' });
    addOpening(inner, 'bim-d80', 1);
    expect(outerDimensions(currentBuilding(), l0!.id).filter((d) => d.a.y < 0 && d.b.y < 0).length).toBe(6);
  });
  it('one that was kept is told loose when its wall goes away, and is not put on paper', () => {
    const ids = house(), l = levels()[0]!.id;
    addDimension(l, { x: 0, y: 0 }, { x: 8, y: 0 }, -1);
    const now = () => keptDimensions(architecture().dimensions!, currentBuilding(), l);
    expect(now()[0]!.loose).toBeUndefined();
    moveWalls([ids[1]!], { x: 0.5, y: 0 });
    expect(now()[0]!.loose).toBe(true);
    addDimension(l, { x: 1.234, y: 2 }, { x: 3, y: 2 }, 0.5); expect(now()[1]!.loose).toBeUndefined();
    const paper = toPaper({ areas: [], lines: [], arcs: [], labels: [] }, { key: 'x', title: '', group: '', scale: 50, dimensions: now().slice(0, 1), length: String, area: String });
    expect(paper.primitives).toEqual([]);
  });
});

describe('a stair', () => {
  it('goes up to the next level as the calculation has it, and stands by itself', () => {
    const [l0, l1] = levels(), path = [{ x: 1, y: 1 }, { x: 1, y: 4.6 }, { x: 2.3, y: 4.6 }, { x: 2.3, y: 1 }], o = { width: 1.1, waist: 0.15, live: 3 };
    const r = addStair(path, l0!.id, o);
    expect(r).toMatchObject({ groupId: expect.any(Number), covered: false });
    const stair = at(0).find((e) => e.kind === 'stair')!;
    expect([stair.topLevelId, stair.box![5]! > 2.9, modelStore.quads.size > 0]).toEqual([l1!.id, true, true]);
    expect([...modelStore.supports.values()].map((s) => modelStore.nodes.get(s.nodeId)!.z ?? 0)).toEqual([0, 0]);
    removeStructure([stair]); expect([modelStore.quads.size, modelStore.supports.size]).toEqual([0, 0]);
    historyStore.undo(); historyStore.undo(); expect([modelStore.quads.size, at(0).length]).toEqual([0, 0]);
  });
  it('is refused on the last level, too short or too thin, and leaves everything as it was', () => {
    const [l0] = levels(), top = levels().at(-1)!, before = modelStore.quads.size;
    expect([addStair([{ x: 0, y: 0 }, { x: 4, y: 0 }], top.id, { width: 1, waist: 0.15, live: 3 }), addStair([{ x: 0, y: 0 }, { x: 4, y: 0 }], l0!.id, { width: 1, waist: 0.02, live: 3 })]).toEqual([{ problem: 'level' }, { problem: 'size' }]);
    expect(modelStore.quads.size).toBe(before);
  });
});

describe('the floor a stair comes up to', () => {
  const path = [{ x: 1.5, y: 0.8 }, { x: 1.5, y: 4.4 }], o = { width: 1.1, waist: 0.15, live: 3 };
  it('shows its opening and the steps that go down, only where the slab is open', () => {
    const [l0, l1] = levels(); addSlab([{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 5 }, { x: 0, y: 5 }], l1!.id, 0.15); addStair(path, l0!.id, o);
    const over = stairsOnPlan(l1!.id, 1.2), d = planDrawing(currentBuilding(), l1!.id, over), hole = d.lines.find((l) => l.closed && l.stroke === 'symbol')!;
    expect([over.stairs.length, over.below.length]).toEqual([0, 1]);
    const y0 = Math.min(...hole.points.map((p) => p[1])), steps = d.lines.filter((l) => l.uid === over.below[0]!.uid).flatMap((l) => l.points);
    expect(steps.length).toBeGreaterThan(20); expect(Math.min(...steps.map((p) => p[1]))).toBeCloseTo(y0, 3); expect(Math.max(...steps.map((p) => p[1]))).toBeCloseTo(4.4, 3);
    for (const [x] of steps) expect(x).toBeGreaterThanOrEqual(0.95 - 1e-6);
  });
  it('a name keeps clear of the stair, and a floor of several slabs is drawn as one', () => {
    house(); const [l0, l1] = levels();
    for (const [x0, x1] of [[0, 4], [4, 8]] as const) addSlab([{ x: x0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: 5 }, { x: x0, y: 5 }], l1!.id, 0.15);
    addStair([{ x: 3.6, y: 0.7 }, { x: 3.6, y: 4.3 }], l0!.id, o);
    const p = planDrawing(currentBuilding(), l0!.id, stairsOnPlan(l0!.id, 1.2)), name = p.labels.find((l) => l.kind === 'room')!;
    expect(name.at[0] < 3.6 - 0.55 - 0.5 || name.at[0] > 3.6 + 0.55 + 0.5).toBe(true);
    const up = planDrawing(currentBuilding(), l1!.id, stairsOnPlan(l1!.id, 1.2));
    expect(up.lines.filter((l) => l.stroke === 'thin' && l.closed)).toHaveLength(1);
  });
  it('no letter of a sheet prints lower than 2.5 mm, nor a figure lower than 2', () => {
    house(); addSection({ x: 4, y: -1 }, { x: 4, y: 6 }, 9);
    const sheets = buildingSheets({ items: sheetItems(say).map((i) => i.id), format: 'A2', scale: 0, dimensions: true }, say), capitals = 0.72;
    for (const s of sheets) for (const v of s.placed ?? []) for (const q of s.primitives.slice(s.blockCount! + v.from, s.blockCount! + v.to - 1)) { if (q.kind === 'text') expect(q.height * capitals).toBeGreaterThanOrEqual(2.5); if (q.kind === 'dimension') expect(q.height! * capitals).toBeGreaterThanOrEqual(2); }
  });
});

describe('on paper', () => {
  const square = (x0: number, y0: number, x1: number, y1: number): PlanPolygon => ({ outer: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], holes: [] });
  it('the hatch covers the area and leaves its holes', () => {
    const p = { ...square(0, 0, 4, 3), holes: [[[1, 1], [1, 2], [2, 2], [2, 1]] as Array<[number, number]>] }, gap = 0.01, lines = hatch([p], gap);
    expect(lines.reduce((s, [a, b]) => s + Math.hypot(a[0] - b[0], a[1] - b[1]), 0) * gap).toBeCloseTo(11, 2);
    for (const [a, b] of lines) { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; expect(m[0]! > 1.001 && m[0]! < 1.999 && m[1]! > 1.001 && m[1]! < 1.999).toBe(false); }
  });
  it('what is in front hides what is behind: nothing is drawn twice and no part of the view is lost', () => {
    const shown = withoutHidden([{ uid: 'a', tone: 'seen', polygons: [square(0, 0, 4, 4)] }, { uid: 'b', tone: 'seen', polygons: [square(1, 1, 2, 2)] }, { uid: 'c', tone: 'seen', polygons: [square(3, 0, 6, 1)] }]);
    expect(shown.map((s) => [s.uid, Number(area(s.polygons).toFixed(6))])).toEqual([['a', 14], ['b', 1], ['c', 3]]);
  });
  it('a hipped roof shows its planes and not the joints inside it', () => {
    addRoof({ levelId: levels()[1]!.id, outline: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 }, { x: 0, y: 6 }], slopes: [25, 25, 25, 25], offset: 0, constructionId: 'bim-r1' });
    const b = currentBuilding(), d = sectionDrawing(b, facadeLine(b, 'front')!), shown = withoutHidden(d.areas).flatMap((x) => x.polygons).filter((p) => polygonArea(p) > 0.02);
    const rise = 3 * Math.tan((25 * Math.PI) / 180);
    expect(Math.max(...shown.map(polygonArea))).toBeCloseTo(((10 + 4) / 2) * rise, 0);
    expect(shown).toHaveLength(2);
  });
  it('a slanted face is painted over what is behind it and under what stands before it', () => {
    const face = (id: string, p: PlanPolygon, depth: (q: [number, number]) => number) => { const d = p.outer.map(depth); return { id, polygon: p, depth, near: Math.min(...d), far: Math.max(...d) }; };
    const roof = face('roof', square(0, 0, 10, 4), (q) => q[1]!), wall = face('wall', square(0, -3, 10, 0.2), () => 0.5), stack = face('stack', square(4, 2, 5, 6), () => 2), far = face('far', square(0, 0, 10, 8), () => 9);
    for (const list of [[roof, wall, stack, far], [stack, far, wall, roof]]) { const at = Object.fromEntries(behindFirst(list).map((f, i) => [f.id, i])); expect([at.far! < at.roof!, at.roof! < at.stack!, at.wall! < at.roof!]).toEqual([true, true, true]); }
  });
  it('every façade shows the whole building, seen from its side', () => {
    house(); addStair([{ x: 1, y: 1 }, { x: 1, y: 4.4 }], levels()[0]!.id, { width: 1, waist: 0.15, live: 3 }); addRoof({ levelId: levels()[1]!.id, outline: [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 5 }, { x: 0, y: 5 }], slopes: [25, 0, 25, 0], offset: 0, constructionId: 'bim-r1' });
    const b = currentBuilding(), widths = FACADES.map((f) => { const d = sectionDrawing(b, facadeLine(b, f)!); return Number(d.length.toFixed(3)); });
    expect(widths[0]).toBe(widths[2]); expect(widths[1]).toBe(widths[3]); expect(widths[0]! - widths[1]!).toBeCloseTo(3, 3);
    for (const f of FACADES) expect(Math.min(...sectionDrawing(b, facadeLine(b, f)!).areas.flatMap((x) => x.polygons.flatMap((p) => p.outer.map((q) => q[1]))))).toBeGreaterThanOrEqual(-1e-9);
    const windows = FACADES.map((f) => new Set(withoutHidden(sectionDrawing(b, facadeLine(b, f)!).areas).filter((x) => b.byUid.get(x.uid)?.kind === 'window').map((x) => x.uid)).size);
    expect(windows).toEqual([1, 1, 0, 0]);
  });
  it('a set has every drawing once, inside its sheet, at a usual scale', () => {
    house(); addSection({ x: 4, y: -1 }, { x: 4, y: 6 }, 9); addFloor({ levelId: levels()[0]!.id, outline: [{ x: 1, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 3 }], role: 'floor', constructionId: 'bim-f1', offset: 0.06 });
    const items = sheetItems(say), sheets = buildingSheets({ items: items.map((i) => i.id), format: 'A3', scale: 0, dimensions: true }, say);
    for (const p of buildingSheets({ items: items.filter((i) => i.id.startsWith('table:')).map((i) => i.id), format: 'A4', scale: 0, dimensions: true }, say).flatMap((s) => s.placed ?? [])) expect(p.w).toBeLessThanOrEqual(257.1);
    expect(items.map((i) => i.id.split(':')[0])).toEqual(['plan', 'section', 'facade', 'facade', 'facade', 'facade', 'table', 'table']);
    expect(sheets.flatMap((s) => s.drawings).sort()).toEqual(items.map((i) => i.id).sort());
    const g = formatGeometry('A3');
    for (const s of sheets) for (const p of s.placed ?? []) { if (!p.paper) expect([50, 75, 100]).toContain(p.scale); const box = bounds(s.primitives.slice(s.blockCount! + p.from, s.blockCount! + p.to)); expect(box.x0).toBeGreaterThanOrEqual(g.frame.x0 - 1); expect(box.x1).toBeLessThanOrEqual(g.frame.x1 + 1); expect(box.y1).toBeLessThanOrEqual(g.frame.y1 + 1); expect(box.y0).toBeGreaterThanOrEqual(g.titleBlock.y1 - 1); }
    const text = (s: string) => sheets.some((x) => x.primitives.some((p) => (p.kind === 'text' || p.kind === 'dimension') && p.text?.includes(s)));
    expect([text('8.21'), text('Estar'), text('V120')]).toEqual([true, true, true]);
    expect(new TextDecoder('latin1').decode(sheetsPdfBytes(sheets, 'x').slice(0, 5))).toBe('%PDF-');
    const dxf = unzipSync(sheetsDxfZip(sheets)), one = new TextDecoder().decode(dxf[`${sheets[1]!.number}.dxf`]);
    expect(Object.keys(dxf)).toHaveLength(sheets.length); expect(one).toContain('A-CUT'); expect(one).toContain('DIMENSION');
    expect(sheetPicture(sheets[1]!)).toContain('data-layer="A-CUT"');
  });
  it('a level reads its height along the axis the project calls up', () => {
    house(); const line = facadeLine(currentBuilding(), 'front')!, drawn = () => toPaper(sectionDrawing(currentBuilding(), line), { key: 'x', title: '', group: '', scale: 50, length: (v) => v.toFixed(2), area: String }).primitives.flatMap((p) => (p.kind === 'text' ? [p.text] : []));
    const was = axesStore.choice;
    expect(drawn()).toContain(`${levels()[1]!.name}  3.00`);
    try { axesStore.choice = { up: '-Z', right: '+X', hand: 'right' }; expect(drawn()).toContain(`${levels()[1]!.name}  -3.00`); } finally { axesStore.choice = was; }
  });
  it('a scale that was asked for is the one that is drawn', () => {
    house();
    const [s] = buildingSheets({ items: [`plan:${levels()[0]!.id}`], format: 'A2', scale: 100, dimensions: false }, say).slice(1);
    expect(s!.placed!.map((p) => p.scale)).toEqual([100]);
    commitArchitecture({ walls: [] }); expect(() => buildingSheets({ items: sheetItems(say).map((i) => i.id), format: 'A4', scale: 0, dimensions: true }, say)).not.toThrow();
  });
});
