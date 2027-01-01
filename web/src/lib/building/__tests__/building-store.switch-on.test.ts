import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { applyWallLoads, architecture } from '../../store/architecture';
import { serializeProject, loadFile } from '../../store/file';
import { currentBuilding, startBuilding } from '../project';
import { addFloor, addOpening, addRoof, addRoomAt, addRoomsEverywhere, addWall, moveCorner, moveWalls, removeArchitecture, saveOpeningType, splitWall, updateWall } from '../edit-architecture';
import { copyStorey } from '../copy-storey';
import { addBeam, addBearingOpening, addColumn, addSlab, clearWeights, makeBearing, makePartition, moveStructure, removeStructure, sendWeights } from '../edit-structure';
import { volumeOf } from '../solids';
import { replaceBeam } from '../../model/building/edit-physical';
import { physicalGroups } from '../../store/physical';

const levels = () => currentBuilding().levels;
const ofKind = (kind: string) => currentBuilding().elements.filter((e) => e.kind === kind);
const W20 = 'bim-w20', W10 = 'bim-w10';
const wall = (ax: number, ay: number, bx: number, by: number, constructionId = W20, level = 0) => addWall({ a: { x: ax, y: ay }, b: { x: bx, y: by }, levelId: levels()[level]!.id, topLevelId: levels()[level + 1]?.id, constructionId, ...(constructionId === W20 ? { exterior: true } : {}) });
const house = (level = 0) => [wall(0, 0, 6, 0, W20, level), wall(6, 0, 6, 4, W20, level), wall(6, 4, 0, 4, W20, level), wall(0, 4, 0, 0, W20, level)];

beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  startBuilding({ storeys: 2, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
});

describe('the architecture of the project', () => {
  it('starts with its levels and types in one undo step', () => {
    expect(levels().map((l) => [l.name, l.z])).toEqual([['PB', 0], ['P1', 3], ['P2', 6]]);
    expect(architecture().constructions.map((c) => c.kind)).toContain('roof');
    historyStore.undo();
    expect(modelStore.grid?.levels ?? []).toHaveLength(0);
    expect(architecture().constructions).toHaveLength(0);
  });

  it('a wall keeps its door where it stands when its corner moves, and refuses a move that would leave it out', () => {
    const [s] = house();
    const door = addOpening(s!, 'bim-d90', 4);
    expect(moveCorner(levels()[0]!.id, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeNull();
    const w = architecture().walls.find((x) => x.id === s)!;
    expect(w.openings).toEqual([expect.objectContaining({ id: door, at: 3 })]);
    expect(architecture().walls.find((x) => x.name === 'MA4')!.b).toEqual({ x: 1, y: 0 });
    const before = JSON.stringify(architecture());
    expect(moveCorner(levels()[0]!.id, { x: 1, y: 0 }, { x: 4, y: 0 })).toBe('outside');
    expect(JSON.stringify(architecture())).toBe(before);
  });

  it('moving a wall stretches the ones that meet it, and its room follows', () => {
    const [, e] = house();
    const room = addRoomAt(levels()[0]!.id, { x: 3, y: 2 }, 'Estar');
    expect(ofKind('room')[0]!.area).toBeCloseTo((6 - 0.21) * (4 - 0.21), 6);
    expect(moveWalls([e!], { x: 1, y: 0 })).toBeNull();
    expect(currentBuilding().byUid.get(room)!.area).toBeCloseTo((7 - 0.21) * (4 - 0.21), 6);
    historyStore.undo();
    expect(currentBuilding().byUid.get(room)!.area).toBeCloseTo((6 - 0.21) * (4 - 0.21), 6);
  });

  it('a room whose walls open loses its space and says so', () => {
    const walls = house();
    const room = addRoomAt(levels()[0]!.id, { x: 3, y: 2 }, 'Estar');
    expect(addRoomAt(levels()[0]!.id, { x: 2, y: 2 }, 'Otro')).toBe('taken');
    expect(addRoomAt(levels()[0]!.id, { x: 20, y: 2 }, 'Otro')).toBe('open');
    removeArchitecture([walls[0]!]);
    expect(currentBuilding().byUid.get(room)!.space).toBeNull();
  });

  it('refuses a repeated or a zero wall and an opening that does not fit', () => {
    const [s] = house();
    expect(wall(6, 0, 0, 0)).toBe('repeated');
    expect(wall(1, 1, 1, 1)).toBe('short');
    expect(addOpening(s!, 'bim-v120', 0.3)).toBe('outside');
    addOpening(s!, 'bim-v120', 3);
    expect(saveOpeningType({ ...architecture().openingTypes!.find((t) => t.id === 'bim-v120')!, width: 7 })).toEqual({ problem: 'outside', wall: 'MA1' });
  });

  it('splits a wall and shares its openings out, and refuses to cut through one', () => {
    const [s] = house();
    addOpening(s!, 'bim-d90', 1); addOpening(s!, 'bim-v120', 5);
    expect(splitWall(s!, { x: 1.2, y: 0 })).toBeNull();
    const [a, b] = splitWall(s!, { x: 3, y: 0 })!;
    const at = (id: string) => architecture().walls.find((w) => w.id === id)!.openings!.map((o) => o.at);
    expect([at(a), at(b)]).toEqual([[1], [2]]);
  });

  it('copies a storey with its rooms and openings, renumbered and standing on its own level', () => {
    const [s] = house();
    addOpening(s!, 'bim-d90', 4);
    addRoomsEverywhere(levels()[0]!.id, 'Local');
    expect(copyStorey(levels()[0]!.id, [levels()[1]!.id])).toEqual({ architecture: 5, structure: 0, other: [] });
    expect(copyStorey(levels()[0]!.id, [levels()[1]!.id])).toEqual({ architecture: 5, structure: 0, other: [] });
    const up = architecture().walls.filter((w) => w.levelId === levels()[1]!.id);
    expect(up).toHaveLength(4);
    expect(up.every((w) => w.z === 3 && w.topLevelId === levels()[2]!.id)).toBe(true);
    expect(architecture().rooms.map((r) => r.number)).toEqual(['001', '101']);
    expect(new Set(architecture().walls.flatMap((w) => [w.id, ...(w.openings ?? []).map((o) => o.id)])).size).toBe(10);
  });

  it('a gable roof closes the walls under it up to its underside', () => {
    const [, e] = house();
    const before = currentBuilding().byUid.get(e!)!.volume;
    addRoof({ levelId: levels()[1]!.id, outline: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4 }, { x: 0, y: 4 }], slopes: [30, 0, 30, 0], offset: 0, constructionId: 'bim-r1' });
    expect(currentBuilding().byUid.get(e!)!.volume - before).toBeCloseTo(0.21 * 0.5 * 4 * 2 * Math.tan(Math.PI / 6), 6);
  });

  it('a roof leaves alone the partitions, the walls told not to follow it and the storeys under the one it rests on', () => {
    const [, e] = house(), before = currentBuilding().byUid.get(e!)!.volume, roof = { outline: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4 }, { x: 0, y: 4 }], slopes: [30, 0, 30, 0], offset: 0, constructionId: 'bim-r1' };
    addRoof({ levelId: levels()[2]!.id, ...roof });
    expect(currentBuilding().byUid.get(e!)!.volume).toBeCloseTo(before, 9);
    addRoof({ levelId: levels()[1]!.id, ...roof });
    expect(currentBuilding().byUid.get(e!)!.volume).toBeGreaterThan(before);
    updateWall(e!, { toRoof: false });
    expect(currentBuilding().byUid.get(e!)!.volume).toBeCloseTo(before, 9);
    updateWall(e!, { toRoof: undefined, exterior: undefined });
    expect(currentBuilding().byUid.get(e!)!.volume).toBeCloseTo(before, 9);
  });

  it('survives being saved and opened, drawn walls and identities included', async () => {
    const [s] = house();
    addOpening(s!, 'bim-d90', 4); addRoomsEverywhere(levels()[0]!.id, 'Local');
    addColumn({ x: 0, y: 0 }, levels()[0]!.id, 0.3, 0.3);
    const read = () => currentBuilding().elements.map((x) => [x.uid, x.kind, x.mark, Math.round(x.volume * 1e6)]);
    const before = read(), text = serializeProject();
    modelStore.clear();
    await loadFile({ text: async () => text } as File);
    expect(read()).toEqual(before);
  });
});

describe('a model calculated before', () => {
  it('a seven-storey example is read with its own storeys, every element in its own, and nothing of it changes', async () => {
    await modelStore.loadExample('pro-edificio-7p');
    const count = () => [modelStore.nodes.size, modelStore.elements.size, modelStore.quads.size, modelStore.loads.length];
    const before = count(), version = modelStore.modelVersion;
    startBuilding({ storeys: 2, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
    expect(levels()).toHaveLength(8);
    expect(count()).toEqual(before);
    expect(modelStore.modelVersion).toBe(version);
    const bars = currentBuilding().elements.flatMap((e) => e.piece?.elements ?? []);
    expect(bars).toHaveLength(modelStore.elements.size);
    expect(new Set(bars).size).toBe(bars.length);
    expect(ofKind('column')).toHaveLength(84);
    for (const c of ofKind('column')) expect(c.box![2]).toBeGreaterThanOrEqual(levels().find((l) => l.id === c.levelId)!.z - 0.06);
    expect(new Set(currentBuilding().elements.map((e) => e.uid)).size).toBe(currentBuilding().elements.length);
  });
});

describe('the building and the calculation model', () => {
  it('a column drawn here is a column of the calculation, and a partition is built around it', () => {
    const [s] = house();
    const alone = currentBuilding().byUid.get(s!)!.volume;
    expect(addColumn({ x: 3, y: 0 }, levels()[0]!.id, 0.4, 0.4)).toHaveProperty('groupId');
    expect(modelStore.elements.size).toBe(1);
    expect(modelStore.supports.size).toBe(1);
    expect(alone - currentBuilding().byUid.get(s!)!.volume).toBeCloseTo(0.4 * 0.21 * 3, 6);
  });

  it('a beam and a slab over a partition shorten it', () => {
    const [s] = house();
    for (const [x, y] of [[0, 0], [6, 0], [6, 4], [0, 4]] as const) addColumn({ x, y }, levels()[0]!.id, 0.3, 0.3);
    addBeam({ x: 0, y: 0 }, { x: 6, y: 0 }, levels()[1]!.id, 0.3, 0.5);
    const e = currentBuilding().byUid.get(s!)!;
    expect(Math.max(...e.solids.map((q) => q.base[0]![2] + q.extrude[2]))).toBeCloseTo(2.5, 6);
  });

  it('an element keeps its identity when its group is made again', () => {
    for (const x of [0, 6]) addColumn({ x, y: 0 }, levels()[0]!.id, 0.3, 0.3);
    const made = addBeam({ x: 0, y: 0 }, { x: 6, y: 0 }, levels()[1]!.id, 0.2, 0.5) as { groupId: number };
    const uid = ofKind('beam')[0]!.uid;
    const g = physicalGroups().find((x) => x.id === made.groupId)!;
    const id = replaceBeam(g, { height: 0.6, rect: true });
    expect(id).not.toBe(made.groupId);
    expect(ofKind('beam')).toHaveLength(1);
    expect(ofKind('beam')[0]!.uid).toBe(uid);
  });

  it('a wall becomes part of the structure and a partition again, with its door, its place and its identity', () => {
    const [s] = house();
    const door = addOpening(s!, 'bim-d90', 4);
    const was = architecture().walls.find((w) => w.id === s)!;
    expect(makeBearing(s!)).toEqual({ uid: s });
    const el = currentBuilding().byUid.get(s!)!;
    expect(el).toMatchObject({ source: 'structure', kind: 'wall' });
    expect(modelStore.quads.size + modelStore.plates.size).toBeGreaterThan(4);
    expect(currentBuilding().byUid.get(door)).toMatchObject({ kind: 'door', host: s, typeName: 'P90' });
    expect(volumeOf(el.solids)).toBeCloseTo(0.21 * (6 * 3 - 0.9 * 2.05), 6);
    expect(makePartition(s!, W20, () => 'x')).toEqual({ uid: s });
    const back = architecture().walls.find((w) => w.id === s)!;
    expect(back).toMatchObject({ a: was.a, b: was.b, height: 3, openings: [expect.objectContaining({ id: door, typeId: 'bim-d90', at: 4 })] });
    expect(modelStore.quads.size + modelStore.plates.size).toBe(0);
    historyStore.undo();
    expect(currentBuilding().byUid.get(s!)!.source).toBe('structure');
  });

  it('a bearing wall is measured without the beam and the columns that run through it', () => {
    const s = wall(0, 0, 6, 0);
    for (const x of [0, 6]) addColumn({ x, y: 0 }, levels()[0]!.id, 0.3, 0.3);
    addBeam({ x: 0, y: 0 }, { x: 6, y: 0 }, levels()[1]!.id, 0.3, 0.5);
    makeBearing(s);
    expect(currentBuilding().byUid.get(s)!.volume).toBeCloseTo(0.21 * (6 - 0.3) * 2.5, 6);
  });

  it('a wall drawn the other way round keeps its door in its place', () => {
    const s = wall(6, 0, 0, 0);
    const door = addOpening(s, 'bim-d90', 1);
    const centre = () => currentBuilding().byUid.get(door)!.box!;
    const before = [centre()[0], centre()[3]];
    makeBearing(s);
    expect(centre()[0]).toBeCloseTo(before[0]!, 6);
    expect(centre()[3]).toBeCloseTo(before[1]!, 6);
  });

  it('a wall of the structure takes a window, and refuses one that does not fit without leaving a step', () => {
    const s = wall(0, 0, 6, 0);
    makeBearing(s);
    expect(addBearingOpening(s, 'bim-v120', 3)).toHaveProperty('id');
    expect(ofKind('window')).toHaveLength(1);
    const steps = historyStore.getStacks().undo.length, before = currentBuilding().elements.map((e) => e.uid);
    expect(addBearingOpening(s, 'bim-v120', 0.1)).toEqual({ problem: 'opening' });
    expect(historyStore.getStacks().undo).toHaveLength(steps);
    expect(currentBuilding().elements.map((e) => e.uid)).toEqual(before);
  });

  it('drawing architecture keeps the solve; drawing structure retires it', () => {
    addColumn({ x: 0, y: 0 }, levels()[0]!.id, 0.3, 0.3);
    const version = modelStore.modelVersion;
    house();
    expect(modelStore.modelVersion).toBe(version);
    addColumn({ x: 6, y: 0 }, levels()[0]!.id, 0.3, 0.3);
    expect(modelStore.modelVersion).not.toBe(version);
  });

  it('sends the exact weight of its walls and floors to the beams and the slab, once however often it is asked', () => {
    for (const [x, y] of [[0, 0], [6, 0], [6, 4], [0, 4]] as const) addColumn({ x, y }, levels()[0]!.id, 0.3, 0.3);
    const c = [[0, 0], [6, 0], [6, 4], [0, 4]] as const;
    c.forEach(([x, y], i) => { const [u, v] = c[(i + 1) % 4]!; addBeam({ x, y }, { x: u, y: v }, levels()[1]!.id, 0.2, 0.5); });
    expect(addSlab(c.map(([x, y]) => ({ x, y })), levels()[1]!.id, 0.15)).toHaveProperty('groupId');
    house(1);
    wall(3, 1, 3, 3, W10, 1);
    addFloor({ levelId: levels()[1]!.id, outline: [{ x: 1, y: 1 }, { x: 2.5, y: 1 }, { x: 2.5, y: 3 }, { x: 1, y: 3 }], role: 'floor', constructionId: 'bim-f1', offset: 0.06 });
    const r = sendWeights((m) => m);
    if ('problem' in r) throw new Error(r.problem);
    expect(r.left).toEqual([]);
    expect(r.sent.map((s) => s.on).sort()).toEqual(['beam', 'beam', 'beam', 'beam', 'slab', 'slab']);
    const w20 = (1900 * 0.015 + 900 * 0.18 + 1000 * 0.015) * 9.81 / 1000, finish = (1900 * 0.05 + 2000 * 0.01) * 9.81 / 1000 * 3;
    const w10 = (1000 * 0.01 + 900 * 0.08 + 1000 * 0.01) * 9.81 / 1000 * 2 * 3;
    expect(r.total).toBeCloseTo(w20 * 20 * 3 + w10 + finish, 4);
    const onBeams = () => modelStore.loads.filter((l) => l.type === 'distributed3d').reduce((s, l) => { const d = l.data as { qZI: number; a?: number; b?: number; elementId: number }; const e = modelStore.elements.get(d.elementId)!, p = modelStore.nodes.get(e.nodeI)!, q = modelStore.nodes.get(e.nodeJ)!; const L = Math.hypot(p.x - q.x, p.y - q.y); return s - d.qZI * ((d.b ?? L) - (d.a ?? 0)); }, 0);
    expect(onBeams()).toBeCloseTo(w20 * 20 * 3, 4);
    const again = sendWeights((m) => m);
    expect(again).toEqual(r);
    expect(onBeams()).toBeCloseTo(w20 * 20 * 3, 4);
    applyWallLoads(); expect(onBeams(), 'PRO replaces what BIM put on the beams').toBeLessThan(w20 * 20 * 3 * 1.01);
    sendWeights((m) => m); expect(onBeams()).toBeCloseTo(w20 * 20 * 3, 4);
    clearWeights();
    expect(onBeams()).toBe(0);
    expect([...modelStore.model.groups.values()].some((g) => g.kind === 'floorLoad')).toBe(false);
  });

  it('what it sends is a load the calculation takes', () => {
    const c = [[0, 0], [6, 0], [6, 4], [0, 4]] as const;
    c.forEach(([x, y], i) => { const [u, v] = c[(i + 1) % 4]!; addColumn({ x, y }, levels()[0]!.id, 0.3, 0.3); addBeam({ x, y }, { x: u, y: v }, levels()[1]!.id, 0.2, 0.5); });
    house(1);
    expect(sendWeights((m) => m)).toMatchObject({ left: [] });
    expect(modelStore.buildSolverInput3D()!.loads.length).toBeGreaterThanOrEqual(4);
  });

  it('lists what finds no support instead of dropping it', () => {
    wall(0, 0, 6, 0, W20, 1);
    const r = sendWeights((m) => m);
    expect(r).toMatchObject({ sent: [], total: 0, left: [{ mark: 'MA1', why: 'noSupport' }] });
  });

  it('removes and moves what it drew in the calculation model', () => {
    addColumn({ x: 0, y: 0 }, levels()[0]!.id, 0.3, 0.3);
    const [c] = ofKind('column');
    moveStructure([c!], { x: 1, y: 0 });
    expect(ofKind('column')[0]!.uid).toBe(c!.uid);
    expect(ofKind('column')[0]!.box![0]).toBeCloseTo(0.85, 6);
    removeStructure(ofKind('column'));
    expect(modelStore.elements.size).toBe(0);
    expect(currentBuilding().register).toEqual([expect.objectContaining({ uid: c!.uid, gone: true })]);
  });

  it('changing a wall to a thicker type is refused only when something stops fitting', () => {
    const [s] = house();
    addOpening(s!, 'bim-v120', 3);
    expect(updateWall(s!, { constructionId: W10 })).toBeNull();
    expect(updateWall(s!, { topLevelId: undefined, topOffset: undefined, height: 1 })).toBe('tooHigh');
  });
});
