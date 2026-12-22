import { beforeAll, describe, expect, it } from 'vitest';
import rhino3dm from 'rhino3dm';
import { meshPanels } from '../panels';
import { boundary, sides } from '../rhino/boundary';
import { decode3dm } from '../rhino/decode';
import { readDrawing } from '../rhino/read';
import { ALL_FIXED, emptyExchange } from '../exchange';
import { catalogueProfile, catalogueSection } from '../sections';
import { checkExchange } from '../exchange-check';
import { modelStore } from '../../store';
import { prepareRead } from '../apply';
import { formatFor } from '../formats';
import { installLinked, diffWithModel, applyChanges } from '../update';
import { buildPortal, currentReactions, sameReactions, solveReactions } from './soundness/arbitraries';

let r: Awaited<ReturnType<typeof rhino3dm>>;
beforeAll(async () => { r = await rhino3dm(); });

function drawing(mm = false) {
  const doc = new r.File3dm();
  doc.settings().modelUnitSystem = mm ? r.UnitSystem.Millimeters : r.UnitSystem.Meters;
  const layer = doc.layers().addLayer('Roof', { r: 0, g: 30, b: 60, a: 255 });
  const attr = (values: Record<string, string> = {}) => {
    const a = new r.ObjectAttributes();
    a.layerIndex = layer;
    for (const [k, v] of Object.entries(values)) a.setUserString('stabileo.' + k, v);
    return a;
  };
  return { doc, attr, table: doc.objects(), decode: () => decode3dm(r, doc.toByteArray()) };
}

const steel = { material: 'S355', profile: 'IPE 300' };
const target = { program: 'rhino', document: 'roof.3dm' };

describe('Rhino analytical axes', () => {
  it('recognizes the extension only for import', () => {
    expect(formatFor('bridge.3DM')?.id).toBe('rhino');
    expect(formatFor('bridge.3DM')?.write).toBeUndefined();
    expect(formatFor('bridge.gh')).toBeNull();
  });

  it.each([1, 1000])('splits polylines and a span at a T joint, then solves like an independent frame (%s units/m)', scale => {
    const { table, attr, decode } = drawing(scale === 1000);
    const p = (x: number, z: number) => [x * scale, 0, z * scale];
    table.addPolyline([p(0, 0), p(0, 3), p(12, 3)], attr(steel));
    for (const x of [6, 12]) table.addLine(p(x, 0), p(x, 3), attr(steel));
    for (const x of [0, 6, 12]) table.addPoint(p(x, 0), attr({ support: 'fixed' }));
    table.addPoint(p(6, 3), attr({ case: 'L', kN: '[0,0,-10]' }));
    const raw = decode();
    const { model, report } = prepareRead(readDrawing(raw, target.document));
    expect(report.findings.map(f => f.code)).toEqual(['interop.singleCaseCombinations']);
    expect(report.counts).toMatchObject({ nodes: 6, members: 5, supports: 3, loads: 1 });
    expect(checkExchange(model)).toEqual([]);
    expect(model.members.every(m => m.name === 'Roof')).toBe(true);
    const { oracle } = buildPortal({
      bays: 2, stories: 1, frames: 1, height: 3, depth: 1, span: 6,
      members: [{ profile: 0, roll: 0, reversed: false, pinI: false, pinJ: false }],
      nodalLoads: [{ node: 1, f: [0, 0, -10], m: [0, 0, 0], wind: false }],
      lineLoads: [], pointLoads: [], areaLoads: [], combos: [],
    });
    oracle.loadCases = [{ id: 'L', name: 'L', type: 'L' }];
    const reference = solveReactions(oracle);
    expect(Object.keys(reference)).toHaveLength(3);
    installLinked(model, target);
    const imported = currentReactions();
    expect([...Object.values(reference), ...Object.values(imported)].flat().every(Number.isFinite)).toBe(true);
    expect(sameReactions(imported, reference)).toBeNull();
    expect([...modelStore.materials.values()]).toMatchObject([{ gradeId: 'en-s355', fy: 355, fu: 490 }]);
    expect([...modelStore.elements.values()].every(m => m.name === 'Roof')).toBe(true);
    expect(diffWithModel(model, target).diff.changes).toEqual([]);
    raw.items[1]!.tags.material = 'S235';
    const weaker = readDrawing(raw, target.document).model;
    const materialDiff = diffWithModel(weaker, target).diff;
    expect(materialDiff.changes).toMatchObject([{ kind: 'member', fields: ['material'] }]);
    expect(applyChanges(weaker, materialDiff, new Set([materialDiff.changes[0]!.key]), target).applied).toBe(1);
    expect(diffWithModel(weaker, target).diff.changes).toEqual([]);
    raw.items[1]!.tags.profile = 'HEB 200';
    const next = readDrawing(raw, target.document).model;
    const { diff } = diffWithModel(next, target);
    expect(diff.changes).toMatchObject([{ kind: 'member', fields: ['section'] }]);
    expect(applyChanges(next, diff, new Set([diff.changes[0]!.key]), target).applied).toBe(1);
    expect(sameReactions(currentReactions(), solveReactions(next))).toBeNull();
  });

  it('requires explicit layer choices and never overwrites an assigned profile', () => {
    const { table, attr, decode } = drawing();
    table.addLine([0, 0, 0], [1, 0, 0], attr());
    table.addLine([1, 0, 0], [2, 0, 0], attr({ ...steel, kind: 'truss' }));
    const out = readDrawing(decode(), 'frame.3dm');
    expect(out.report.findings[0]?.level).toBe('blocking');
    const row = out.mapping!.rows[0]!;
    expect(row).toMatchObject({ layer: 'Roof', count: 2, tagged: true });
    const resolved = out.mapping!.resolve([{ ...row, profile: 'HEB 200', material: 'S235' }]);
    expect(resolved.model.members.map(m => [m.section, m.kind])).toEqual([['HEB 200', 'frame'], ['IPE 300', 'truss']]);
    expect(resolved.model.source?.supports).toBe('absent');
  });

  it('excludes hidden subtrees and blocks tagged axes that would be lost', () => {
    const { doc, table, attr, decode } = drawing();
    const a = attr(), b = attr(steel);
    const parent = doc.layers().findIndex(a.layerIndex);
    parent.visible = false;
    const child = new r.Layer();
    child.name = 'Axes';
    child.parentLayerId = parent.id;
    a.layerIndex = b.layerIndex = doc.layers().add(child);
    table.addLine([0, 0, 0], [1, 0, 0], a);
    table.addLine([0, 0, 0], [0, 1, 0], b);
    const out = decode();
    expect(out.items).toHaveLength(0);
    expect(out.findings).toMatchObject([{ level: 'skipped' }, { level: 'blocking' }]);
  });

  it('connects crossing axes only at an explicit point and preserves global load units', () => {
    const { doc, table, attr, decode } = drawing();
    doc.settings().modelUnitSystem = r.UnitSystem.Feet;
    table.addLine([-1, 0, 0], [1, 0, 0], attr(steel));
    table.addLine([0, -1, 0], [0, 1, 0], attr(steel));
    expect(readDrawing(decode(), target.document).report.counts).toMatchObject({ members: 2, nodes: 4 });
    table.addPoint([0, 0, 0], attr({ case: 'W', kN: '[3,0,0]' }));
    const { model, report } = readDrawing(decode(), target.document);
    expect(report.counts).toMatchObject({ members: 4, nodes: 5 });
    expect(model.nodes.some(n => n.x === 0.3048)).toBe(true);
    expect(model.loads).toMatchObject([{ kind: 'nodal', f: [3, 0, 0] }]);
  });

  it('blocks excessive coordinates and conflicting object and geometry attributes', () => {
    const { table, attr, decode } = drawing();
    table.addLine([0, 0, 0], [2e7, 0, 0], attr(steel));
    table.addLine([0, 0, 0], [1, 0, 0], attr(steel));
    table.get(1).geometry().setUserString('Stabileo.Material', 'S235');
    expect(decode().findings).toMatchObject([
      { level: 'blocking', code: 'interop.malformed' },
      { level: 'blocking', code: 'rhino.metadata' },
    ]);
  });

  it('refuses unknown units, bad tags, detached loads, duplicate axes and unsupported tagged geometry', () => {
    const { doc, table, attr, decode } = drawing();
    const a = [0, 0, 0], b = [2, 0, 0];
    table.addLine(a, b, attr(steel));
    table.addLine(b, a, attr(steel));
    table.addPoint(a, attr({ support: 'pinned' }));
    table.addPoint(a, attr({ support: 'fixed' }));
    table.addPoint(b, attr({ case: 'L', kN: '[0,1e400,0]' }));
    table.addPoint([3, 0, 0], attr({ case: 'L', kN: '[0,1,0]' }));
    table.addLine(a, [0, 0, 1], attr({ profile: 'IPE 30', material: 'unknown' }));
    const raw = decode();
    const check = () => readDrawing(raw, 'bad.3dm').report.findings.filter(f => f.level === 'blocking').map(f => f.code);
    expect(check()).toEqual(['rhino.profile', 'rhino.material']);
    raw.items.pop();
    expect(check()).toEqual(['rhino.duplicate', 'rhino.metadata', 'rhino.metadata', 'rhino.disconnected']);
    table.addCircle(new r.Circle(1), attr(steel));
    expect(decode().findings).toMatchObject([{ level: 'blocking', code: 'rhino.unsupported' }]);
    doc.settings().modelUnitSystem = r.UnitSystem.None;
    expect(decode().findings).toMatchObject([{ level: 'blocking', code: 'rhino.units' }]);
  });
});

const concrete = { material: 'H-30', thicknessM: '0.18' };
const face = (a: number[], b: number[], c: number[], d: number[]) =>
  r.NurbsSurface.createRuledSurface(new r.LineCurve(a, b), new r.LineCurve(d, c));

// Independently assembled grids: wall in XZ, slab in XY, beam across the slab.
function cantilever(refinement = 1) {
  const x = emptyExchange('reference');
  x.materials.push({ id: 'C', name: 'H-30', kind: 'concrete', e: Math.round(4700 * Math.sqrt(30)), rho: 25, nu: 0.2, fc: 30 },
    { id: 'S', name: 'S355', kind: 'steel', e: 210000, rho: 78.5, nu: 0.3 });
  x.sections.push(catalogueSection('IPE', catalogueProfile('IPE 300')!));
  const n = 2 * refinement;
  const id = (i: number, j: number) => 'n' + ((n + 1) * j + i);
  for (let j = 0; j <= 2 * n; j++) for (let i = 0; i <= n; i++) {
    x.nodes.push({ id: id(i, j), x: i / refinement, y: Math.max(0, j / refinement - 2), z: Math.min(j / refinement, 2) });
    if (!j && i % refinement === 0) x.supports.push({ node: id(i, j), fixed: { ...ALL_FIXED } });
    if (i === n) continue;
    if (j === 3 * refinement) x.members.push({ id: 'b' + i, kind: 'frame', section: 'IPE', material: 'S', i: id(i, j), j: id(i + 1, j) });
    if (j < 2 * n) x.shells.push({ id: id(i, j), thickness: 0.18, material: 'C',
      nodes: [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)] });
  }
  x.loadCases.push({ id: 'L', name: 'L', type: 'L' });
  x.loads.push({ kind: 'nodal', case: 'L', node: id(refinement, 2 * n), f: [0, 0, -10], m: [0, 0, 0] });
  return x;
}

describe('Rhino concrete surfaces', () => {
  function example(scale: number) {
    const { table, attr, decode } = drawing(scale === 1000);
    const p = (x: number, y: number, z: number) => [x * scale, y * scale, z * scale];
    table.addSurface(face(p(0, 0, 2), p(2, 0, 2), p(2, 2, 2), p(0, 2, 2)), attr(concrete));
    table.addBrep(r.Brep.createFromSurface(face(p(0, 0, 0), p(2, 0, 0), p(2, 0, 2), p(0, 0, 2))), attr(concrete));
    table.addLine(p(0, 1, 2), p(2, 1, 2), attr(steel));
    for (const x of [0, 1, 2]) table.addPoint(p(x, 0, 0), attr({ support: 'fixed' }));
    table.addPoint(p(1, 2, 2), attr({ case: 'L', kN: '[0,0,-10]' }));
    const raw = decode();
    const read = (size = 1) => prepareRead(readDrawing(raw, target.document).mapping!.resolve([], size));
    return { raw, read };
  }

  it.each([1, 1000])('shares the slab, wall and beam nodes and matches the reference reactions (%s units/m)', scale => {
    const { read } = example(scale);
    const { model, report } = read();
    expect(report.findings.map(f => f.code)).toEqual(['interop.singleCaseCombinations']);
    expect(report.counts).toMatchObject({ nodes: 15, members: 2, shells: 8, supports: 3, loads: 1 });
    expect(model.materials[0]).toMatchObject({ gradeId: 'cirsoc-h30', fc: 30 });
    const expected = solveReactions(cantilever());
    expect(Object.keys(expected)).toHaveLength(3);
    installLinked(model, target);
    const actual = currentReactions();
    expect([...Object.values(expected), ...Object.values(actual)].flat().every(Number.isFinite)).toBe(true);
    expect(sameReactions(actual, expected)).toBeNull();
    expect(diffWithModel(model, target).diff.changes).toEqual([]);
    const fine = solveReactions(read(0.5).model);
    const fineExpected = solveReactions(cantilever(2));
    expect([...Object.values(fine), ...Object.values(fineExpected)].flat().every(Number.isFinite)).toBe(true);
    expect(sameReactions(fine, fineExpected)).toBeNull();
  });

  it('keeps local pressures during property and load updates and refuses a partial remesh', () => {
    const { raw, read } = example(1000);
    installLinked(read().model, target);
    const quadId = modelStore.model.quads.keys().next().value!;
    modelStore.addSurfaceLoad3D(quadId, -3, modelStore.model.loadCases[0]!.id);
    raw.items[0]!.tags.thicknessm = '0.22';
    const changed = read().model;
    const { diff } = diffWithModel(changed, target);
    expect(diff.changes).toHaveLength(4);
    expect(diff.changes.every(c => c.kind === 'shell' && c.fields?.join() === 'thickness')).toBe(true);
    expect(applyChanges(changed, diff, new Set(diff.changes.map(c => c.key)), target).applied).toBe(4);
    expect(diffWithModel(changed, target).diff.changes).toEqual([]);
    expect(modelStore.model.quads.get(quadId)?.thickness).toBe(0.22);
    expect(modelStore.loads.filter(l => l.type === 'surface3d')).toMatchObject([{ data: { quadId, q: -3 } }]);
    raw.items.find(item => item.tags.kn)!.tags.kn = '[0,0,-12]';
    const loaded = read().model;
    const loads = diffWithModel(loaded, target).diff;
    expect(loads.changes).toMatchObject([{ kind: 'loads' }]);
    applyChanges(loaded, loads, new Set(loads.changes.map(c => c.key)), target);
    expect(modelStore.loads.filter(l => l.type === 'surface3d')).toMatchObject([{ data: { quadId, q: -3 } }]);
    expect(diffWithModel(loaded, target).diff.changes).toEqual([]);
    const refined = read(0.5).model;
    const remesh = diffWithModel(refined, target).diff;
    expect(remesh.replaceMesh).toBe(true);
    expect(applyChanges(refined, remesh, new Set(remesh.changes.map(c => c.key)), target).applied).toBe(0);
    expect(modelStore.model.quads.size).toBe(8);
  });

  it('keeps separate properties on a mixed layer and splits a through column at the interior of a rotated slab', () => {
    const { table, attr, decode } = drawing();
    table.addSurface(face([0, 0, 0], [2, 2, 0], [0, 4, 0], [-2, 2, 0]), attr());
    table.addLine([0, 1, -1], [0, 1, 1], attr());
    const map = readDrawing(decode(), target.document).mapping!;
    expect(map.rows).toMatchObject([{ surface: true, layer: 'Roof' }, { surface: false, layer: 'Roof' }]);
    const rows = map.rows.map(row => row.surface ? { ...row, material: 'H-30', thickness: '0.2' } : { ...row, ...steel });
    const { model, report } = map.resolve(rows, 5);
    expect(report.findings.map(f => f.code)).toEqual(['rhino.noSupports']);
    expect(report.counts).toMatchObject({ members: 2, shells: 4, nodes: 11 });
    expect(model.shells.every(s => s.nodes.includes(model.members[0]!.j))).toBe(true);
    expect(map.resolve(rows.map(row => ({ ...row, ignore: !row.surface })), 5).report.counts).toMatchObject({ members: 0, shells: 1, nodes: 4 });
  });

  it('blocks a joint that the mesh would silently merge', () => {
    const { table, attr, decode } = drawing();
    table.addSurface(face([0, 0, 0], [2, 0, 0], [2, 1, 0], [0, 1, 0]), attr(concrete));
    table.addPoint([0.00005, 1, 0], attr({ support: 'fixed' }));
    const out = readDrawing(decode(), target.document).mapping!.resolve([], 0.5);
    expect(out.report.findings).toMatchObject([{ level: 'blocking', code: 'rhino.mesh' }]);
    expect(out.model.shells).toHaveLength(0);
  });

  it('refuses overlaps, unsupported geometry, bad properties and excessive grids before installation', () => {
    const { table, attr, decode } = drawing();
    const slab = (x: number) => face([x, 0, 0], [x + 2, 0, 0], [x + 2, 2, 0], [x, 2, 0]);
    table.addSurface(slab(0), attr(concrete));
    const raw = decode();
    const blocking = (size: number) => readDrawing(raw, target.document).mapping!.resolve([], size).report.findings.filter(f => f.level === 'blocking').map(f => f.code);
    for (const size of [0, -1, 1e-300, Infinity, NaN, 0.001]) expect(blocking(size)).toContain('rhino.mesh');
    raw.items[0]!.tags.thicknessm = '1e400';
    expect(blocking(1)).toContain('interop.malformed');
    raw.items[0]!.tags.thicknessm = '-0.15';
    expect(blocking(1)).toContain('interop.malformed');
    raw.items[0]!.tags.thicknessm = '0.18';
    raw.items[0]!.tags.material = 'S355';
    expect(blocking(1)).toContain('rhino.material');
    table.addSurface(slab(1.5), attr(concrete));
    expect(readDrawing(decode(), target.document).mapping!.resolve([], 1).report.findings).toContainEqual(expect.objectContaining({ level: 'blocking', code: 'rhino.overlap' }));
    table.addSurface(face([0, 0, 0], [2, 0, 0], [2, 2, 1], [0, 2, 0]), attr(concrete));
    table.addBrep(r.Brep.createFromBoundingBox(new r.BoundingBox([0, 0, 0], [1, 1, 1])), attr());
    expect(decode().findings).toMatchObject([{ level: 'blocking', code: 'rhino.surface' }, { level: 'skipped', code: 'rhino.surface' }]);
  });
});

// Extract an actual trimmed face from a capped profile, including its inner Brep edges.
function trimmed(outer: number[][], holes: number[][][] = []) {
  const curve = (ring: number[][]) => new r.PolylineCurve([...ring, ring[0]!].map(([x, y]) => [x!, y!, 0]));
  const ext = r.Extrusion.create(curve(outer), 1, true);
  for (const h of holes) expect(ext.addInnerProfile(curve(h))).toBe(true);
  const faces = ext.toBrep(true).faces();
  return faces.get(faces.count - 1).duplicateFace(false);
}

const floor = [[0, 0], [6, 0], [6, 4], [0, 4]];
const opening = [[2, 1], [2, 3], [4, 3], [4, 1]];

describe('Rhino trimmed faces', () => {
  it('reconstructs shuffled loops while rejecting broken, crossing, nested or touching boundaries', () => {
    const loop = (ps: number[][]) => sides(ps.map(([x, y]) => [x!, y!, 0]));
    const read = (hole: number[][]) => boundary([...loop(floor), ...loop(opening), ...loop(hole)], [0, 0, 1]);
    const edges = [...loop(opening), ...loop(floor)];
    edges[1]!.reverse();
    const result = boundary(edges.reverse(), [0, 0, -1]);
    expect(result?.holes).toHaveLength(1);
    expect(result!.outer.map(p => p[0])).toContain(6);
    expect(boundary(edges.slice(1), [0, 0, 1])).toBeNull();
    expect(read([[1, 1], [1, 2], [3, 2]])).toBeNull();
    expect(read([[2.5, 2], [3, 2.5], [3.5, 2]])).toBeNull();
    expect(read([[0, 1], [1, 2], [1, 1]])).toBeNull();
    expect(read([[7, 1], [7, 2], [8, 2]])).toBeNull();
    expect(boundary(loop([[0, 0], [4, 0], [0, 2], [2, 2]]), [0, 0, 1])).toBeNull();
  });

  it('matches a manual grid with a 2 by 2 m opening', () => {
    const { table, attr, decode } = drawing();
    table.addBrep(trimmed(floor, [opening]), attr(concrete));
    const x = emptyExchange('reference');
    x.materials.push({ id: 'C', name: 'H-30', kind: 'concrete', e: Math.round(4700 * Math.sqrt(30)), rho: 25, nu: 0.2, fc: 30 });
    const id = (i: number, j: number) => i + ',' + j;
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= 6; i++) {
      if (i === 3 && j === 2) continue;
      x.nodes.push({ id: id(i, j), x: i, y: j, z: 1 });
      if (i % 6 === 0 && j % 4 === 0) {
        x.supports.push({ node: id(i, j), fixed: { ...ALL_FIXED } });
        table.addPoint([i, j, 1], attr({ support: 'fixed' }));
      }
      if (i === 6 || j === 4 || (i >= 2 && i < 4 && j >= 1 && j < 3)) continue;
      x.shells.push({ id: id(i, j), thickness: 0.18, material: 'C',
        nodes: [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)] });
    }
    x.loadCases.push({ id: 'L', name: 'L', type: 'L' });
    x.loads.push({ kind: 'nodal', case: 'L', node: id(3, 4), f: [0, 0, -10], m: [0, 0, 0] });
    table.addPoint([3, 4, 1], attr({ case: 'L', kN: '[0,0,-10]' }));
    const { model, report } = prepareRead(readDrawing(decode(), target.document).mapping!.resolve([], 1));
    expect(report.findings.map(f => f.code)).toEqual(['interop.singleCaseCombinations']);
    expect(report.counts).toMatchObject({ nodes: 34, shells: 20, supports: 4, loads: 1 });
    const imported = solveReactions(model), reference = solveReactions(x);
    expect(Object.keys(imported)).toHaveLength(4);
    expect([...Object.values(reference), ...Object.values(imported)].flat().every(Number.isFinite)).toBe(true);
    expect(sameReactions(imported, reference)).toBeNull();
  });

  it('builds the same connected slab with a diagonal as the other panel readers, retaining Rhino ids', () => {
    const { table, attr, decode } = drawing();
    table.addBrep(trimmed(floor), attr(concrete));
    table.addLine([0, 0, 1], [6, 4, 1], attr(steel));
    for (const [x, y] of floor) table.addPoint([x!, y!, 1], attr({ support: 'fixed' }));
    const raw = decode();
    const { model, report } = readDrawing(raw, target.document).mapping!.resolve([], 1);
    expect(report.findings).toEqual([]);
    const face = raw.items[0]!, axis = raw.items[1]!;
    const shared = meshPanels(
      [{ id: face.id, outline: face.points, thickness: 0.18, material: 'cirsoc-h30' }],
      [{ id: axis.id, start: axis.points[0]!, end: axis.points[1]! }],
      face.points, () => 1,
    );
    expect(shared.meshes).toHaveLength(1);
    const mesh = shared.meshes[0]!;
    const xyz = new Map(model.nodes.map(n => [n.id, [n.x, n.y, n.z]]));
    expect(model.shells.map(s => s.nodes.map(id => xyz.get(id)))).toEqual(mesh.cells.map(c => c.map(i => mesh.points[i])));
    expect(model.shells.every((s, k) => s.id === face.id + '/' + k)).toBe(true);
    expect(model.nodes.some(n => n.id === 'mesh:1000000,0,1000000')).toBe(true);
  });

  it('keeps distinct Rhino joints that fall in one millimetre bucket', () => {
    const { table, attr, decode } = drawing();
    table.addBrep(trimmed(floor), attr(concrete));
    table.addPoint([1, 1, 1], attr({ support: 'fixed' }));
    table.addPoint([1.0003, 1, 1], attr({ support: 'fixed' }));
    const { model, report } = readDrawing(decode(), target.document).mapping!.resolve([], 1);
    expect(report.findings).toEqual([]);
    expect(model.supports).toHaveLength(2);
    expect(model.supports[0]!.node).not.toBe(model.supports[1]!.node);
    expect(model.shells.some(s => s.nodes.includes('mesh:1000000,0,1000000') && s.nodes.includes('mesh:1000300,0,1000000'))).toBe(true);
  });

  it('follows a diagonal beam right up to both edges of a void and solves the frame and slab together', () => {
    const { table, attr, decode } = drawing();
    table.addBrep(trimmed(floor, [opening]), attr(concrete));
    table.addLine([0, 0, 1], [6, 4, 1], attr(steel));
    for (const [x, y] of floor) table.addPoint([x!, y!, 1], attr({ support: 'fixed' }));
    table.addPoint([3, 4, 1], attr({ case: 'L', kN: '[0,0,-10]' }));
    const { model, report } = prepareRead(readDrawing(decode(), target.document).mapping!.resolve([], 1));
    expect(report.findings.map(f => f.code)).toEqual(['interop.singleCaseCombinations']);
    const nodes = new Map(model.nodes.map(n => [n.id, n]));
    const edges = new Set(model.shells.flatMap(s => s.nodes.map((a, k, ns) => [a, ns[(k + 1) % ns.length]].sort().join('/'))));
    // The quad subdivision of this constrained mesh fails the MITC4 distortion check.
    expect(model.shells.length).toBeGreaterThan(0);
    expect(model.shells.every(s => s.nodes.length === 3)).toBe(true);
    const free = model.members.filter(m => !edges.has([m.i, m.j].sort().join('/')));
    expect(model.members.length).toBeGreaterThan(2);
    expect(free).toHaveLength(1);
    expect(nodes.get(free[0]!.i)!.x).toBeCloseTo(2, 8);
    expect(nodes.get(free[0]!.j)!.x).toBeCloseTo(4, 8);
    const reactions = Object.values(solveReactions(model));
    expect(reactions.flat().every(Number.isFinite)).toBe(true);
    expect(reactions.reduce((sum, l) => sum + l[2]!, 0)).toBeCloseTo(10, 6);
  });

  it('keeps a concave outline and two openings, rejecting a load inside an opening', () => {
    const { table, attr, decode } = drawing();
    table.addBrep(trimmed([[0, 0], [8, 0], [8, 4], [6, 4], [6, 6], [0, 6]],
      [opening, [[5, 1], [5, 3], [7, 3], [7, 1]]]), attr(concrete));
    const read = (size: number) => readDrawing(decode(), target.document).mapping!.resolve([], size);
    expect(read(1).model.shells).toHaveLength(36);
    expect(read(1e-300).report.findings.map(f => f.code)).toContain('rhino.mesh');
    table.addPoint([3, 2, 1], attr({ case: 'L', kN: '[0,0,-10]' }));
    expect(read(1).report.findings).toContainEqual(expect.objectContaining({ level: 'blocking', code: 'rhino.disconnected' }));
  });

  it('shares the crossing node of diagonal beams on concrete but leaves a crossing inside a void free', () => {
    for (const holes of [[], [opening]]) {
      const { table, attr, decode } = drawing();
      table.addBrep(trimmed(floor, holes), attr(concrete));
      table.addLine([0, 0, 1], [6, 4, 1], attr(steel));
      table.addLine([0, 4, 1], [6, 0, 1], attr(steel));
      const { model, report } = readDrawing(decode(), target.document).mapping!.resolve([], 1);
      expect(report.findings.map(f => f.code)).toEqual(['rhino.noSupports']);
      const joint = model.nodes.find(n => Math.hypot(n.x - 3, n.y - 2) < 1e-6);
      if (holes.length) expect(joint).toBeUndefined();
      else {
        expect(joint).toBeDefined();
        expect(model.members.filter(m => m.i === joint!.id || m.j === joint!.id)).toHaveLength(4);
        expect(model.shells.some(s => s.nodes.includes(joint!.id))).toBe(true);
      }
    }
  });

  it('blocks a circular cutout instead of treating the cap as a solid rectangle', () => {
    const { table, attr, decode } = drawing();
    const ext = r.Extrusion.create(new r.PolylineCurve([...floor, floor[0]!].map(p => [...p, 0])), 1, true);
    const circle = new r.Circle(0.6);
    circle.center = [3, 2, 0];
    const arc = r.ArcCurve.createFromCircle(circle);
    arc.reverse();
    expect(ext.addInnerProfile(arc)).toBe(true);
    const faces = ext.toBrep(true).faces();
    table.addBrep(faces.get(faces.count - 1).duplicateFace(false), attr(concrete));
    expect(decode().findings).toMatchObject([{ level: 'blocking', code: 'rhino.surface' }]);
  });

  it('blocks overlapping panels and a diagonal constraint lost near a separate joint', () => {
    const { table, attr, decode } = drawing();
    table.addBrep(trimmed(floor, [opening]), attr(concrete));
    table.addLine([0, 0, 1], [6, 4, 1], attr(steel));
    table.addPoint([1, 0.7, 1], attr({ support: 'fixed' }));
    const blocked = (drawing: ReturnType<typeof decode>) => {
      const out = readDrawing(drawing, target.document).mapping!.resolve([], 1);
      expect(out.report.findings).toMatchObject([{ level: 'blocking', code: 'rhino.mesh' }]);
      expect(out.model.shells).toHaveLength(0);
    };
    blocked(decode());
    table.addBrep(trimmed([[1, 0], [5, 1], [2, 2]]), attr(concrete));
    const raw = decode();
    blocked({ ...raw, items: raw.items.filter(item => item.surface) });
  });

  it('matches a tapered slab to a wall and updates both triangles and quads by their linked ids', () => {
    const { table, attr, decode } = drawing();
    table.addBrep(trimmed([[0, 0], [5, 0], [4, 3], [0, 3]]), attr(concrete));
    table.addSurface(face([0, 0, -1], [5, 0, -1], [5, 0, 1], [0, 0, 1]), attr(concrete));
    const raw = decode();
    const read = () => readDrawing(raw, target.document).mapping!.resolve([], 1);
    const { model, report } = read();
    expect(report.findings.map(f => f.code)).toEqual(['rhino.noSupports']);
    expect(new Set(model.shells.map(s => s.nodes.length))).toEqual(new Set([3, 4]));
    installLinked(model, target);
    expect(diffWithModel(model, target).diff.changes).toEqual([]);
    for (const item of raw.items) item.tags.thicknessm = '0.21';
    const changed = read().model;
    const { diff } = diffWithModel(changed, target);
    expect(diff.changes).toHaveLength(model.shells.length);
    expect(applyChanges(changed, diff, new Set(diff.changes.map(c => c.key)), target).applied).toBe(model.shells.length);
    expect(diffWithModel(changed, target).diff.changes).toEqual([]);
  });
});
