import { setStoreyLoad } from '../../model/building/storey-loads';
import { modelStore } from '../../store/model.svelte';
import type { ModelSnapshot } from '../../store/history.svelte';
import { rectSection } from '../../store/rect-section';
import { addFloorLoadDef } from '../../store/defined-loads';
import { physicalGroups } from '../../store/physical';
import { placeFrame, placeSlabs, placeWall } from '../../model/building/build-on-grid';
import { familyOfMaterial } from '../../model/building/typology-defaults';
import type { StructuralGrid } from '../../model/grid';
import { CONCRETE } from '../../data/non-metal-grades';
import { jurisdictionOfOption } from '../../codes/jurisdictions';
import { regulationsStore } from '../../store/regulations.svelte';
import { t } from '../../i18n';
import { GRAVITY_SELF_WEIGHT } from '../../engine/analysis-settings';
import { axisLabelX, axisLabelY, runBays, type BuildingSpec, type Cell } from './spec';
import type { PlanBuildingSpec } from './plan-spec';
import { placePlanBuilding } from './plan-draft';
import type { ConfirmedReading } from '../../plan-reading/stair-study';

/** The concrete a building is drafted in when the project holds none, by where its concrete code is from. */
const DRAFT_CONCRETE: Record<string, string> = { AR: 'cirsoc-h25', US: 'aci-4000', EU: 'en-c25', GB: 'en-c25', TR: 'en-c25', BR: 'nbr-c25', IN: 'is-m25' };
const SLAB_MESH_SIZE = 1;
const TOL = 1e-6;

export interface BuildingPlaced {
  columns: number;
  beams: number;
  slabs: number;
  walls: number;
  supports: number;
  floorLoads: number;
}

const xId = (i: number) => `ai-x${i}`;
const yId = (j: number) => `ai-y${j}`;
const lId = (k: number) => `ai-l${k}`;

/** The project without its structure: materials, sections, cases and the project's settings stay. */
export function structureFreeSnapshot(s: ModelSnapshot): ModelSnapshot {
  const { groups: _g, grid: _grid, notes: _n, footings: _f, designDecisions: _d, detailing: _dt, ...rest } = s;
  return { ...rest, nodes: [], elements: [], supports: [], loads: [], plates: [], quads: [], constraints: [], connectors: [] };
}

function gridOf(s: BuildingSpec): StructuralGrid {
  return {
    axes: [
      ...s.axesX.map((at, i) => ({ id: xId(i), name: axisLabelX(i), axis: 'x' as const, at })),
      ...s.axesY.map((at, j) => ({ id: yId(j), name: axisLabelY(j), axis: 'y' as const, at })),
    ],
    levels: s.levels.map((l, k) => ({ id: lId(k), name: l.name, z: l.z })),
  };
}

export function concreteId(): number {
  const have = [...modelStore.materials.values()].find((m) => familyOfMaterial(m) === 'concrete');
  if (have) return have.id;
  const from = jurisdictionOfOption(regulationsStore.roles.concrete.adapterId ?? '')?.id ?? 'AR';
  const g = CONCRETE.find((c) => c.id === DRAFT_CONCRETE[from])!;
  return modelStore.addMaterial({ name: g.designation, e: g.e, nu: g.nu, rho: g.rho, fy: g.fck, fc: g.fck, gradeId: g.id } as never);
}

function runsOf(values: Iterable<number>): Array<[number, number]> {
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  const out: Array<[number, number]> = [];
  for (const v of sorted) {
    const last = out[out.length - 1];
    if (last && v === last[1] + 1) last[1] = v;
    else out.push([v, v]);
  }
  return out;
}

/** Bays along X at row j (key j → bay starts i) and along Y at column i (key i → bay starts j). */
function baysByLine(runs: BuildingSpec['levels'][number]['beams']) {
  const alongX = new Map<number, number[]>(), alongY = new Map<number, number[]>();
  for (const [a, b] of runs.flatMap(runBays)) {
    if (a[1] === b[1]) alongX.set(a[1], [...(alongX.get(a[1]) ?? []), Math.min(a[0], b[0])]);
    else alongY.set(a[0], [...(alongY.get(a[0]) ?? []), Math.min(a[1], b[1])]);
  }
  return { alongX, alongY };
}

/** Expects to run inside one `modelStore.batch`, which `draftBuilding` opens. */
export function placeBuilding(s: BuildingSpec): BuildingPlaced {
  const g = gridOf(s);
  modelStore.setGrid(g);
  const materialId = concreteId();
  const column = { sectionId: rectSection(s.column.b, s.column.h), materialId };
  const beam = { sectionId: rectSection(s.beam.b, s.beam.h), materialId };
  const out: BuildingPlaced = { columns: 0, beams: 0, slabs: 0, walls: 0, supports: 0, floorLoads: 0 };
  const none = { columns: null, beamsX: null, beamsY: null };

  const stacks = new Map<string, { cell: Cell; levels: number[] }>();
  s.levels.forEach((l, k) => {
    for (const c of l.columns) {
      const key = `${c[0]},${c[1]}`;
      stacks.set(key, { cell: c, levels: [...(stacks.get(key)?.levels ?? []), k] });
    }
  });
  for (const { cell: [i, j], levels } of stacks.values()) {
    for (const [k0, k1] of runsOf(levels)) {
      const r = placeFrame(g, { ...none, x: [xId(i), xId(i)], y: [yId(j), yId(j)], levels: [lId(k0 - 1), lId(k1)], columns: column }, { columnTypology: 'concrete', fixBase: k0 === 1 });
      out.columns += r.created;
    }
  }

  s.levels.forEach((l, k) => {
    const { alongX, alongY } = baysByLine(l.beams);
    for (const [j, starts] of alongX) for (const [i0, i1] of runsOf(starts)) {
      out.beams += placeFrame(g, { ...none, x: [xId(i0), xId(i1 + 1)], y: [yId(j), yId(j)], levels: [lId(k), lId(k)], beamsX: beam }, { beamTypology: 'dropped' }).created;
    }
    for (const [i, starts] of alongY) for (const [j0, j1] of runsOf(starts)) {
      out.beams += placeFrame(g, { ...none, x: [xId(i), xId(i)], y: [yId(j0), yId(j1 + 1)], levels: [lId(k), lId(k)], beamsY: beam }, { beamTypology: 'dropped' }).created;
    }
    const walls = baysByLine(l.walls);
    const wall = (axis: string, from: string, to: string) =>
      placeWall(g, { axis, from, to, levelFrom: lId(k - 1), levelTo: lId(k), thickness: s.wallThickness, materialId, meshSize: SLAB_MESH_SIZE, typology: 'concrete' }).created;
    for (const [j, starts] of walls.alongX) for (const [i0, i1] of runsOf(starts)) out.walls += wall(yId(j), xId(i0), xId(i1 + 1));
    for (const [i, starts] of walls.alongY) for (const [j0, j1] of runsOf(starts)) out.walls += wall(xId(i), yId(j0), yId(j1 + 1));
  });

  s.levels.forEach((l, k) => {
    if (l.slabs.length === 0) return;
    const before = new Set(physicalGroups().map((x) => x.id));
    placeSlabs(g, { levels: [lId(k)], thickness: s.slabThickness, materialId, meshSize: SLAB_MESH_SIZE, typology: 'solid', meshAtSolve: true });
    const wanted = new Set(l.slabs.map(([i, j]) => `${i},${j}`));
    for (const slab of physicalGroups().filter((x) => x.physical.kind === 'slab' && !before.has(x.id))) {
      const bay = bayOf(s, slab.members);
      if (bay && wanted.has(bay)) { out.slabs++; continue; }
      for (const q of slab.members.quads ?? []) modelStore.removeQuad(q);
      for (const p of slab.members.plates ?? []) modelStore.removePlate(p);
      modelStore.removeGroup(slab.id);
    }
  });

  fixBase(s.levels[0]!.z);
  out.supports = modelStore.supports.size;
  out.floorLoads = addSlabLoads(s.levels.filter((l) => l.slabs.length > 0), s.deadLoad, s.liveLoad);
  return out;
}

/** Self-weight in the dead case if the project has none, and the dead and live loads on the slabs of each level; how many loads were defined. */
export function addSlabLoads(levels: ReadonlyArray<{ name: string; z: number }>, deadLoad: number, liveLoad: number): number {
  let n = 0;
  const dead = modelStore.model.loadCases.find((c) => c.type === 'D')?.id;
  if (modelStore.analysis?.selfWeight === undefined && dead !== undefined) modelStore.adoptAnalysis({ selfWeight: [{ caseId: dead, ...GRAVITY_SELF_WEIGHT }] });
  for (const [type, q] of [['D', deadLoad], ['L', liveLoad]] as const) {
    const caseId = modelStore.model.loadCases.find((c) => c.type === type)?.id;
    if (!q || caseId === undefined) continue;
    for (const l of levels) {
      // The storey's own load where the grid has the level, so the storeys' table shows it and an edit there replaces it.
      const level = (modelStore.grid?.levels ?? []).find((x) => Math.abs(x.z - l.z) < 1e-6);
      if (level) setStoreyLoad(level, type === 'D' ? 'dead' : 'live', q);
      else addFloorLoadDef(`${t(type === 'D' ? 'ai.bld.deadName' : 'ai.bld.liveName')} · ${l.name}`, { caseId, q, target: { by: 'level', z: l.z }, distribution: 'slab' });
      n++;
    }
  }
  return n;
}

function bayOf(s: BuildingSpec, members: { quads?: number[]; plates?: number[]; nodes?: number[] }): string | null {
  const shells = [
    ...(members.quads ?? []).flatMap((q) => modelStore.quads.get(q)?.nodes ?? []),
    ...(members.plates ?? []).flatMap((p) => modelStore.plates.get(p)?.nodes ?? []),
  ];
  const ids = shells.length ? shells : members.nodes ?? [];
  const pts = ids.map((id) => modelStore.nodes.get(id)).filter((n): n is NonNullable<typeof n> => !!n);
  if (pts.length === 0) return null;
  const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  const i = s.axesX.findIndex((x, k) => k + 1 < s.axesX.length && cx > x && cx < s.axesX[k + 1]!);
  const j = s.axesY.findIndex((y, k) => k + 1 < s.axesY.length && cy > y && cy < s.axesY[k + 1]!);
  return i < 0 || j < 0 ? null : `${i},${j}`;
}

export function fixBase(z0: number): void {
  const used = new Set<number>();
  for (const e of modelStore.elements.values()) { used.add(e.nodeI); used.add(e.nodeJ); }
  for (const q of modelStore.quads.values()) for (const n of q.nodes) used.add(n);
  for (const p of modelStore.plates.values()) for (const n of p.nodes) used.add(n);
  const held = new Set([...modelStore.supports.values()].map((x) => x.nodeId));
  for (const id of used) {
    const n = modelStore.nodes.get(id);
    if (n && !held.has(id) && Math.abs((n.z ?? 0) - z0) <= TOL) modelStore.addSupport(id, 'fixed3d');
  }
}

/**
 * The current project's structure replaced by the building, as one undo step; its templates stay.
 * A building on the plan drawn from a confirmed reading keeps to it only when `reading` is given:
 * the reading travels with the request it was sent in, never on its own.
 */
export function draftBuilding(s: BuildingSpec | PlanBuildingSpec, opts: { reading?: ConfirmedReading | null } = {}): BuildingPlaced {
  let placed: BuildingPlaced = { columns: 0, beams: 0, slabs: 0, walls: 0, supports: 0, floorLoads: 0 };
  modelStore.batch(() => {
    modelStore.restore(structureFreeSnapshot(modelStore.snapshot()));
    placed = 'kind' in s && s.kind === 'plan' ? placePlanBuilding(s, opts) : placeBuilding(s as BuildingSpec);
  });
  return placed;
}
