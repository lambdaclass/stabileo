import { beforeAll, describe, expect, it } from 'vitest';
import rhino3dm from 'rhino3dm';
import { decode3dm } from '../rhino/decode';
import { readDrawing } from '../rhino/read';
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
