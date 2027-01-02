import { beforeEach, describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { IFCDOOR, IFCOPENINGELEMENT, IFCROOF, IFCSLAB, IFCSPACE, IFCWALL, IFCWINDOW, IfcAPI } from 'web-ifc';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { architecture } from '../../store/architecture';
import { currentBuilding, startBuilding } from '../project';
import { addFloor, addOpening, addRoof, addRoomsEverywhere, addWall, updateRoom, updateWall } from '../edit-architecture';
import { addBeam, addColumn, addSlab, makeBearing } from '../edit-structure';
import { exportBuildingIfc } from '../ifc/export';
import { ifcIdOf } from '../ifc/write';
import { readArchitecture } from '../ifc/read';
import { importArchitecture, importBuilding } from '../ifc/import';
import { stepArgs } from '../ifc/structure-step';
import { exampleHouse, exampleWorks } from '../examples';
import { tabManager } from '../../store';
import { replaceBeam } from '../../model/building/edit-physical';
import { physicalGroups } from '../../store/physical';
import { polygonArea } from '../../engine/physical/physical-frame';

const tr = (k: string) => k;
const bytes = (s: string) => new TextEncoder().encode(s);
const buffer = (s: string) => bytes(s).buffer as ArrayBuffer;
const levels = () => currentBuilding().levels;
const wall = (ax: number, ay: number, bx: number, by: number, constructionId = 'bim-w20', exterior = true) => addWall({ a: { x: ax, y: ay }, b: { x: bx, y: by }, levelId: levels()[0]!.id, topLevelId: levels()[1]!.id, constructionId, exterior });

function fresh() {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
}

let front = '', bearing = '', partition = '';
function house() {
  startBuilding({ storeys: 2, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
  front = wall(0, 0, 8, 0); bearing = wall(8, 0, 8, 5); wall(8, 5, 0, 5); wall(0, 5, 0, 0);
  partition = wall(3, 0, 3, 5, 'bim-w10', false);
  addOpening(front, 'bim-d90', 1.5); addOpening(front, 'bim-v180', 5.5); addOpening(partition, 'bim-d80', 2.5); addOpening(bearing, 'bim-v120', 2);
  for (const [x, y] of [[0, 0], [8, 5], [0, 5]] as const) addColumn({ x, y }, levels()[0]!.id, 0.3, 0.3);
  addBeam({ x: 0, y: 5 }, { x: 8, y: 5 }, levels()[1]!.id, 0.2, 0.5);
  addRoomsEverywhere(levels()[0]!.id, 'Local');
  updateRoom(architecture().rooms[0]!.id, { name: 'Estar comedor', use: 'residential', finishes: { floor: 'Porcelanato', walls: 'Pintura' } });
  addFloor({ levelId: levels()[0]!.id, outline: architecture().rooms[0]!.outline, role: 'floor', constructionId: 'bim-f1', offset: 0.06 });
  addRoof({ levelId: levels()[1]!.id, outline: [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 5 }, { x: 0, y: 5 }], slopes: [25, 25, 25, 25], offset: 0, constructionId: 'bim-r1' });
}

/** The file through web-ifc's own geometry engine: none of this project's reading code takes part. */
async function measure(text: string) {
  const api = new IfcAPI();
  api.SetWasmPath('./');
  await api.Init();
  const m = api.OpenModel(bytes(text));
  const volume = (id: number): number => {
    const mesh = api.GetFlatMesh(m, id);
    let v = 0;
    for (let i = 0; i < mesh.geometries.size(); i++) {
      const g = api.GetGeometry(m, mesh.geometries.get(i).geometryExpressID), p = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize()), ix = api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize());
      const at = (k: number) => [p[k * 6]!, p[k * 6 + 1]!, p[k * 6 + 2]!] as const;
      for (let k = 0; k < ix.length; k += 3) { const [a, b, c] = [at(ix[k]!), at(ix[k + 1]!), at(ix[k + 2]!)]; v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
      g.delete();
    }
    return Math.abs(v);
  };
  const of = (type: number) => { const l = api.GetLineIDsWithType(m, type); return Array.from({ length: l.size() }, (_, i) => { const id = l.get(i), x = api.GetLine(m, id) as { GlobalId: { value: string } }; return { guid: x.GlobalId.value, volume: volume(id) }; }); };
  const out = { walls: of(IFCWALL), doors: of(IFCDOOR), windows: of(IFCWINDOW), spaces: of(IFCSPACE), roofs: of(IFCROOF), slabs: of(IFCSLAB), openings: of(IFCOPENINGELEMENT) };
  api.CloseModel(m);
  return out;
}

beforeEach(() => { fresh(); house(); });

describe('the building as an IFC file', () => {
  it('measures the same in an independent geometry engine, element by element', async () => {
    const b = currentBuilding(), f = await measure(exportBuildingIfc(tr, 'es', 'Casa'));
    const expected = (kind: string) => b.elements.filter((e) => e.kind === kind);
    expect([f.walls, f.doors, f.windows, f.spaces, f.roofs].map((l) => l.length)).toEqual(['wall', 'door', 'window', 'room', 'roof'].map((k) => expected(k).length));
    for (const e of [...expected('wall'), ...expected('room')]) {
      const got = [...f.walls, ...f.spaces].find((x) => x.guid === ifcIdOf(e));
      expect(got, e.mark).toBeDefined();
      expect(got!.volume, e.mark).toBeCloseTo(e.volume, 3);
    }
    expect(f.slabs.reduce((s, x) => s + x.volume, 0)).toBeCloseTo(expected('roof')[0]!.volume, 3);
  });

  it('cuts the openings of a wall of the structure, and says it bears', async () => {
    makeBearing(bearing);
    const text = exportBuildingIfc(tr, 'es', 'Casa'), f = await measure(text), e = currentBuilding().byUid.get(bearing)!;
    expect(f.walls.find((w) => w.guid === ifcIdOf(e))!.volume).toBeCloseTo(0.21 * (5 * 3 - 1.2 * 1.1), 3);
    const r = await readArchitecture(buffer(text), { wasmPath: './' });
    expect(r.unread).toEqual([{ type: 'IfcWall', name: expect.any(String), reason: 'bearing' }]);
  });

  it('an element keeps its GlobalId after being moved, made bearing or replaced', () => {
    const id = () => ifcIdOf(currentBuilding().byUid.get(bearing)!);
    const before = id(), beam = currentBuilding().elements.find((e) => e.kind === 'beam')!, beamId = ifcIdOf(beam);
    expect(exportBuildingIfc(tr, 'es', 'Casa')).toContain(beamId);
    updateWall(bearing, { name: 'Otro' });
    makeBearing(bearing);
    replaceBeam(physicalGroups().find((g) => g.physical.kind === 'beam')!, { height: 0.6, rect: true });
    const text = exportBuildingIfc(tr, 'es', 'Casa');
    expect(id()).toBe(before);
    expect(text.split(`'${before}'`)).toHaveLength(2);
    expect(text.split(`'${beamId}'`)).toHaveLength(2);
  });

  it('repeats no GlobalId and refers to no missing line', () => {
    makeBearing(bearing);
    addSlab([{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 5 }, { x: 0, y: 5 }], levels()[1]!.id, 0.12);
    const text = exportBuildingIfc(tr, 'es', 'Casa');
    if (process.env.BIM_IFC_OUT) writeFileSync(process.env.BIM_IFC_OUT, text);
    const ids = [...text.matchAll(/^#\d+=IFC[A-Z]+\('([0-9A-Za-z_$]{22})'/gm)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    const defined = new Set([...text.matchAll(/^(#\d+)=/gm)].map((m) => m[1]));
    expect([...text.replace(/'(?:[^']|'')*'/g, '').matchAll(/#\d+/g)].filter((m) => !defined.has(m[0]))).toEqual([]);
    expect(text).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('comes back as the same building in an empty project', async () => {
    const was = currentBuilding(), text = exportBuildingIfc(tr, 'es', 'Casa');
    const look = (b: ReturnType<typeof currentBuilding>) => b.elements.filter((e) => e.source === 'architecture').map((e) => [e.kind, e.mark, e.typeName, Number(e.volume.toFixed(3)), e.levelId && b.levels.find((l) => l.id === e.levelId)!.z]).sort((p, q) => String(p).localeCompare(String(q)));
    const plain = was.elements.filter((e) => e.source === 'architecture').map((e) => ifcIdOf(e));
    fresh();
    const r = await readArchitecture(buffer(text), { wasmPath: './' });
    expect(r.unread).toEqual([]);
    expect(importArchitecture(r)).toEqual({ walls: 5, openings: 4, rooms: 2, floors: 1, roofs: 1, levels: 3, replaced: 0 });
    const now = currentBuilding();
    const alone = (rows: ReturnType<typeof look>) => rows.filter((x) => x[0] !== 'wall' && x[0] !== 'room');
    expect(alone(look(now))).toEqual(alone(look(was)));
    for (const e of was.elements.filter((x) => x.kind === 'room')) {
      const back = r.rooms.find((x) => x.ifcGuid === ifcIdOf(e))!;
      expect([back.name, back.number, back.height]).toEqual([e.room!.name, e.room!.number, 3]);
      expect(polygonArea({ outer: back.outline.map((q) => [q.x, q.y]), holes: [] })).toBeCloseTo(e.area!, 3);
    }
    const lines = (b: ReturnType<typeof currentBuilding>) => b.elements.filter((e) => e.wall).map((e) => ({ mark: e.mark, ends: [e.wall!.a, e.wall!.b].map((q) => `${q.x};${q.y}`).sort(), t: Number(e.line!.thickness.toFixed(4)), exterior: !!e.wall!.exterior, height: Number((e.line!.z1 - e.line!.z0).toFixed(3)), top: b.levels.find((l) => l.id === e.wall!.topLevelId)?.z, openings: (e.openings ?? []).map((o) => `${o.kind} ${(o.s1 - o.s0).toFixed(3)} ${o.z0.toFixed(3)} ${o.z1.toFixed(3)}`) }));
    expect(lines(now)).toEqual(lines(was));
    expect(architecture().rooms.find((x) => x.name === 'Estar comedor')).toMatchObject({ use: 'residential', finishes: { floor: 'Porcelanato', walls: 'Pintura' } });
    expect(architecture().constructions.find((c) => c.name === 'bim.type.exterior')!.layers[1]).toEqual({ name: 'bim.layer.hollowBrick', thickness: 0.18, lambda: 0.41, density: 900 });
    expect(architecture().roofs![0]!.slopes).toEqual([25, 25, 25, 25]);
    const again = exportBuildingIfc(tr, 'es', 'Casa');
    for (const id of plain.filter((g) => !was.elements.some((e) => (e.kind === 'door' || e.kind === 'window') && ifcIdOf(e) === g))) expect(again).toContain(id);
  });

  it('read twice, it updates instead of doubling', async () => {
    const text = exportBuildingIfc(tr, 'es', 'Casa');
    fresh();
    const r = await readArchitecture(buffer(text), { wasmPath: './' });
    importArchitecture(r);
    const ids = architecture().walls.map((w) => w.id);
    expect(importArchitecture(r)).toMatchObject({ levels: 0, replaced: 9 });
    expect(architecture().walls.map((w) => w.id)).toEqual(ids);
    historyStore.undo(); historyStore.undo();
    expect(architecture().walls).toHaveLength(0);
  });

  it('the structure goes by the marks, storeys and volumes the building shows, and a stair as a stair', async () => {
    fresh(); tabManager.init(); exampleHouse((k) => k);
    const b = currentBuilding(), text = exportBuildingIfc(tr, 'es', 'Casa'), rows = new Map([...text.matchAll(/^(#\d+)=(IFC[A-Z]+)\((.*)\);$/gm)].map((m) => [m[1]!, { type: m[2]!, args: stepArgs(m[3]!) }]));
    const of = (type: string) => [...rows.values()].filter((r) => r.type === type), named = (type: string) => of(type).map((r) => r.args[2]!.slice(1, -1)).sort();
    const marks = (kind: string) => b.elements.filter((e) => e.kind === kind).map((e) => e.mark).sort();
    for (const [type, kind] of [['IFCCOLUMN', 'column'], ['IFCBEAM', 'beam'], ['IFCWALL', 'wall'], ['IFCSTAIR', 'stair']] as const) expect(named(type), type).toEqual(marks(kind));
    const storey = new Map(of('IFCRELCONTAINEDINSPATIALSTRUCTURE').flatMap((r) => r.args[4]!.slice(1, -1).split(',').map((id) => [rows.get(id)!.args[0], rows.get(r.args[5]!)!.args[2]] as const)));
    for (const e of b.elements.filter((x) => x.source === 'structure')) expect(storey.get(`'${ifcIdOf(e)}'`), e.mark).toBe(`'${b.levels.find((l) => l.id === e.levelId)!.name}'`);
    const held = of('IFCRELCONTAINEDINSPATIALSTRUCTURE').flatMap((r) => r.args[4]!.slice(1, -1).split(','));
    expect(new Set(held).size).toBe(held.length);
    const m = await measure(text), total = (l: Array<{ volume: number }>) => l.reduce((s, x) => s + x.volume, 0);
    const slabs = b.elements.filter((e) => e.kind === 'slab'), ids = new Set(slabs.map((e) => ifcIdOf(e)));
    expect(total(m.slabs.filter((x) => ids.has(x.guid)))).toBeCloseTo(total(slabs), 3);
  });

  it.each([['house', exampleHouse], ['site', exampleWorks]] as const)('the sample %s comes back whole: every element with its mark, its level and its volume', async (_, sample) => {
    fresh(); tabManager.init(); sample((k) => k);
    const look = () => { const b = currentBuilding(); return b.elements.map((e) => [e.source, e.kind, e.mark, b.levels.find((l) => l.id === e.levelId)?.name, e.volume.toFixed(2), (e.area ?? 0).toFixed(2)].join(' ')).sort(); };
    const was = look(), text = exportBuildingIfc(tr, 'es', 'x');
    fresh();
    const r = await importBuilding(buffer(text), { wasmPath: './' });
    expect(r.unread).toEqual([]);
    expect(look()).toEqual(was);
    historyStore.undo();
    expect(modelStore.elements.size + architecture().walls.length).toBe(0);
  }, 60_000);

  it('a project with its own structure takes the architecture alone, and says what bears and stays out', async () => {
    makeBearing(bearing);
    const text = exportBuildingIfc(tr, 'es', 'Casa');
    fresh(); startBuilding({ storeys: 2, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k); addColumn({ x: 20, y: 20 }, levels()[0]!.id, 0.3, 0.3);
    const r = await importBuilding(buffer(text), { wasmPath: './' });
    expect([r.structure, modelStore.elements.size, r.counts.walls]).toEqual([0, 1, 4]);
    expect(r.unread.map((u) => u.reason)).toEqual(['bearing']);
  });
});
