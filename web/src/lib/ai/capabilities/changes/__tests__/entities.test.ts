import { describe, expect, it } from 'vitest';
import '../../../../store/index';
import { getMaterialPresets } from '../../../../data/material-presets';
import { SECTION_SHAPES } from '../../../../data/section-shapes';
import { validateSnapshot } from '../../validate-snapshot';
import { applyChanges } from '../apply';
import { MATERIAL_FAMILIES } from '../define-material';
import { sectionFields } from '../define-section';
import { DEFAULT_GRADES, type EditAids } from '../refs';

type Row = Record<string, unknown>;
type Snap = Record<string, Array<[number, Row]>> & { loads: Array<{ type: string; data: Row }>; loadCases: Row[]; combinations: Row[]; constraints: Row[]; nextId: Record<string, number> };

const frame = (mode: '2d' | '3d') => {
  const at = (x: number, up: number) => (mode === '3d' ? { x, y: 0, z: up } : { x, y: up });
  return {
    analysisMode: mode,
    nodes: [[1, { id: 1, ...at(0, 0) }], [2, { id: 2, ...at(0, 4) }], [3, { id: 3, ...at(6, 4) }], [4, { id: 4, ...at(6, 0) }]],
    elements: [[1, 1, 2], [2, 2, 3], [3, 4, 3]].map(([id, i, j]) => [id, { id, type: 'frame', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 }]),
    materials: [[1, { id: 1, name: 'A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }]],
    sections: [[1, { id: 1, name: 'HEB 200', a: 0.00781, iy: 5.696e-5, iz: 2.003e-5, shape: 'H', h: 0.2, b: 0.2 }]],
    supports: [[1, { id: 1, nodeId: 1, type: mode === '3d' ? 'fixed3d' : 'fixed' }], [2, { id: 2, nodeId: 4, type: mode === '3d' ? 'fixed3d' : 'fixed' }]],
    loadCases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }, { id: 3, name: 'Wind X', type: 'W' }],
    combinations: [{ id: 1, name: '1.2D + 1.6L', factors: [{ caseId: 1, factor: 1.2 }, { caseId: 2, factor: 1.6 }] }],
    loads: mode === '3d'
      ? [{ type: 'distributed3d', data: { id: 1, elementId: 2, qYI: 0, qYJ: 0, qZI: -5, qZJ: -5, caseId: 1 } }, { type: 'nodal3d', data: { id: 2, nodeId: 2, fx: 10, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, caseId: 3, generatedBy: 'x' } }]
      : [{ type: 'distributed', data: { id: 1, elementId: 2, qI: -5, qJ: -5, caseId: 1 } }],
    nextId: { node: 5, element: 4, material: 2, section: 2, support: 3, load: 3, loadCase: 4, combination: 2 },
  };
};
function change(changes: unknown | unknown[], mode: '2d' | '3d' = '3d', aids: EditAids = DEFAULT_GRADES): Snap {
  const s = applyChanges(frame(mode), Array.isArray(changes) ? changes : [changes], aids).snapshot;
  validateSnapshot(s, { existingModel: true });
  return s as unknown as Snap;
}
const last = (rows: Array<[number, Row]>) => rows.at(-1)![1];
const addSection = (data: unknown, mode: '2d' | '3d' = '3d') => last(change({ do: 'add', what: 'section', data }, mode).sections!);

describe('sections of any shape', () => {
  it.each([[{ shape: 'rect', b: 0.3, h: 0.5 }, { shape: 'concrete-rect', b: 0.3, h: 0.5 }], [{ shape: 'Circular', d: 0.4 }, { shape: 'concrete-circular', d: 0.4 }], [{ shape: 'square', a: 0.3 }, { shape: 'concrete-square', a: 0.3 }]])('%j is the solid section it says', (said, asked) => {
    const none = () => { throw new Error('one material'); };
    expect(sectionFields(said, none)).toEqual(sectionFields(asked, none));
  });
  it.each(SECTION_SHAPES.map((s) => [s.id, s] as const))('%s, with the properties the app computes for it', (id, def) => {
    const made = addSection({ name: `my ${id}`, shape: id, ...Object.fromEntries(def.params.map((p) => [p.id, p.defaultValue])) });
    expect(made).toMatchObject({ name: `my ${id}`, built: { shapeType: id } });
    for (const k of ['a', 'iy', 'iz', 'h', 'b']) expect(made[k], k).toBeGreaterThan(0);
  });

  it('a 30 × 50 cm rectangle has bh, bh³/12 about its strong axis and hb³/12 about its weak one', () => {
    const s = addSection({ shape: 'concrete-rect', b: 0.3, h: 0.5 });
    expect(s.a).toBeCloseTo(0.15, 9);
    expect(s.iy).toBeCloseTo((0.3 * 0.5 ** 3) / 12, 9);
    expect(s.iz).toBeCloseTo((0.5 * 0.3 ** 3) / 12, 9);
  });

  it('profiles, compound profiles, outlines drawn from pieces and declared numbers', () => {
    expect(addSection({ profile: 'UPN 200', arrangement: 'doubleFacing', gap_mm: 100 }).composition).toBeTruthy();
    const tee = addSection({ name: 'T soldada', parts: [{ shape: { kind: 'rect', b: 0.2, h: 0.02 }, at: [0, 0.16] }, { shape: { kind: 'rect', b: 0.01, h: 0.3 }, at: [0, 0] }] });
    expect(tee.a).toBeCloseTo(0.2 * 0.02 + 0.01 * 0.3, 6);
    expect(addSection({ name: 'Mía', properties: { a: 0.01, iy: 1e-4, iz: 5e-5, j: 1e-6 } })).toMatchObject({ name: 'Mía', a: 0.01, iy: 1e-4, iz: 5e-5, j: 1e-6 });
  });

  it('says what is wrong with one that cannot be', () => {
    expect(() => addSection({ shape: 'concrete-square', a: 30 })).toThrow(/30 cm is 0.3/);
    expect(() => addSection({ shape: 'concrete-rect', b: 0.3 })).toThrow(/h missing/);
    expect(() => addSection('Cualquiera')).toThrow(/define it with its shape and dimensions/);
  });

  it('redefined in place, it changes for every member that has it', () => {
    const s = change({ do: 'set', what: 'section', where: { name: 'HEB 200' }, data: { shape: 'concrete-circular', d: 0.4, name: 'Pilar 40' } });
    expect(s.sections).toHaveLength(1);
    expect(s.sections![0]![1]).toMatchObject({ id: 1, name: 'Pilar 40' });
    expect(s.sections![0]![1].a).toBeCloseTo(Math.PI * 0.2 ** 2, 3);
  });

  it('goes only when nothing is made of it', () => {
    expect(() => change({ do: 'remove', what: 'section', where: { name: 'HEB 200' } })).toThrow(/in use/);
    const s = change([{ do: 'set', what: 'member', where: {}, data: { section: 'IPE 300' } }, { do: 'remove', what: 'section', where: { unused: true } }]);
    expect(s.sections!.map(([, d]) => d.name)).toEqual(['IPE 300']);
  });
});

describe('materials', () => {
  const family = (p: { category: string }) => Object.entries(MATERIAL_FAMILIES).find(([, c]) => c === p.category)![0];
  it.each(getMaterialPresets().filter((p) => p.gradeId).map((p) => [`${p.name} (${family(p)})`, p] as const))('%s by its name', (_label, p) => {
    expect(last(change({ do: 'add', what: 'material', data: { grade: p.name, family: family(p) } }, '3d', { ...DEFAULT_GRADES, region: p.region }).materials!)).toMatchObject({ e: p.e, rho: p.rho });
  });

  it('a name that is both a concrete and a timber is asked about, never guessed', () => {
    const eu: EditAids = { ...DEFAULT_GRADES, region: 'EU' };
    expect(() => change({ do: 'add', what: 'material', data: { grade: 'C30' } }, '3d', eu)).toThrow(/both a .*concrete \(C30\/37\).*family/);
    expect(last(change({ do: 'add', what: 'material', data: { grade: 'C30', family: 'concrete' } }, '3d', eu).materials!).gradeId).toBe('en-c30');
    expect(last(change({ do: 'add', what: 'material', data: 'C24' }, '3d', eu).materials!).name).toBe('C24');
  });

  it('by family and strength, by its own numbers, and by the country of the project where a name is shared', () => {
    expect(last(change({ do: 'add', what: 'material', data: { family: 'concrete', fc: 35 } }).materials!)).toMatchObject({ fc: 35, rho: 25 });
    expect(last(change({ do: 'add', what: 'material', data: { name: 'Bambú', e: 15000, nu: 0.3, rho: 7, fy: 60 } }).materials!)).toMatchObject({ name: 'Bambú', e: 15000, fy: 60 });
    expect(last(change({ do: 'add', what: 'material', data: { grade: 'C25/30' } }, '3d', { ...DEFAULT_GRADES, region: 'EU' }).materials!).gradeId).toBe('en-c25');
  });

  it('a concrete section brings the project\'s concrete, and a profile its steel back', () => {
    const br: EditAids = { region: 'BR', concreteGrade: 'nbr-c25', steelGrade: 'nbr-mr250' };
    const s = change({ do: 'set', what: 'member', where: { part: 'column' }, data: { section: 'H.A. Rect 20x40 cm' } }, '3d', br);
    expect(last(s.materials!).gradeId).toBe('nbr-c25');
    expect(s.elements!.map(([, e]) => e.materialId)).toEqual([2, 1, 2]);
    const back = applyChanges(s as never, [{ do: 'set', what: 'member', where: { part: 'column' }, data: { section: 'IPE 300' } }], br).snapshot as unknown as Snap;
    expect(back.elements!.map(([, e]) => e.materialId)).toEqual([1, 1, 1]);
  });
});

describe('supports', () => {
  it('take the place of the one a node has, and change type without keeping what the old one stated', () => {
    const s = change({ do: 'add', what: 'support', where: { nodes: undefined, ids: [1] }, data: { type: 'spring3d', kx: 1000, kz: 5000 } });
    expect(s.supports!.map(([, x]) => x)).toEqual([{ id: 2, nodeId: 4, type: 'fixed3d' }, { id: 3, nodeId: 1, type: 'spring3d', kx: 1000, kz: 5000 }]);
    expect(change({ do: 'set', what: 'support', where: {}, data: { type: 'pinned' } }, '2d').supports!.map(([, x]) => x.type)).toEqual(['pinned', 'pinned']);
    expect(() => change({ do: 'set', what: 'support', where: {}, data: { type: 'pinned3d' } }, '2d')).toThrow(/must be one of fixed, pinned, rollerX/);
  });
});

describe('loads', () => {
  const add = (where: unknown, data: Row, mode: '2d' | '3d' = '3d') => change({ do: 'add', what: 'load', where, data }, mode).loads.at(-1)!;
  it('on what where picks, in the case named', () => {
    expect(add({ orientation: 'horizontal' }, { type: 'distributed3d', qZI: -3, qZJ: -3, case: 'Live' })).toEqual({ type: 'distributed3d', data: { id: 3, elementId: 2, qYI: 0, qYJ: 0, qZI: -3, qZJ: -3, caseId: 2 } });
    expect(add({ ids: [3] }, { type: 'nodal3d', fz: -20 }).data).toMatchObject({ nodeId: 3, fz: -20, fx: 0, caseId: 1 });
    expect(add({ ids: [2] }, { type: 'pointOnElement', a: 3, p: -8, case: 'W' }, '2d').data).toMatchObject({ elementId: 2, a: 3, p: -8, caseId: 3 });
    expect(add({ ids: [2] }, { type: 'thermal', dtUniform: 20 }, '2d').data).toMatchObject({ dtUniform: 20, dtGradient: 0 });
  });
  it('off the member, of the other workspace or in a case there is none of, are refused with the way out', () => {
    expect(() => add({ ids: [2] }, { type: 'pointOnElement3d', a: 9, pz: -1 })).toThrow(/off member 2, 6.000 m long/);
    expect(() => add({ ids: [2] }, { type: 'distributed', qI: 1, qJ: 1 })).toThrow(/must be one of nodal3d/);
    expect(() => add({ ids: [2] }, { type: 'nodal3d', fz: -1, case: 'Snow' })).toThrow(/1 Dead, 2 Live, 3 Wind X.*add it first/);
  });
  it('changed by hand, one the generator wrote is no longer its', () => {
    const s = change({ do: 'set', what: 'load', where: { case: 'Wind X' }, data: { fx: 15 } });
    expect(s.loads[1]!.data).toMatchObject({ fx: 15 });
    expect(s.loads[1]!.data).not.toHaveProperty('generatedBy');
    expect(change({ do: 'remove', what: 'load', where: { case: 'Dead' } }).loads).toHaveLength(1);
  });
});

describe('load cases and combinations', () => {
  it('are added and combined by name', () => {
    const s = change([
      { do: 'add', what: 'load_case', data: { name: 'Snow', type: 'S' } },
      { do: 'add', what: 'load', where: { ids: [2] }, data: { type: 'distributed3d', qZI: -2, qZJ: -2, case: 'Snow' } },
      { do: 'add', what: 'combination', data: { name: '1.2D + 1.6S', factors: [{ case: 'Dead', factor: 1.2 }, { case: 'Snow', factor: 1.6 }] } },
    ]);
    expect(s.combinations.at(-1)).toEqual({ id: 2, name: '1.2D + 1.6S', factors: [{ caseId: 1, factor: 1.2 }, { caseId: 4, factor: 1.6 }] });
    expect(s.loads.at(-1)!.data.caseId).toBe(4);
    expect(s.nextId).toMatchObject({ loadCase: 5, combination: 3 });
  });
  it('removed, a case takes its loads and its factors with it, and the last one stays', () => {
    const s = change({ do: 'remove', what: 'load_case', where: { name: 'Dead' } });
    expect(s.loads.map((l) => l.data.caseId)).toEqual([3]);
    expect(s.combinations[0]!.factors).toEqual([{ caseId: 2, factor: 1.6 }]);
    expect(() => change({ do: 'remove', what: 'load_case', where: {} })).toThrow(/at least one load case/);
    expect(() => change({ do: 'add', what: 'load_case', data: { name: 'Live', type: 'L' } })).toThrow(/already load case 2/);
  });
});

describe('slabs, links, groups and settings', () => {
  const slab = { do: 'add', what: 'shell', data: { nodes: [2, 3, [6, 5, 4], [0, 5, 4]], thickness: 0.15 } };
  const beams = [{ do: 'add', what: 'member', data: { from: [0, 5, 4], to: [0, 0, 4], section: 'HEB 200' } }, { do: 'add', what: 'member', data: { from: [6, 5, 4], to: [6, 0, 4], section: 'HEB 200' } }];
  it('a slab on nodes there and new, of the project\'s concrete, takes a load per m² and goes with it', () => {
    const s = change([slab, ...beams, { do: 'add', what: 'load', where: { material: 'H-25' }, data: { type: 'surface3d', q: 4, case: 'Live' } }]);
    expect(s.quads![0]![1]).toMatchObject({ thickness: 0.15, materialId: 2 });
    expect(s.loads.at(-1)).toEqual({ type: 'surface3d', data: { id: 3, quadId: 1, q: 4, caseId: 2 } });
    const gone = applyChanges(s as never, [{ do: 'remove', what: 'shell', where: {} }]).snapshot as unknown as Snap;
    expect(gone.loads).toHaveLength(2);
    expect(() => change(slab, '2d')).toThrow(/for 3D models/);
  });
  it('rigid links and springs between nodes', () => {
    const s = change([{ do: 'add', what: 'link', data: { type: 'rigidLink', masterNode: 2, slaveNode: 3 } }, { do: 'add', what: 'spring_link', data: { nodeI: 1, nodeJ: 4, kAxial: 500 } }]);
    expect(s.constraints).toEqual([{ type: 'rigidLink', masterNode: 2, slaveNode: 3, dofs: [0, 1, 2, 3, 4, 5] }]);
    expect(s.connectors).toEqual([[1, { id: 1, nodeI: 1, nodeJ: 4, kAxial: 500 }]]);
    const cut = applyChanges(s as never, [{ do: 'remove', what: 'node', where: { ids: [4] } }]).snapshot as unknown as Snap;
    expect(cut.connectors).toEqual([]);
    expect(() => change({ do: 'add', what: 'link', data: { type: 'rigidLink', masterNode: 2, slaveNode: 9 } })).toThrow(/nodes 9 are not in the model/);
  });
  it('a group picked by what its members are, then used to pick them', () => {
    const s = change([{ do: 'add', what: 'group', where: { part: 'column' }, data: { name: 'Columnas' } }, { do: 'set', what: 'member', where: { group: 'Columnas' }, data: { section: 'HEB 240' } }]);
    expect(s.groups![0]![1]).toMatchObject({ name: 'Columnas', kind: 'selection', origin: 'user', members: { elements: [1, 3] } });
    expect(s.elements!.map(([, e]) => e.sectionId)).toEqual([2, 1, 2]);
  });
  it('the project\'s name, client, limits, self-weight and grid', () => {
    const s = change({ do: 'set', what: 'project', data: {
      name: 'Galpón', info: { client: 'ACME' }, deflection_limits: [{ scope: { kind: 'memberKind', value: 'beam' }, n: 400 }],
      analysis: { selfWeight: [{ case: 'Dead' }] }, grid: { x: [0, 6], y: [0], levels: [{ z: 0 }, { name: 'Techo', z: 4 }] },
    } }) as unknown as Row;
    expect(s).toMatchObject({ name: 'Galpón', projectInfo: { client: 'ACME' }, analysis: { selfWeight: [{ caseId: 1, factor: -1, direction: 'Z' }] } });
    expect((s.deflectionLimits as { rules: Row[] }).rules).toEqual([{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 400, direction: 'resultant' }]);
    expect((s.grid as { axes: Row[]; levels: Row[] }).axes.map((a) => [a.name, a.axis, a.at])).toEqual([['A', 'x', 0], ['B', 'x', 6], ['1', 'y', 0]]);
    expect(() => change({ do: 'set', what: 'project', data: { regulations: {} } })).toThrow(/use_app use_codes/);
  });
});

describe('foundations and the ground', () => {
  const soil = { do: 'add', what: 'soil', data: { name: 'Limo', bearing: { allowableBearingKPa: 150 }, unit_weight: 18 } };
  const footings = { do: 'add', what: 'footing', where: { supported: true }, data: { B: 1.6, L: 1.8, thickness: 0.4, material: 'H-25' } };
  const geo = (s: Snap) => (s as unknown as { geotechnical: { profiles: Row[]; defaultProfileId: number } }).geotechnical;
  it('one footing under every support, on the ground given, which is an assumption without its study', () => {
    const s = change([soil, footings]);
    expect(geo(s)).toMatchObject({ defaultProfileId: 1, profiles: [{ id: 1, name: 'Limo', bearing: { kind: 'allowablePressure', allowableBearingKPa: 150 }, provenance: { source: 'assumed' } }] });
    expect(s.footings!.map(([, f]) => [f.nodeId, f.B, f.L, f.soilProfileId, f.kind, f.foundingElevation])).toEqual([[1, 1.6, 1.8, 1, 'isolated', 0], [4, 1.6, 1.8, 1, 'isolated', 0]]);
    expect(s.nextId).toMatchObject({ footing: 3, soilProfile: 2 });
  });
  it('a node with a footing does not get a second one', () => {
    const one = { ...footings, where: undefined, data: { ...footings.data, node: 1 } };
    expect(() => change([one, footings])).toThrow(/node 1 already has footing 1/);
    expect(change([one, { ...one, data: { ...one.data, node: 4 } }]).footings).toHaveLength(2);
  });
  it('a change to one retires its design, and ground removed leaves its footings without any', () => {
    const s = change([soil, footings]), aids = DEFAULT_GRADES;
    const wide = applyChanges(s as never, [{ do: 'set', what: 'footing', where: { nodes: [4] }, data: { B: 2 } }], aids).snapshot as unknown as Snap;
    expect(wide.footings!.map(([, f]) => [f.B, f.revision])).toEqual([[1.6, 1], [2, 2]]);
    const bare = applyChanges(s as never, [{ do: 'remove', what: 'soil', where: {} }], aids).snapshot as unknown as Snap;
    expect(bare.footings!.map(([, f]) => f.soilProfileId)).toEqual([null, null]);
    expect(geo(bare)).toMatchObject({ profiles: [], defaultProfileId: null });
  });
  it('go with the node they stand on, and are asked for their size and for 3D', () => {
    const s = applyChanges(change(footings) as never, [{ do: 'remove', what: 'node', where: { ids: [4] } }]).snapshot as unknown as Snap;
    expect(s.footings!.map(([, f]) => f.nodeId)).toEqual([1]);
    expect(() => change({ ...footings, data: { B: 1 } })).toThrow(/needs L/);
    expect(() => change(soil, '2d')).toThrow(/for 3D models/);
  });
});

it('leaves the model it was given untouched', () => {
  const s = frame('3d'), copy = structuredClone(s);
  applyChanges(s, [{ do: 'remove', what: 'member', where: { ids: [2] } }, { do: 'set', what: 'node', where: {}, data: { move: [1, 0, 0] } }]);
  expect(s).toEqual(copy);
});

describe('a sloping load on a member a new one cuts', () => {
  const cut = (load: Record<string, unknown>, space: boolean) => {
    const at = (x: number, up: number) => (space ? { x, y: 0, z: up } : { x, y: up });
    const snap = {
      analysisMode: space ? '3d' : '2d',
      nodes: [[1, { id: 1, ...at(0, 0) }], [2, { id: 2, ...at(6, 0) }], [3, { id: 3, ...at(2, 3) }]],
      elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }]],
      sections: [[1, { id: 1, name: 'IPE 200' }]], materials: [[1, { id: 1, name: 'A36', e: 200000, fy: 250 }]], supports: [], loads: [load],
    };
    const ends = space ? { from: [2, 0, 3], to: [2, 0, 0] } : { from: [2, 3], to: [2, 0] };
    const out = applyChanges(snap as never, [{ do: 'add', what: 'member', data: { ...ends, section: 'IPE 200' } }], DEFAULT_GRADES).snapshot;
    return (out.loads as Array<{ data: Record<string, number> }>).map((l) => l.data);
  };
  it('goes on along both pieces as one line, with the same total', () => {
    const [a, b] = cut({ type: 'distributed', data: { id: 1, elementId: 1, qI: 0, qJ: 12 } }, false);
    expect([a!.qI, a!.qJ, b!.qI, b!.qJ].map((q) => +q!.toFixed(9))).toEqual([0, 4, 4, 12]);
    expect(((a!.qI! + a!.qJ!) / 2) * 2 + ((b!.qI! + b!.qJ!) / 2) * 4).toBeCloseTo(36, 9);
    expect(a!.elementId).not.toBe(b!.elementId);
  });
  it('in space does so on each axis', () => {
    const [a, b] = cut({ type: 'distributed3d', data: { id: 1, elementId: 1, qYI: 3, qYJ: 3, qZI: -6, qZJ: 0, frame: 'global' } }, true);
    expect(a).toMatchObject({ qYI: 3, qYJ: 3, qZI: -6, frame: 'global' });
    expect(a!.qZJ).toBeCloseTo(-4, 9);
    expect(b!.qZI).toBeCloseTo(-4, 9);
    expect(b).toMatchObject({ qYI: 3, qYJ: 3, frame: 'global' });
  });
});

describe('a field a definition does not have is never dropped in silence', () => {
  const before = () => JSON.stringify(frame('3d'));

  it.each([
    ['a material added with its yield strength misspelled', { do: 'add', what: 'material', data: { name: 'Acero', e: 200000, fy_mpa: 355 } }, /a material has no fy_mpa; it takes grade, family, name, e, nu, rho, fy, fu, fc, alpha/],
    ['a material set with a density nobody reads', { do: 'set', what: 'material', where: { name: 'A36' }, data: { density: 7850 } }, /a material has no density/],
    ['a section added with its height misspelled', { do: 'add', what: 'section', data: { shape: 'rect', b: 0.3, heigth: 0.5 } }, /a section has no heigth; it takes name, rotation_deg, shape, b, h/],
    ['a section set with a profile and a made-up field', { do: 'set', what: 'section', where: { name: 'HEB 200' }, data: { profile: 'IPE 300', steel: 'S355' } }, /a section has no steel; it takes name, rotation_deg, profile/],
    ['section properties with an inertia nobody reads', { do: 'add', what: 'section', data: { name: 'Mine', properties: { a: 0.01, iz: 1e-4, ix: 1e-4 } } }, /section properties has no ix; it takes a, iy, iz, j/],
    ['two fields at once', { do: 'add', what: 'material', data: { grade: 'S275', yield: 275, modulus: 210000 } }, /a material has no yield, modulus/],
  ] as const)('%s is refused naming it, and nothing changes', (_what, edit, why) => {
    const model = frame('3d');
    expect(() => applyChanges(model, [edit], DEFAULT_GRADES)).toThrow(why);
    expect(JSON.stringify(model)).toBe(before());
  });

  it('the fields it does have are taken as written', () => {
    expect(last(change({ do: 'add', what: 'material', data: { name: 'Acero', e: 210000, nu: 0.3, rho: 78.5, fy: 355, fu: 510 } }).materials!)).toMatchObject({ name: 'Acero', e: 210000, fy: 355, fu: 510 });
    expect(addSection({ shape: 'rect', b: 0.3, h: 0.5, name: 'V 30x50' })).toMatchObject({ name: 'V 30x50', b: 0.3, h: 0.5 });
    expect(addSection({ name: 'Mine', properties: { a: 0.01, iy: 2e-4, iz: 1e-4, j: 5e-5 } })).toMatchObject({ name: 'Mine', a: 0.01, iz: 1e-4 });
  });

  it('a catalogue profile written with values half remembered is the catalogue profile', () => {
    const s = addSection({ profile: 'IPE 300', h: 0.3, b: 0.15, a: 0.005 });
    expect(s.name).toBe('IPE 300');
    expect(s.a as number).toBeCloseTo(0.00538, 5);
  });
});

describe('a name is found as the model was shown it', () => {
  it('a load case with brackets in its name is found by the name without them', () => {
    const model = frame('3d');
    model.loadCases[2]!.name = 'Wind [X+]';
    const s = applyChanges(model, [{ do: 'add', what: 'load', data: { type: 'nodal3d', node: 2, fx: 3, case: 'Wind X+' } }], DEFAULT_GRADES).snapshot as unknown as Snap;
    expect(s.loads.at(-1)!.data).toMatchObject({ nodeId: 2, fx: 3, caseId: 3 });
  });
});
