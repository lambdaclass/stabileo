import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parsePlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import { preparePlatesForAnalysis } from '../../../store/physical-plates';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import { physicalGroups } from '../../../store/physical';
import * as wasmSolver from '../../../engine/wasm-solver';
import { patchGroupData } from '../declare';
import { balanceRibWeights } from '../slab-rib-weight';
import { RIB_GROUP_KIND } from '../slab-ribs';
import { compositeConcrete, deckOf } from '../slab-catalogue';
import { DEFAULT_RIBS, precastModel, seatSlabSystem } from '../slab-systems';
import { copyTransformed } from '../../edit/transformed-copy';
import { translation } from '../../edit/affine';
import { copyToLevels } from '../copy-levels';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

interface Panel { x: number; y: number; type?: string; thickness?: number; direction?: number; outline?: Array<[number, number]> }

function draft({ x, y, type, thickness, direction, outline }: Panel): void {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  const corners: Array<[number, number]> = [[0, 0], [x, 0], [x, y], [0, y]];
  draftBuilding(parsePlanBuildingSpec({
    levels: [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }, { name: 'L2', elevation: 6 }],
    columns: corners.map((at) => ({ at, b: 0.3, h: 0.3, from: 'F', to: 'L1' })),
    beams: corners.map((a, i) => ({ level: 'L1', from: a, to: corners[(i + 1) % 4]!, b: 0.2, h: 0.5 })),
    slabs: type ? [{ level: 'L1', ...(outline ? { outline } : { at: [x / 2, y / 2] }), thickness, type, ...(direction !== undefined ? { direction } : {}) }] : [],
  } as never));
}

function analysed() {
  preparePlatesForAnalysis();
  syncDefinedLoadsForAnalysis();
  const res = modelStore.solve3D(true, false, true);
  if (!res || typeof res === 'string') throw new Error(String(res));
  return res;
}

/** What the columns bring down under self weight, kN. */
const solved = (): number => analysed().reactions.reduce((t, r) => t + r.fz, 0);

/** How far the floor sags between two sides, mm. */
function sag(from: number, to: number, z = 3): number {
  return -1000 * Math.min(...analysed().displacements.filter((d) => {
    const n = modelStore.nodes.get(d.nodeId)!;
    return n.x > from + 0.01 && n.x < to - 0.01 && Math.abs(n.z! - z) < 0.01;
  }).map((d) => d.uz));
}

/** The slab alone, kN/m²: the panel solved with it and without it. */
function weighs(p: Panel, area = p.x * p.y): number {
  draft({ x: p.x, y: p.y });
  const frame = solved();
  draft(p);
  return (solved() - frame) / area;
}

/** The panel's far side moved, as by hand. */
function resize(from: number, to: number): void {
  const edge = [...modelStore.nodes.values()].filter((n) => Math.abs(n.y - from) < 1e-6);
  modelStore.batch(() => { for (const n of edge) modelStore.updateNode(n.id, n.x, to, n.z); });
}

const slab = () => physicalGroups().find((g) => g.physical.kind === 'slab')!;
type Made = { precast?: { loadId?: number }; ribs?: { loadId?: number }; dropLoads?: number[]; ribBalance?: { q: number } };
const made = () => slab().data as Made;
const ribsOf = (id: number) => [...modelStore.elements.values()].filter((e) => e.slabRib === id).length;
const loadOf = (id: number) => (modelStore.model.groups.get(id)!.data as { q: number }).q;

const PLANK_20 = 2.8, PLANK_30 = 3.8, JOIST_30 = 25 * (0.05 + (0.12 * 0.25) / 0.6);
const SIZES = [[6, 4], [6, 4.8], [6, 5], [6, 5.5], [8, 8], [12, 10]] as const;

describe('a floor of planks or joists weighs what its sheet says, whatever fits in the panel', () => {
  it.each(SIZES)('on a %s × %s m panel', (x, y) => {
    expect(weighs({ x, y, type: 'hollowCore', thickness: 0.2 })).toBeCloseTo(PLANK_20, 3);
    expect(weighs({ x, y, type: 'hollowCore', thickness: 0.3 })).toBeCloseTo(PLANK_30, 3);
    expect(weighs({ x, y, type: 'joist', thickness: 0.3 })).toBeCloseTo(JOIST_30, 3);
  });

  it('running the other way, and with an outline that is not a rectangle', () => {
    expect(weighs({ x: 6, y: 4, type: 'hollowCore', thickness: 0.2, direction: 90 })).toBeCloseTo(PLANK_20, 3);
    const outline: Array<[number, number]> = [[0, 0], [6, 0], [6, 5], [3, 5], [3, 2.5], [0, 2.5]];
    expect(weighs({ x: 6, y: 5, type: 'hollowCore', thickness: 0.2, outline }, 6 * 5 - 3 * 2.5)).toBeCloseTo(PLANK_20, 3);
  });

  it('a composite deck too, with its sheet', () => {
    const deck = deckOf(undefined), sheet = compositeConcrete(deck, 0.13).area * 25 + deck.sheetWeight;
    for (const [x, y] of [[6, 4], [6, 5.5]] as const) {
      draft({ x, y });
      const frame = solved();
      draft({ x, y, type: 'hollowCore', thickness: 0.13 });
      patchGroupData(slab().id, { typology: 'composite' });
      seatSlabSystem(slab().id, 'composite', DEFAULT_RIBS, 0);
      expect((solved() - frame) / (x * y)).toBeCloseTo(sheet, 3);
      const d = made() as { precast?: { depth: number } };
      expect(Math.abs(made().ribBalance!.q - precastModel('composite', d.precast!, 25).extraWeight) / sheet).toBeLessThan(0.03);
    }
  });

  it('a waffle too, within 1 %: its solid heads over the columns are as large as the mesh makes them', () => {
    const rib = 25 * (0.05 + 2 * ((0.12 * 0.25) / 0.6) - (0.12 * 0.12 * 0.25) / 0.36);
    for (const [x, y] of [[6, 4], [6, 5], [8, 8]] as const) expect(Math.abs(weighs({ x, y, type: 'waffle', thickness: 0.3 }) / ((8 * rib + 25 * 0.3) / 9) - 1)).toBeLessThan(0.01);
  });
});

describe('the load that makes up the weight', () => {
  it('is settled once: solving again, or opening the project and solving, leaves it as it is', () => {
    draft({ x: 6, y: 4, type: 'hollowCore', thickness: 0.2 });
    const first = solved(), q = loadOf(made().precast!.loadId!);
    expect(balanceRibWeights()).toBe(0);
    expect(solved()).toBeCloseTo(first, 6);
    modelStore.restore(structuredClone(modelStore.snapshot()));
    expect(solved()).toBeCloseTo(first, 6);
    expect(loadOf(made().precast!.loadId!)).toBe(q);
  });

  it('is put right in a project saved with its planks placed and the load as it was', () => {
    draft({ x: 6, y: 4, type: 'hollowCore', thickness: 0.2 });
    const seated = loadOf(made().precast!.loadId!), right = solved(), { precast } = made();
    patchGroupData(precast!.loadId!, { q: seated });
    patchGroupData(slab().id, { ribBalance: undefined });
    expect([...modelStore.model.groups.values()].some((g) => g.kind === RIB_GROUP_KIND)).toBe(true);
    expect(solved()).toBeCloseTo(right, 6);
  });

  it('keeps the value the engineer gives it afterwards, and stays out if it is removed', () => {
    draft({ x: 6, y: 4, type: 'hollowCore', thickness: 0.2 });
    solved();
    const id = made().precast!.loadId!;
    patchGroupData(id, { q: -1 });
    solved();
    expect(loadOf(id)).toBe(-1);
    modelStore.removeGroup(id);
    solved();
    expect(modelStore.model.groups.has(made().precast!.loadId!)).toBe(false);
  });

  it('follows a slab whose size changes after it was solved', () => {
    draft({ x: 6, y: 5, type: 'hollowCore', thickness: 0.2 });
    solved();
    const before = made().ribBalance!.q, edge = [...modelStore.nodes.values()].filter((n) => Math.abs(n.y - 5) < 1e-6);
    modelStore.batch(() => { for (const n of edge) modelStore.updateNode(n.id, n.x, 4.8, n.z); });
    const grown = solved(), after = made().ribBalance!;
    expect(after.q).not.toBeCloseTo(before, 3);
    draft({ x: 6, y: 4.8 });
    expect((grown - solved()) / (6 * 4.8)).toBeCloseTo(PLANK_20, 2);
  });

  it('keeps the value the engineer gives it on a panel that needed no correction, when the panel changes later', () => {
    draft({ x: 6, y: 4.8, type: 'hollowCore', thickness: 0.2 });
    solved();
    const id = made().precast!.loadId!;
    patchGroupData(id, { q: -1 });
    resize(4.8, 5);
    solved();
    expect(loadOf(id)).toBe(-1);
  });

  it('weighs its sheet on a panel too narrow for one plank, drawn so or made so', () => {
    expect(weighs({ x: 6, y: 0.5, type: 'hollowCore', thickness: 0.2, direction: 0 })).toBeCloseTo(PLANK_20, 2);
    draft({ x: 6, y: 1, type: 'hollowCore', thickness: 0.2, direction: 0 });
    solved();
    expect(ribsOf(slab().id)).toBeGreaterThan(0);
    resize(1, 0.5);
    solved();
    expect(ribsOf(slab().id)).toBe(0);
    expect(loadOf(made().precast!.loadId!)).toBeCloseTo(PLANK_20 - 25 * 0.05, 9);
  });

  it('puts no weight on a model whose self weight is off, and follows its factor', () => {
    draft({ x: 6, y: 4, type: 'joist', thickness: 0.3 });
    modelStore.setAnalysis({ selfWeight: [] });
    solved();
    expect(made().ribs!.loadId).toBeUndefined();

    draft({ x: 6, y: 4, type: 'hollowCore', thickness: 0.2 });
    const id = made().precast!.loadId!, seated = loadOf(id);
    solved();
    const once = loadOf(id) - seated, caseId = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
    expect(Math.abs(once)).toBeGreaterThan(0.1);
    modelStore.setAnalysis({ selfWeight: [{ caseId, direction: 'Z', factor: -2 }] });
    solved();
    expect(loadOf(id) - seated).toBeCloseTo(2 * once, 9);
    modelStore.setAnalysis({ selfWeight: [{ caseId, direction: 'Z', factor: -1, elements: [...modelStore.elements.values()].filter((e) => e.slabRib === undefined).map((e) => e.id) }] });
    solved();
    expect(loadOf(id)).toBeCloseTo(seated, 9);
  });

  it.each([['hollowCore', 0.2, PLANK_20], ['waffle', 0.3, null]] as const)('is given to a %s slab drawn before the model had a dead case', (type, thickness, sheet) => {
    draft({ x: 6, y: 5, type, thickness });
    const right = solved();
    draft({ x: 6, y: 5, type, thickness });
    const d = made(), own = type === 'waffle' ? 'ribs' : 'precast';
    for (const id of [d[own]?.loadId, ...(d.dropLoads ?? [])]) if (id !== undefined) modelStore.removeGroup(id);
    patchGroupData(slab().id, { [own]: { ...d[own], loadId: undefined }, dropLoads: d.dropLoads ? [] : undefined });
    expect(solved()).toBeCloseTo(right, 6);
    expect(made()[own]!.loadId).toBeDefined();
    if (sheet === null) expect(made().dropLoads!.length).toBe(4);
  });

  it('is not put on a solid slab', () => {
    draft({ x: 6, y: 4, type: 'solid', thickness: 0.15 });
    solved();
    expect(made().ribBalance).toBeUndefined();
    expect(weighs({ x: 6, y: 4, type: 'solid', thickness: 0.15 })).toBeCloseTo(3.75, 3);
  });
});

describe('ribs and the mesh of their slab', () => {
  it.each([undefined, 30])('bend together after the ribs are made wider on a slab already solved, running at %s°', (direction) => {
    const wider = () => seatSlabSystem(slab().id, 'joist', { ...DEFAULT_RIBS, rib: 0.15 }, direction ?? 'x'), panel = { x: 6, y: 4.8, type: 'joist', thickness: 0.3, ...(direction !== undefined ? { direction } : {}) };
    draft(panel); wider();
    const first = sag(0, 6), ribs = ribsOf(slab().id);
    draft(panel); solved(); wider();
    expect(sag(0, 6)).toBeCloseTo(first, 9);
    expect(ribsOf(slab().id)).toBe(ribs);
  });

  it.each([[{ x: 6, y: 4.8 }, undefined], [{ x: 8, y: 8 }, [[0, 0], [8, 0], [8, 4], [4, 4], [4, 8], [0, 8]] as Array<[number, number]>]] as const)('are met once: a second analysis of %j meshes nothing again', (size, outline) => {
    for (const type of ['hollowCore', 'joist', 'waffle']) {
      draft({ ...size, type, thickness: 0.3, direction: outline ? 20 : 0, ...(outline ? { outline } : {}) });
      solved();
      expect(preparePlatesForAnalysis(), type).toMatchObject({ ok: true, meshed: 0 });
    }
  });
});

describe('a slab told not to follow its members', () => {
  it('is not meshed again at every analysis', () => {
    draft({ x: 6, y: 4.8, type: 'joist', thickness: 0.3 });
    const surface = (slab().data as { surface: { mesh: object } }).surface;
    patchGroupData(slab().id, { surface: { ...surface, mesh: { ...surface.mesh, followMembers: false } } });
    solved();
    expect(preparePlatesForAnalysis()).toMatchObject({ ok: true, meshed: 0 });
  });
});

describe('a slab copied with its planks', () => {
  const slabs = () => physicalGroups().filter((g) => g.physical.kind === 'slab');
  const weightOf = (g: { data?: unknown }) => (g.data as Made).precast?.loadId ?? (g.data as Made).ribs?.loadId;
  /** The bay again at its right, on the same two columns and beam between them. */
  const again = () => copyTransformed({ nodes: [], elements: [...modelStore.elements.keys()], quads: [...modelStore.quads.keys()], plates: [...modelStore.plates.keys()] }, [translation([6, 0, 0])], { withGroups: true, withLoads: true, withSupports: true });
  const SHARED = 25 * (0.2 * 0.5 * 5 + 2 * 0.3 * 0.3 * 3);

  it.each([['hollowCore', 0.2, true], ['hollowCore', 0.2, false], ['waffle', 0.3, true], ['waffle', 0.3, false]] as const)('has its own: %s %s m, solved before: %s', (type, thickness, before) => {
    draft({ x: 6, y: 5, type, thickness });
    const one = solved(), first = slab().id;
    if (!before) draft({ x: 6, y: 5, type, thickness });
    const data = structuredClone(modelStore.model.groups.get(first)!.data);
    again();
    expect(modelStore.model.groups.get(first)!.data).toEqual(data);
    expect(solved()).toBeCloseTo(2 * one - SHARED, 4);
    const [a, b] = slabs();
    expect(ribsOf(b!.id)).toBe(ribsOf(a!.id));
    for (const g of [a!, b!]) expect((modelStore.model.groups.get(weightOf(g)!)!.data as { target: { groupId: number } }).target.groupId).toBe(g.id);
  });

  const TYPES = [['solid', 0.2], ['hollowCore', 0.2], ['joist', 0.3], ['waffle', 0.3]] as const;
  it.each(TYPES)('sags as the slab it came from, whether that one was solved before or not: %s', (type, thickness) => {
    const panel = { x: 6, y: 4.8, type, thickness };
    draft(panel); again();
    const fresh = sag(6, 12);
    draft(panel); solved(); again();
    expect([sag(0, 6), sag(6, 12)]).toEqual([expect.closeTo(fresh, 6), expect.closeTo(fresh, 6)]);
  });

  it.each(TYPES)('sags on another level the same, whether the slab it came from was solved before or not: %s', (type, thickness) => {
    const panel = { x: 6, y: 4.8, type, thickness }, up = () => { const g = modelStore.grid!, at = (z: number) => g.levels.find((l) => l.z === z)!.id; copyToLevels(g, { from: at(3), to: [at(6)], kinds: ['column', 'beam', 'slab'] }); };
    draft(panel); up();
    const fresh = sag(0, 6, 6);
    draft(panel); solved(); up();
    expect(sag(0, 6, 6)).toBeCloseTo(fresh, type === 'solid' ? 1 : 6);
  });

  it('leaves the load of the slab it came from alone when only the copy changes', () => {
    const alone = (x: number) => { draft({ x, y: 5, type: 'hollowCore', thickness: 0.2, direction: 90 }); solved(); return loadOf(made().precast!.loadId!); };
    const wide = alone(6), narrow = alone(5);
    expect(narrow).not.toBeCloseTo(wide, 2);
    draft({ x: 6, y: 5, type: 'hollowCore', thickness: 0.2, direction: 90 });
    again();
    modelStore.batch(() => { for (const n of [...modelStore.nodes.values()]) if (n.x > 11) modelStore.updateNode(n.id, 11, n.y, n.z); });
    solved();
    expect(slabs().map((g) => loadOf(weightOf(g)!))).toEqual([expect.closeTo(wide, 9), expect.closeTo(narrow, 9)]);
  });

  it('is put right in a project that holds the copy with the ribs and the load of the slab it came from', () => {
    draft({ x: 6, y: 5, type: 'hollowCore', thickness: 0.2 });
    const one = solved(), first = slab().id, source = made().precast!.loadId!;
    again();
    solved();
    const copy = slabs()[1]!, seated = precastModel('hollowCore', { depth: 0.2 }, 25).extraWeight, mine = weightOf(copy)!;
    const placed = (id: number) => [...modelStore.model.groups.values()].find((g) => g.kind === RIB_GROUP_KIND && (g.data as { slab: number }).slab === id)!, group = placed(copy.id);
    for (const id of group.members.elements!) modelStore.updateElement(id, { slabRib: first } as never);
    patchGroupData(group.id, { ...placed(first).data });
    for (const id of [source, mine]) patchGroupData(id, { q: seated });
    for (const g of slabs()) patchGroupData(g.id, { precast: { ...(g.data as Made).precast, loadId: source }, ribBalance: undefined });
    expect(solved()).toBeCloseTo(2 * one - SHARED, 4);
    expect(slabs().map((g) => ribsOf(g.id))).toEqual([ribsOf(first), ribsOf(first)]);
    expect(slabs().map(weightOf)).toEqual([source, mine]);
    expect(sag(6, 12)).toBeCloseTo(sag(0, 6), 6);
  });

  it('can change to another type without taking the weight of the slab it came from', () => {
    draft({ x: 6, y: 5, type: 'hollowCore', thickness: 0.2 });
    const source = made().precast!.loadId!;
    again();
    const copy = slabs()[1]!;
    patchGroupData(copy.id, { precast: { ...(copy.data as Made).precast, loadId: source } });
    seatSlabSystem(copy.id, 'solid', DEFAULT_RIBS, 0);
    expect(modelStore.model.groups.has(source)).toBe(true);
  });

  it.each([['solid', 0.2], ['hollowCore', 0.2], ['waffle', 0.3]] as const)('to another level, after an analysis, weighs there the same: %s', (type, thickness) => {
    draft({ x: 6, y: 5, type, thickness });
    const one = solved(), g = modelStore.grid!, at = (z: number) => g.levels.find((l) => l.z === z)!.id;
    expect(copyToLevels(g, { from: at(3), to: [at(6)], kinds: ['column', 'beam', 'slab'] }).copied).toBe(9);
    expect(solved()).toBeCloseTo(2 * one, 4);
  });
});
