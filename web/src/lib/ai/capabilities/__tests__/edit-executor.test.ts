import { describe, expect, it } from 'vitest';
import type { BuildAction } from '../actions';
import { applyEdit } from '../edit-executor';
import { generateMultiStoryFrame, generateMultiStoryFrame3d, generatePortalFrame } from '../generators';
import { AiActionError } from '../limits';
import { floorLevels } from '../snapshot-json';

type Snap = Record<string, unknown>;
type Tuple = [number, Record<string, unknown>];
const arr = (snap: Snap, key: string): Tuple[] => snap[key] as Tuple[];
const loadsOf = (snap: Snap): Array<{ type: string; data: Record<string, unknown> }> => snap.loads as never;

const makeFrame = (): Snap => generatePortalFrame({ width: 6, height: 4, q_beam: -10 });
const makeMultiStory = (): Snap => generateMultiStoryFrame({ n_bays: 2, n_floors: 2, bay_width: 6, floor_height: 3, q_beam: -10 });
const makeMultiStory3d = (): Snap => generateMultiStoryFrame3d({ n_bays_x: 2, n_bays_z: 2, n_floors: 2, bay_width: 5, floor_height: 3 });
const frame = (threeD: boolean): Snap => threeD
  ? generateMultiStoryFrame3d({ n_bays_x: 1, n_bays_z: 1, n_floors: 1, bay_width: 5, floor_height: 3, q_beam: -10 })
  : makeFrame();

const loadsAdded = (action: BuildAction, threeD: boolean): number => (threeD && action.action === 'add_lateral_loads' ? 2 : 1);

function loadActions(snap: Snap): BuildAction[] {
  return [
    { action: 'add_nodal_load', params: { node_id: arr(snap, 'nodes')[0][0], fx: 1 } },
    { action: 'add_lateral_loads', params: { h: 1 } },
    { action: 'add_distributed_load', params: { element_id: arr(snap, 'elements')[0][0], q: -1 } },
  ];
}

describe('edit executor', () => {
  it('adds a bay to a portal frame', () => {
    const r = applyEdit({ action: 'add_bay', params: { width: 5 } }, makeFrame());
    expect(arr(r, 'nodes')).toHaveLength(6);
    expect(arr(r, 'elements')).toHaveLength(5);
    expect(arr(r, 'supports')).toHaveLength(3);
    expect(arr(r, 'nodes').slice(4).map((n) => [n[1].x, n[1].y])).toEqual([[11, 0], [11, 4]]);
    expect(arr(r, 'elements').slice(3).map((e) => [e[1].nodeI, e[1].nodeJ])).toEqual([[5, 6], [3, 6]]);
  });

  it('adds a story to a portal frame', () => {
    const r = applyEdit({ action: 'add_story', params: { height: 3.5 } }, makeFrame());
    expect(arr(r, 'nodes')).toHaveLength(6);
    expect(arr(r, 'elements')).toHaveLength(6);
    expect(arr(r, 'nodes').slice(4).map((n) => n[1].y)).toEqual([7.5, 7.5]);
  });

  it('adds a bay on the left', () => {
    const r = applyEdit({ action: 'add_bay', params: { width: 4, side: 'left' } }, makeFrame());
    expect(arr(r, 'nodes').map((n) => n[1].x)).toContain(-4);
  });

  it('changes every section', () => {
    const r = applyEdit({ action: 'change_section', params: { section: 'HEB 400' } }, makeFrame());
    const heb = arr(r, 'sections').find((s) => s[1].name === 'HEB 400')!;
    expect(heb[1]).toEqual({ id: 3, name: 'HEB 400', a: 198 * 1e-4, iy: 57680 * 1e-8, iz: 10820 * 1e-8, h: 400 * 1e-3, b: 300 * 1e-3, tw: 13.5 * 1e-3, tf: 24 * 1e-3, shape: 'H' });
    expect(arr(r, 'elements').every((e) => e[1].sectionId === 3)).toBe(true);
  });

  it('changes the section of frame elements only, never a truss member\'s', () => {
    const snap = makeMultiStory();
    const elems = arr(snap, 'elements');
    const tie = elems.find((e) => {
      const xy = (id: unknown) => arr(snap, 'nodes').find((n) => n[0] === id)![1] as { y: number };
      return Math.abs(xy(e[1].nodeI).y - xy(e[1].nodeJ).y) < 1e-9;
    })!;
    tie[1].type = 'truss';
    const before = tie[1].sectionId;
    const r = applyEdit({ action: 'change_section', params: { section: 'HEB 400', element_filter: 'beam' } }, snap);
    expect(arr(r, 'elements').find((e) => e[0] === tie[0])![1].sectionId).toBe(before);
    expect(() => applyEdit({ action: 'change_section', params: { section: 'HEB 400', element_filter: 'beam' } }, { ...snap, elements: [tie] }))
      .toThrow('No element matches the section change');
    expect(() => applyEdit({ action: 'change_section', params: { section: 'HEB 400', element_ids: [tie[0]] } }, snap))
      .toThrow(`Element ${tie[0]} is not a frame element; only frame elements take a section change`);
  });

  it('uses a section the user defined in the model, by its name', () => {
    const snap = makeFrame();
    arr(snap, 'sections').push([7, { id: 7, name: 'Mi viga 30x60', a: 0.18, iz: 0.0054, b: 0.3, h: 0.6, shape: 'rect' }]);
    const r = applyEdit({ action: 'change_section', params: { section: 'Mi viga 30x60', element_filter: 'beam' } }, snap);
    expect(arr(r, 'sections').filter((x) => x[1].name === 'Mi viga 30x60')).toHaveLength(1);
    const beams = arr(r, 'elements').filter((e) => e[1].sectionId === 7);
    expect(beams.length).toBeGreaterThan(0);
  });

  it('refuses an unknown section, filter or element instead of guessing', () => {
    const snap = makeFrame();
    expect(() => applyEdit({ action: 'change_section', params: { section: 'XQ 999' } }, snap)).toThrow('section "XQ 999" is not in the model or the catalogues');
    expect(() => applyEdit({ action: 'change_section', params: { section: 'HEB 400', element_filter: 'brace' } }, snap)).toThrow("Unknown element_filter 'brace'");
    expect(() => applyEdit({ action: 'change_section', params: { section: 'HEB 400', element_ids: [1, 42] } }, snap)).toThrow('Element 42 not found');
    expect(arr(snap, 'sections').map((x) => x[1].name)).toEqual(['IPE 300', 'HEB 300']);
  });

  it('gives new loads ids after the largest one in use when the counters are missing', () => {
    const snap = makeFrame();
    delete snap.nextId;
    const before = loadsOf(snap).map((l) => l.data.id as number);
    const r = applyEdit({ action: 'add_nodal_load', params: { node_id: 2, fx: 5 } }, snap);
    const ids = loadsOf(r).map((l) => l.data.id as number);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.at(-1)).toBe(Math.max(...before) + 1);
  });

  it('changes only columns with the column filter', () => {
    const r = applyEdit({ action: 'change_section', params: { section: 'HEB 400', element_filter: 'column' } }, makeFrame());
    expect(arr(r, 'elements').map((e) => e[1].sectionId)).toEqual([3, 1, 3]);
  });

  it('sets all supports to pinned', () => {
    const r = applyEdit({ action: 'set_all_supports', params: { support_type: 'pinned' } }, makeFrame());
    expect(arr(r, 'supports').every((s) => s[1].type === 'pinned')).toBe(true);
  });

  it('replaces the distributed loads of the beams only, keeping the loads on columns', () => {
    const snap = makeFrame();
    (snap.loads as unknown[]).push({ type: 'distributed', data: { id: 9, elementId: 1, qI: 3, qJ: 3 } });
    const r = applyEdit({ action: 'set_all_beam_loads', params: { q: -20 } }, snap);
    const dist = loadsOf(r).filter((l) => l.type === 'distributed').map((l) => [l.data.elementId, l.data.qI, l.data.qJ]);
    expect(dist).toEqual([[1, 3, 3], [2, -20, -20]]);
  });

  it('refuses beam loads on a model without beams', () => {
    const snap: Snap = { nodes: [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 0, y: 3 }]], elements: [[1, { id: 1, nodeI: 1, nodeJ: 2 }]], loads: [] };
    expect(() => applyEdit({ action: 'set_all_beam_loads', params: { q: -5 } }, snap)).toThrow('No beams in model');
  });

  it('a new 2D bay or story takes the section and material of the members next to it', () => {
    const sec = (r: Snap, id: number) => arr(r, 'sections').find((s) => s[0] === id)![1].name;
    const bay = applyEdit({ action: 'add_bay', params: { width: 5 } }, makeFrame());
    expect(arr(bay, 'elements').slice(3).map((e) => [sec(bay, e[1].sectionId as number), e[1].materialId])).toEqual([['HEB 300', 1], ['IPE 300', 1]]);
    const story = applyEdit({ action: 'add_story', params: { height: 3 } }, makeFrame());
    expect(arr(story, 'elements').slice(3).map((e) => sec(story, e[1].sectionId as number))).toEqual(['HEB 300', 'HEB 300', 'IPE 300']);
    const given = applyEdit({ action: 'add_bay', params: { width: 5, column_section: 'HEB 400' } }, makeFrame());
    expect(sec(given, arr(given, 'elements')[3][1].sectionId as number)).toBe('HEB 400');
  });

  it('new members copy the type, releases and orientation of the member they continue', () => {
    const snap = makeFrame();
    const col = arr(snap, 'elements')[0][1];
    Object.assign(col, { hingeStart: true, type: 'frame' });
    const beam = arr(snap, 'elements')[1][1];
    Object.assign(beam, { hingeEnd: true });
    const story = applyEdit({ action: 'add_story', params: { height: 3 } }, snap);
    const added = arr(story, 'elements').slice(3).map((e) => e[1]);
    const y = (id: unknown) => arr(story, 'nodes').find((n) => n[0] === id)![1].y as number;
    expect(added[0]).toMatchObject({ hingeStart: true, hingeEnd: false });
    expect(y(added[0].nodeI)).toBeLessThan(y(added[0].nodeJ));
    expect(added[2]).toMatchObject({ hingeEnd: true });
    const truss = makeFrame();
    for (const [, e] of arr(truss, 'elements')) e.type = 'truss';
    const bay = applyEdit({ action: 'add_bay', params: { width: 5 } }, truss);
    expect(arr(bay, 'elements').slice(3).map((e) => e[1].type)).toEqual(['truss', 'truss']);
  });

  it('a new 3D bay keeps the direction and releases of each member it repeats', () => {
    const snap = frame(true);
    const xyz = (r: Snap, id: unknown) => arr(r, 'nodes').find((n) => n[0] === id)![1] as { x: number; y: number; z: number };
    const beam = arr(snap, 'elements').find(([, e]) => xyz(snap, e.nodeI).z === 3 && xyz(snap, e.nodeJ).z === 3 && xyz(snap, e.nodeI).y === xyz(snap, e.nodeJ).y)![1];
    const [i, j] = [beam.nodeI, beam.nodeJ];
    if (xyz(snap, i).x < xyz(snap, j).x) Object.assign(beam, { nodeI: j, nodeJ: i });
    beam.hingeStart = true;
    const y = xyz(snap, beam.nodeI).y;
    const r = applyEdit({ action: 'add_bay', params: { width: 5 } }, snap);
    const copy = arr(r, 'elements').slice(arr(snap, 'elements').length).map((e) => e[1])
      .find((e) => xyz(r, e.nodeI).z === 3 && xyz(r, e.nodeJ).z === 3 && xyz(r, e.nodeI).y === y && xyz(r, e.nodeJ).y === y && e.hingeStart === true)!;
    expect(copy).toBeDefined();
    expect(xyz(r, copy.nodeI).x).toBeGreaterThan(xyz(r, copy.nodeJ).x);
  });

  it('a column section given for a new 3D bay goes to its columns, not to the braces it repeats', () => {
    const snap = frame(true);
    const xyz = (r: Snap, id: unknown) => arr(r, 'nodes').find((n) => n[0] === id)![1] as { x: number; y: number; z: number };
    const at = (x: number, y: number, z: number) => arr(snap, 'nodes').find(([, n]) => n.x === x && n.y === y && n.z === z)![0];
    arr(snap, 'sections').push([99, { id: 99, name: 'L 80x80x8', a: 12.3e-4, iz: 80e-8, iy: 80e-8, j: 2.6e-8 }]);
    const brace = { ...arr(snap, 'elements')[0][1], id: 999, nodeI: at(5, 0, 0), nodeJ: at(5, 5, 3), sectionId: 99, type: 'truss' };
    arr(snap, 'elements').push([999, brace]);
    const r = applyEdit({ action: 'add_bay', params: { width: 5, column_section: 'HEB 400' } }, snap);
    const sec = (id: unknown) => arr(r, 'sections').find((s) => s[0] === id)![1].name;
    const added = arr(r, 'elements').slice(arr(snap, 'elements').length).map((e) => e[1]);
    const kind = (e: Record<string, unknown>) => {
      const [a, b] = [xyz(r, e.nodeI), xyz(r, e.nodeJ)];
      return a.z === b.z ? 'beam' : a.x === b.x && a.y === b.y ? 'column' : 'brace';
    };
    expect(added.filter((e) => kind(e) === 'column').map((e) => sec(e.sectionId))).toEqual(['HEB 400', 'HEB 400']);
    const braces = added.filter((e) => kind(e) === 'brace').map((e) => sec(e.sectionId)).sort();
    expect(braces).toEqual(['IPE 300', 'IPE 300', 'IPE 300', 'IPE 300', 'IPE 300', 'IPE 300', 'L 80x80x8']);
  });

  it('NEGATIVE: truss members take no distributed load from an edit', () => {
    const snap = makeFrame();
    const beam = arr(snap, 'elements').find(([, e]) => e.nodeI !== undefined && (arr(snap, 'nodes').find((n) => n[0] === e.nodeI)![1].y === arr(snap, 'nodes').find((n) => n[0] === e.nodeJ)![1].y))!;
    beam[1].type = 'truss';
    expect(() => applyEdit({ action: 'set_all_beam_loads', params: { q: -8 } }, snap)).toThrow('No beams in model');
    expect(() => applyEdit({ action: 'add_distributed_load', params: { element_id: beam[0], q: -8 } }, snap)).toThrow(`Element ${beam[0]} is a truss member`);
    const multi = makeMultiStory();
    const [first] = arr(multi, 'elements').filter(([, e]) => arr(multi, 'nodes').find((n) => n[0] === e.nodeI)![1].y === arr(multi, 'nodes').find((n) => n[0] === e.nodeJ)![1].y);
    first[1].type = 'truss';
    const before = loadsOf(multi).filter((l) => l.data.elementId === first[0]);
    const r = applyEdit({ action: 'set_all_beam_loads', params: { q: -8 } }, multi);
    expect(loadsOf(r).filter((l) => l.data.elementId === first[0])).toEqual(before);
    expect(loadsOf(r).filter((l) => l.type === 'distributed').length).toBeGreaterThan(0);
  });

  it('NEGATIVE: a new bay beside an unsupported base node adds no support', () => {
    const snap = makeFrame();
    const right = Math.max(...arr(snap, 'nodes').map((n) => n[1].x as number));
    const base = arr(snap, 'nodes').find(([, n]) => n.x === right && n.y === 0)![0];
    snap.supports = arr(snap, 'supports').filter(([, sup]) => sup.nodeId !== base);
    const r = applyEdit({ action: 'add_bay', params: { width: 5 } }, snap);
    expect(arr(r, 'supports')).toEqual(arr(snap, 'supports'));
  });

  it('a support changed to another type keeps none of the old type\'s settings', () => {
    const snap = makeFrame();
    Object.assign(arr(snap, 'supports')[0][1], { type: 'spring', kx: 1000, ky: 2000, kz: 300, angle: 30 });
    const r = applyEdit({ action: 'set_all_supports', params: { support_type: 'pinned' } }, snap);
    expect(arr(r, 'supports').map(([, sup]) => Object.keys(sup).sort())).toEqual(arr(r, 'supports').map(() => ['id', 'nodeId', 'type']));
    expect(arr(r, 'supports')[0][1]).toEqual({ id: arr(snap, 'supports')[0][1].id, nodeId: arr(snap, 'supports')[0][1].nodeId, type: 'pinned' });
  });

  it('a new bay keeps the base support of the frame it extends', () => {
    const r = applyEdit({ action: 'add_bay', params: { width: 5 } }, generatePortalFrame({ width: 6, height: 4, base_support: 'pinned' }));
    expect(arr(r, 'supports').map((s) => s[1].type)).toEqual(['pinned', 'pinned', 'pinned']);
    const r3 = applyEdit({ action: 'add_bay', params: { width: 5 } }, generateMultiStoryFrame3d({ n_bays_x: 1, n_bays_z: 1, n_floors: 1, bay_width: 5, floor_height: 3, base_support: 'pinned3d' }));
    expect(new Set(arr(r3, 'supports').map((s) => s[1].type))).toEqual(new Set(['pinned3d']));
  });

  it('a new bay copies a spring base with its stiffness', () => {
    const snap = makeFrame();
    for (const sup of arr(snap, 'supports')) Object.assign(sup[1], { type: 'spring', kx: 1000, ky: 2000, kz: 30 });
    const r = applyEdit({ action: 'add_bay', params: { width: 5 } }, snap);
    const added = arr(r, 'supports').at(-1)![1];
    expect(added).toMatchObject({ type: 'spring', kx: 1000, ky: 2000, kz: 30, nodeId: arr(r, 'nodes').at(-2)![0] });
    expect(added.id).toBe(3);
  });

  it('a new 3D story repeats the bracing of the story below', () => {
    const r = applyEdit({ action: 'add_story', params: { height: 3 } }, makeMultiStory3d());
    const z = (id: unknown) => arr(r, 'nodes').find((n) => n[0] === id)![1] as { x: number; y: number; z: number };
    const bracesBetween = (lo: number, hi: number) => arr(r, 'elements').filter(([, e]) => {
      const [a, b] = [z(e.nodeI), z(e.nodeJ)];
      return Math.min(a.z, b.z) === lo && Math.max(a.z, b.z) === hi && !(a.x === b.x && a.y === b.y);
    }).length;
    expect(bracesBetween(3, 6)).toBeGreaterThan(0);
    expect(bracesBetween(6, 9)).toBe(bracesBetween(3, 6));
  });

  it('refuses a support type that does not exist in the model dimension', () => {
    expect(() => applyEdit({ action: 'set_all_supports', params: { support_type: 'pinned3d' } }, makeFrame())).toThrow("Unknown 2D support type 'pinned3d'");
    expect(() => applyEdit({ action: 'set_all_supports', params: { support_type: 'pinned' } }, makeMultiStory3d())).toThrow("Unknown 3D support type 'pinned'");
  });

  it('the column filter changes vertical members only, not braces', () => {
    const snap = makeMultiStory3d();
    const r = applyEdit({ action: 'change_section', params: { section: 'HEB 400', element_filter: 'column' } }, snap);
    const heb = arr(r, 'sections').find((s) => s[1].name === 'HEB 400')![0];
    const xyz = (id: unknown) => arr(r, 'nodes').find((n) => n[0] === id)![1] as { x: number; y: number };
    for (const [, e] of arr(r, 'elements')) {
      const [a, b] = [xyz(e.nodeI), xyz(e.nodeJ)];
      expect(e.sectionId === heb, `element ${e.id}`).toBe(a.x === b.x && a.y === b.y);
    }
  });

  it('a nodal load keeps the plan-depth force in 3D and reads fy as fz in 2D', () => {
    const r3 = applyEdit({ action: 'add_nodal_load', params: { node_id: 1, fy: 4, mz: 2 } }, makeMultiStory3d());
    expect(loadsOf(r3).at(-1)!.data).toMatchObject({ fx: 0, fy: 4, fz: 0, mx: 0, my: 0, mz: 2 });
    const r2 = applyEdit({ action: 'add_nodal_load', params: { node_id: 1, fy: -5, mz: 2 } }, makeFrame());
    expect(loadsOf(r2).at(-1)!.data).toMatchObject({ fx: 0, fz: -5, my: 2 });
    expect(() => applyEdit({ action: 'add_nodal_load', params: { node_id: 1, fz: -5, fy: -5 } }, makeFrame())).toThrow('give fz or fy, not both');
    expect(() => applyEdit({ action: 'add_nodal_load', params: { node_id: 1, mx: 1 } }, makeFrame())).toThrow('mx does not exist in a 2D model');
  });

  it('asks for a section when a new 2D member has no neighbour to take it from', () => {
    const beam: Snap = {
      nodes: [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 6, y: 0 }]],
      elements: [[1, { id: 1, nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
      sections: [[1, { id: 1, name: 'IPE 300', a: 53.8e-4, iy: 8356e-8, iz: 604e-8 }]], materials: [[1, { id: 1, e: 200000 }]], loads: [],
    };
    expect(() => applyEdit({ action: 'add_story', params: { height: 3 } }, beam)).toThrow('give column_section');
    const r = applyEdit({ action: 'add_story', params: { height: 3, column_section: 'HEB 300' } }, beam);
    expect(arr(r, 'elements')).toHaveLength(4);
  });

  it('adds lateral loads per floor above base', () => {
    const snap = makeMultiStory();
    const floors = floorLevels(snap);
    const r = applyEdit({ action: 'add_lateral_loads', params: { h: 15 } }, snap);
    expect(loadsOf(r).filter((l) => l.type === 'nodal')).toHaveLength(floors.length - 1);
  });

  it('puts the lateral load at the floors only, not at nodes that split a column', () => {
    const portal = (beams: Array<[number, number]>) => ({
      analysisMode: '2d',
      nodes: [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 0, y: 2.5 }], [3, { id: 3, x: 0, y: 5 }], [4, { id: 4, x: 8, y: 0 }], [5, { id: 5, x: 8, y: 2.5 }], [6, { id: 6, x: 8, y: 5 }]],
      elements: [[1, 2], [2, 3], [4, 5], [5, 6], ...beams].map(([i, j], k) => [k + 1, { id: k + 1, type: 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId: 1 }]),
      supports: [[1, { id: 1, nodeId: 1, type: 'fixed' }], [2, { id: 2, nodeId: 4, type: 'fixed' }]],
      sections: [[1, { id: 1, name: 'HEB 300', a: 149e-4, iy: 25170e-8, iz: 8563e-8 }]], materials: [[1, { id: 1, e: 200000 }]], loads: [],
    });
    const added = loadsOf(applyEdit({ action: 'add_lateral_loads', params: { h: 10 } }, portal([[3, 6]]))).filter((l) => l.type === 'nodal');
    expect(added.map((l) => [l.data.nodeId, l.data.fx])).toEqual([[3, 10]]);
    const twoFloors = loadsOf(applyEdit({ action: 'add_lateral_loads', params: { h: 10 } }, portal([[2, 5], [3, 6]]))).filter((l) => l.type === 'nodal');
    expect(twoFloors.map((l) => [l.data.nodeId, l.data.fx])).toEqual([[2, 10], [3, 10]]);
    expect(() => applyEdit({ action: 'add_lateral_loads', params: { h: 10 } }, portal([])))
      .toThrow('Cannot add lateral loads: no horizontal member above the base marks a floor');
  });

  it('shares a 3D floor lateral load across the x=0 face, like the generator', () => {
    const r = applyEdit({ action: 'add_lateral_loads', params: { h: 12 } }, makeMultiStory3d());
    const added = loadsOf(r).filter((l) => l.type === 'nodal3d');
    const xyz = (id: unknown) => arr(r, 'nodes').find((n) => n[0] === id)![1] as { x: number; z: number };
    expect(added).toHaveLength(2 * 3);
    for (const z of [3, 6]) {
      const floor = added.filter((l) => xyz(l.data.nodeId).z === z);
      expect(floor.map((l) => xyz(l.data.nodeId).x)).toEqual([0, 0, 0]);
      expect(floor.reduce((sum, l) => sum + (l.data.fx as number), 0)).toBeCloseTo(12, 12);
    }
  });

  it('refuses lateral loads on a floor with no node on the loaded side, rather than skipping it', () => {
    const snap = makeMultiStory();
    const top = Math.max(...arr(snap, 'nodes').map((n) => n[1].y as number));
    const corner = arr(snap, 'nodes').find((n) => n[1].x === 0 && n[1].y === top)![0];
    snap.nodes = arr(snap, 'nodes').filter((n) => n[0] !== corner);
    snap.elements = arr(snap, 'elements').filter((e) => e[1].nodeI !== corner && e[1].nodeJ !== corner);
    expect(() => applyEdit({ action: 'add_lateral_loads', params: { h: 5 } }, snap)).toThrow(AiActionError);
  });

  it('a new 2D story repeats the bracing of the story below it', () => {
    const snap = makeMultiStory();
    const xy = (r: Snap, id: unknown) => arr(r, 'nodes').find((n) => n[0] === id)![1] as { x: number; y: number };
    const at = (x: number, y: number) => arr(snap, 'nodes').find((n) => n[1].x === x && n[1].y === y)![0];
    const lastId = Math.max(...arr(snap, 'elements').map((e) => e[0]));
    arr(snap, 'elements').push([lastId + 1, { id: lastId + 1, type: 'truss', nodeI: at(0, 3), nodeJ: at(6, 6), materialId: 1, sectionId: 1, hingeStart: true, hingeEnd: true }]);
    const r = applyEdit({ action: 'add_story', params: { height: 3 } }, snap);
    const diagonals = arr(r, 'elements').filter(([, e]) => xy(r, e.nodeI).x !== xy(r, e.nodeJ).x && xy(r, e.nodeI).y !== xy(r, e.nodeJ).y);
    expect(diagonals.map(([, e]) => [xy(r, e.nodeI), xy(r, e.nodeJ)])).toEqual([
      [{ x: 0, y: 3 }, { x: 6, y: 6 }].map((c) => expect.objectContaining(c)),
      [{ x: 0, y: 6 }, { x: 6, y: 9 }].map((c) => expect.objectContaining(c)),
    ]);
    expect(diagonals[1][1]).toMatchObject({ type: 'truss', hingeStart: true, hingeEnd: true, sectionId: 1, materialId: 1 });
  });

  it('a 3D distributed load is along global Z on any member, a column included', () => {
    const snap = makeMultiStory3d();
    const z = (id: unknown) => (arr(snap, 'nodes').find((n) => n[0] === id)![1] as { z: number }).z;
    const column = arr(snap, 'elements').find(([, e]) => z(e.nodeI) !== z(e.nodeJ))![0];
    const r = applyEdit({ action: 'add_distributed_load', params: { element_id: column, q: -4 } }, snap);
    expect(loadsOf(r).at(-1)).toMatchObject({ type: 'distributed3d', data: { elementId: column, qYI: 0, qYJ: 0, qZI: -4, qZJ: -4, frame: 'global' } });
  });

  it('a 2D load is stored as asked whichever way the beam was drawn: the engine reads it in the drawn axes', () => {
    const snap = makeFrame();
    const xOf = (id: unknown) => (arr(snap, 'nodes').find((n) => n[0] === id)![1] as { x: number }).x;
    const beam = arr(snap, 'elements').find(([, e]) => xOf(e.nodeI) !== xOf(e.nodeJ))!;
    if (xOf(beam[1].nodeI) < xOf(beam[1].nodeJ)) [beam[1].nodeI, beam[1].nodeJ] = [beam[1].nodeJ, beam[1].nodeI];
    const all = applyEdit({ action: 'set_all_beam_loads', params: { q: -8 } }, snap);
    expect(loadsOf(all).filter((l) => l.data.elementId === beam[0]).map((l) => [l.data.qI, l.data.qJ])).toEqual([[-8, -8]]);
    const one = applyEdit({ action: 'add_distributed_load', params: { element_id: beam[0], q: -8 } }, snap);
    expect(loadsOf(one).at(-1)!.data).toMatchObject({ qI: -8, qJ: -8 });
    const forward = applyEdit({ action: 'add_distributed_load', params: { element_id: beam[0], q: -8 } }, makeFrame());
    expect(loadsOf(forward).at(-1)!.data).toMatchObject({ qI: -8, qJ: -8 });
  });

  it.each([false, true])('a section change by ids changes those members and leaves every other one as it was (3D: %s)', (threeD) => {
    const snap = threeD ? makeMultiStory3d() : makeMultiStory();
    const ids = arr(snap, 'elements').filter(([, e]) => e.type !== 'truss').map(([id]) => id);
    const picked = [ids[1]!, ids[ids.length - 2]!];
    const r = applyEdit({ action: 'change_section', params: { section: 'HEB 400', element_ids: picked } }, snap);
    const sectionOf = (s: Snap, id: number) => { const e = arr(s, 'elements').find((x) => x[0] === id)![1]; return JSON.stringify(arr(s, 'sections').find((x) => x[0] === e.sectionId)![1]); };
    for (const id of picked) expect(JSON.parse(sectionOf(r, id)).name).toBe('HEB 400');
    for (const [id, e] of arr(snap, 'elements')) {
      if (picked.includes(id)) continue;
      expect(arr(r, 'elements').find((x) => x[0] === id)![1], `member ${id}`).toEqual(e);
      expect(sectionOf(r, id), `section of member ${id}`).toBe(sectionOf(snap, id));
    }
    for (const key of ['nodes', 'supports', 'materials'] as const) expect(r[key]).toEqual(snap[key]);
    expect(r.loads).toEqual(snap.loads);
  });

  it('a 2D load on a member whose end has no coordinates is refused', () => {
    const snap = makeFrame();
    const beam = arr(snap, 'elements')[0]!;
    snap.nodes = arr(snap, 'nodes').filter((n) => n[0] !== beam[1].nodeJ);
    expect(() => applyEdit({ action: 'add_distributed_load', params: { element_id: beam[0], q: -8 } }, snap)).toThrow(`element ${beam[0]} has no end coordinates`);
  });

  it('a catalog profile change never reuses a same-named section whose properties were edited', () => {
    const snap = makeFrame();
    const sid = arr(snap, 'sections').length + 1;
    arr(snap, 'sections').push([sid, { id: sid, name: 'HEB 400', a: 0.01, iz: 0.0001 }]);
    const r = applyEdit({ action: 'change_section', params: { section: 'HEB 400' } }, snap);
    const used = new Set(arr(r, 'elements').map(([, e]) => e.sectionId));
    expect(used.size).toBe(1);
    const section = arr(r, 'sections').find(([id]) => used.has(id))![1];
    expect(section).toMatchObject({ name: 'HEB 400', a: 198e-4, iy: 57680e-8, iz: 10820e-8 });
    expect([...used][0]).not.toBe(sid);
    const again = applyEdit({ action: 'change_section', params: { section: 'HEB 400' } }, r);
    expect(arr(again, 'sections')).toHaveLength(arr(r, 'sections').length);
  });

  it('NEGATIVE: a same-named section half a percent off the catalog is not reused', () => {
    const snap = makeFrame();
    const sid = arr(snap, 'sections').length + 1;
    arr(snap, 'sections').push([sid, { id: sid, name: 'HEB 400', a: 198e-4 * 1.005, iy: 57680e-8 }]);
    const r = applyEdit({ action: 'change_section', params: { section: 'HEB 400' } }, snap);
    const used = [...new Set(arr(r, 'elements').map(([, e]) => e.sectionId))];
    expect(used).not.toContain(sid);
    expect(arr(r, 'sections').find(([id]) => id === used[0])![1]).toMatchObject({ name: 'HEB 400', a: 198e-4, iy: 57680e-8, iz: 10820e-8 });
  });

  it('a new 2D bay repeats the bracing of the bay beside it', () => {
    const snap = makeMultiStory();
    const xy = (r: Snap, id: unknown) => arr(r, 'nodes').find((n) => n[0] === id)![1] as { x: number; y: number };
    const at = (x: number, y: number) => arr(snap, 'nodes').find((n) => n[1].x === x && n[1].y === y)![0];
    const lastId = Math.max(...arr(snap, 'elements').map((e) => e[0]));
    arr(snap, 'elements').push([lastId + 1, { id: lastId + 1, type: 'truss', nodeI: at(6, 0), nodeJ: at(12, 3), materialId: 1, sectionId: 1, hingeStart: true, hingeEnd: true }]);
    const r = applyEdit({ action: 'add_bay', params: { width: 6 } }, snap);
    const diagonals = arr(r, 'elements').filter(([, e]) => xy(r, e.nodeI).x !== xy(r, e.nodeJ).x && xy(r, e.nodeI).y !== xy(r, e.nodeJ).y);
    expect(diagonals.map(([, e]) => [xy(r, e.nodeI), xy(r, e.nodeJ)].map(({ x, y }) => [x, y]))).toEqual([
      [[6, 0], [12, 3]],
      [[12, 0], [18, 3]],
    ]);
    expect(diagonals[1][1]).toMatchObject({ type: 'truss', hingeStart: true, hingeEnd: true });
  });

  it('a 3D profile change does not reuse a same-named section missing iy, and leaves j to the catalogue', () => {
    const snap = makeMultiStory3d();
    const sid = Math.max(...arr(snap, 'sections').map((x) => x[0])) + 1;
    arr(snap, 'sections').push([sid, { id: sid, name: 'HEB 400', a: 198e-4, iz: 10820e-8 }]);
    const r = applyEdit({ action: 'change_section', params: { section: 'HEB 400' } }, snap);
    const used = new Set(arr(r, 'elements').filter(([, e]) => e.type === 'frame').map(([, e]) => e.sectionId));
    expect(used.has(sid)).toBe(false);
    const made = arr(r, 'sections').find(([id]) => used.has(id))![1];
    expect(made).toMatchObject({ name: 'HEB 400', iy: 57680 * 1e-8 });
    expect(made).not.toHaveProperty('j');
  });

  it('refuses a 3D story when no column reaches the top floor, rather than adding a loose roof', () => {
    const slab: Snap = {
      analysisMode: '3d',
      nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 6, y: 0, z: 0 }]],
      elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
      sections: [[1, { id: 1, name: 'IPE 300', a: 53.8e-4, iy: 8356e-8, iz: 604e-8, j: 2.0e-7 }]], materials: [[1, { id: 1, e: 200000 }]],
      supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
    };
    expect(() => applyEdit({ action: 'add_story', params: { height: 3, column_section: 'HEB 300' } }, slab)).toThrow('no column reaches the top floor');
  });

  it('takes side as left or right only, in any case', () => {
    const r = applyEdit({ action: 'add_bay', params: { width: 4, side: ' Left ' } }, makeFrame());
    expect(Math.min(...arr(r, 'nodes').map((n) => n[1].x as number))).toBe(-4);
    expect(() => applyEdit({ action: 'add_bay', params: { width: 4, side: 'west' } }, makeFrame())).toThrow('side must be one of left, right');
    expect(() => applyEdit({ action: 'add_bay', params: { width: 4, side: 'up' } }, makeMultiStory3d())).toThrow('side must be one of left, right');
  });

  it('refuses spring supports, which would carry no stiffness', () => {
    expect(() => applyEdit({ action: 'set_all_supports', params: { support_type: 'spring' } }, makeFrame())).toThrow("Unknown 2D support type 'spring'");
    expect(() => applyEdit({ action: 'set_all_supports', params: { support_type: 'spring3d' } }, makeMultiStory3d())).toThrow("Unknown 3D support type 'spring3d'");
  });

  it('refuses malformed snapshots with AiActionError, never a TypeError', () => {
    const oneElement: Snap = {
      nodes: [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 5, y: 0 }]],
      elements: [[1, { id: 1, nodeI: 1, nodeJ: 2 }]],
    };
    const cases: Array<[BuildAction, Snap]> = [
      [{ action: 'add_distributed_load', params: { element_id: 1, q: -10 } }, { ...oneElement, loads: 5 }],
      [{ action: 'delete_load', params: { load_id: 1 } }, { ...oneElement, loads: {} }],
      [{ action: 'add_story', params: { height: 3 } }, { nodes: [[1, { id: 1, x: 0, y: 0 }]], elements: [[1, { id: 1, nodeI: 1, nodeJ: 99 }]], loads: [] }],
      [{ action: 'add_story', params: { height: 3 } }, { nodes: [[1, { id: 1, x: 0, y: 0 }]], elements: [[1, { id: 1, nodeI: 'one', nodeJ: 1 }]], loads: [] }],
      [{ action: 'add_story', params: { height: 3 } }, { analysisMode: '3d', nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 3 }]], elements: [[1, { id: 1, nodeI: 1, nodeJ: 'x' }], 7], loads: [] }],
      [{ action: 'add_bay', params: { width: 3 } }, { analysisMode: '3d', nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 5, y: 0, z: 0 }]], elements: [[1, { id: 1, nodeI: 1, nodeJ: 42 }]] }],
      [{ action: 'set_all_supports', params: { support_type: 'pinned' } }, { supports: [[1]] }],
    ];
    for (const [action, snap] of cases) {
      expect(() => applyEdit(action, snap), `${action.action}`).toThrow(AiActionError);
    }
  });

  it('deletes an element and its loads', () => {
    const snap = makeFrame();
    const r = applyEdit({ action: 'delete_element', params: { element_id: 2 } }, snap);
    expect(arr(r, 'elements')).toHaveLength(2);
    expect(r.loads).toEqual([]);
  });

  it('adds a story to a multi-story frame', () => {
    const snap = makeMultiStory();
    const r = applyEdit({ action: 'add_story', params: { height: 3 } }, snap);
    expect(arr(r, 'nodes')).toHaveLength(arr(snap, 'nodes').length + 3);
    expect(arr(r, 'elements')).toHaveLength(arr(snap, 'elements').length + 5);
  });

  it('adds a story to a 3D multi-story frame', () => {
    const snap = makeMultiStory3d();
    const r = applyEdit({ action: 'add_story', params: { height: 3 } }, snap);
    expect(arr(r, 'nodes')).toHaveLength(arr(snap, 'nodes').length + 9);
    expect(arr(r, 'nodes').some((n) => Math.abs((n[1].z as number) - 9) < 1e-6)).toBe(true);
    expect(arr(r, 'elements').length).toBe(arr(snap, 'elements').length + 9 + 12 + 16);
  });

  it('adds a bay to a 3D multi-story frame', () => {
    const snap = makeMultiStory3d();
    const r = applyEdit({ action: 'add_bay', params: { width: 5 } }, snap);
    expect(arr(r, 'nodes')).toHaveLength(arr(snap, 'nodes').length + 9);
    expect(arr(r, 'nodes').some((n) => Math.abs((n[1].x as number) - 15) < 1e-6)).toBe(true);
    expect(arr(r, 'supports')).toHaveLength(arr(snap, 'supports').length + 3);
  });

  it('uses 3D payloads for beam loads on a 3D model', () => {
    const r = applyEdit({ action: 'set_all_beam_loads', params: { q: -12 } }, makeMultiStory3d());
    expect(loadsOf(r).every((l) => l.type === 'distributed3d')).toBe(true);
  });

  it('does not mutate its input', () => {
    const snap = makeFrame();
    const before = JSON.stringify(snap);
    applyEdit({ action: 'add_bay', params: { width: 5 } }, snap);
    expect(JSON.stringify(snap)).toBe(before);
  });
});

describe('edit snapshot lists', () => {
  it('load additions create missing lists in both dimensions', () => {
    for (const threeD of [false, true]) {
      const snapshot = frame(threeD);
      delete snapshot.loads;
      for (const action of loadActions(snapshot)) {
        const result = applyEdit(action, snapshot);
        const loads = loadsOf(result);
        expect(loads).toHaveLength(loadsAdded(action, threeD));
        const expected = action.action === 'add_distributed_load'
          ? (threeD ? 'distributed3d' : 'distributed')
          : (threeD ? 'nodal3d' : 'nodal');
        expect(loads[0].type).toBe(expected);
        for (const key of ['nodes', 'elements', 'supports', 'materials', 'sections']) expect(result[key]).toEqual(snapshot[key]);
        expect(snapshot.loads).toBeUndefined();
      }
    }
  });

  it('load additions preserve existing loads in both dimensions', () => {
    for (const threeD of [false, true]) {
      const snapshot = frame(threeD);
      const original = loadsOf(snapshot);
      expect(original.length).toBeGreaterThan(0);
      for (const action of loadActions(snapshot)) {
        const loads = loadsOf(applyEdit(action, snapshot));
        expect(loads).toHaveLength(original.length + loadsAdded(action, threeD));
        expect(loads.slice(0, original.length)).toEqual(original);
        const newId = loads[loads.length - 1].data.id;
        expect(original.every((l) => l.data.id !== newId)).toBe(true);
      }
    }
  });

  it('malformed lists are refused without discarding data', () => {
    for (const key of ['nodes', 'elements', 'supports', 'sections', 'materials', 'loads']) {
      for (const invalid of [null, 5, 'list', false, { existing: [1, 2] }]) {
        const snapshot = frame(false);
        const action = loadActions(snapshot)[2];
        snapshot[key] = invalid;
        const original = JSON.stringify(snapshot);
        expect(() => applyEdit(action, snapshot)).toThrow(new RegExp(key));
        expect(JSON.stringify(snapshot)).toBe(original);
      }
    }
  });

  it('changing one section rejects a malformed section collection', () => {
    const snapshot = frame(false);
    snapshot.sections = Object.fromEntries(arr(snapshot, 'sections').map((s) => [String(s[0]), s[1]]));
    const action: BuildAction = { action: 'change_section', params: { section: 'IPE 300', element_ids: [arr(snapshot, 'elements')[0][0]] } };
    expect(() => applyEdit(action, snapshot)).toThrow(/sections/);
  });

  it('deleting from a missing load list is refused', () => {
    const snapshot = frame(false);
    delete snapshot.loads;
    expect(() => applyEdit({ action: 'delete_load', params: { load_id: 1 } }, snapshot)).toThrow(AiActionError);
  });

  it('non-object snapshots are refused', () => {
    for (const snapshot of [null, 5, 'snapshot', false, []]) {
      expect(() => applyEdit({ action: 'set_all_beam_loads', params: { q: -1 } }, snapshot)).toThrow(AiActionError);
    }
  });
});
