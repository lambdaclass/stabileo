import { planSelfWeight } from '../engine/analysis-settings';
import { modelStore } from '../store/model.svelte';
import { historyStore } from '../store/history.svelte';
import { architecture, syncArchUnderlays } from '../store/architecture';
import { patchOwnDesignData } from '../store/design-data';
import type { ArchitectureData, Construction, OpeningType } from '../engine/architecture/architecture';
import { levelsFromHeights, type Level, type StructuralGrid } from '../model/grid';
import { physicalGroups, recognizePhysicalElements } from '../store/physical';
import { familyOfMaterial } from '../model/building/typology-defaults';
import { designData } from '../store/design-data';
import { assembleBuilding, type Building } from './building';
import { modelLevels, structurePieces, type StructurePiece } from './structure';

let pieces: { key: readonly unknown[]; value: StructurePiece[] } | null = null;
let whole: { key: readonly unknown[]; value: Building } | null = null;
const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((v, i) => v === b[i]);

function structureKey(): readonly unknown[] {
  const m = modelStore.model;
  return [modelStore.modelVersion, m.nodes, m.elements, m.quads, m.plates, m.sections, m.materials, m.groups, m.footings, m.grid];
}

function currentPieces(): StructurePiece[] {
  const key = structureKey();
  if (!pieces || !same(pieces.key, key)) pieces = { key, value: structurePieces() };
  return pieces.value;
}

/** The building as the project holds it now. */
export function currentBuilding(): Building {
  const value = currentPieces(), key = [modelStore.designData, value, modelStore.grid];
  if (!whole || !same(whole.key, key)) whole = { key, value: assembleBuilding(architecture(), modelLevels(), value) };
  return whole.value;
}

/** Only loads and their zones changed, which the building is not read from: the one read before the edit still stands. */
export function keepBuilding(read: Building): void {
  if (!pieces || whole?.value !== read) return;
  pieces = { key: structureKey(), value: pieces.value };
  whole = { key: [modelStore.designData, pieces.value, modelStore.grid], value: read };
}

export const putArchitecture = (next: ArchitectureData): void => {
  patchOwnDesignData({ architecture: next });
  syncArchUnderlays();
};

/** One undo step that keeps the solve: nothing the analysis reads has changed. */
export function commitArchitecture(patch: Partial<ArchitectureData>): void {
  const register = currentBuilding().register;
  modelStore.batchViews(() => putArchitecture({ ...architecture(), ...patch, register }));
}

/** One undo step for an edit of the structure, with the identities its new pieces take. */
export function commitStructure<T>(edit: () => T, after?: (result: T, before: ArchitectureData) => Partial<ArchitectureData>): T {
  let out!: T;
  const register = currentBuilding().register;
  modelStore.batch(() => {
    out = edit();
    const before = { ...architecture(), register };
    putArchitecture({ ...before, ...(after?.(out, before) ?? {}) });
    putArchitecture({ ...architecture(), register: currentBuilding().register });
  });
  return out;
}

/** Runs an edit of the structure that may refuse; refused, the project and its undo steps are as they were. */
export function tryStructure<T>(edit: () => T, refused: (result: T) => boolean, after?: (result: T, before: ArchitectureData) => Partial<ArchitectureData>): T {
  const model = modelStore.snapshot(), h = historyStore.getStacks();
  const out = commitStructure(edit, (r, before) => (refused(r) ? {} : after?.(r, before) ?? {}));
  if (refused(out)) { modelStore.restore(model); historyStore.setStacks(h.undo, h.redo, h.undoKinds, h.redoKinds); }
  return out;
}

let seq = 0;
export function newId(prefix: string): string {
  const a = architecture();
  const taken = new Set([...a.walls, ...a.rooms, ...a.constructions, ...(a.floors ?? []), ...(a.roofs ?? []), ...(a.openingTypes ?? []), ...(a.separators ?? []), ...(a.sections ?? []), ...(a.dimensions ?? []), ...(a.pictures ?? []), ...(a.notes ?? []), ...(a.network ? [...a.network.systems, ...a.network.joints, ...a.network.runs] : []), ...a.walls.flatMap((w) => w.openings ?? []), ...Object.values(a.hosted ?? {}).flat()].map((x) => x.id));
  let id: string;
  do id = `${prefix}-${Date.now().toString(36)}${(++seq).toString(36)}`; while (taken.has(id));
  return id;
}

/** The next free mark of a family: its prefix and a number over the highest there is. */
export function nextMark(prefix: string, names: Iterable<string>): string {
  let n = 0;
  for (const name of names) { const m = new RegExp(`^${prefix}(\\d+)$`).exec(name); if (m) n = Math.max(n, Number(m[1])); }
  return `${prefix}${n + 1}`;
}

type Say = (key: string) => string;

/** The layered types and the doors and windows a new building starts with; the person edits them. */
export function starterTypes(say: Say): { constructions: Construction[]; openingTypes: OpeningType[] } {
  const layer = (key: string, thickness: number, lambda: number, density: number) => ({ name: say(`bim.layer.${key}`), thickness, lambda, density });
  const of = (id: string, key: string, kind: Construction['kind'], layers: Construction['layers']): Construction => ({ id, name: say(`bim.type.${key}`), kind, layers, rsi: kind === 'wall' ? 0.13 : 0.1, rse: 0.04 });
  const opening = (id: string, name: string, kind: OpeningType['kind'], width: number, height: number, sill: number, leaves: 1 | 2, operation: OpeningType['operation']): OpeningType => ({ id, name, kind, width, height, sill, leaves, operation });
  return {
    constructions: [
      of('bim-w20', 'exterior', 'wall', [layer('render', 0.015, 1.16, 1900), layer('hollowBrick', 0.18, 0.41, 900), layer('plaster', 0.015, 0.49, 1000)]),
      of('bim-w10', 'partition', 'wall', [layer('plaster', 0.01, 0.49, 1000), layer('hollowBrick', 0.08, 0.41, 900), layer('plaster', 0.01, 0.49, 1000)]),
      of('bim-wd', 'drywall', 'wall', [layer('gypsumBoard', 0.0125, 0.25, 800), layer('mineralWool', 0.07, 0.04, 30), layer('gypsumBoard', 0.0125, 0.25, 800)]),
      of('bim-f1', 'floorFinish', 'floor', [layer('screed', 0.05, 1.16, 1900), layer('tile', 0.01, 1, 2000)]),
      of('bim-c1', 'ceiling', 'floor', [layer('gypsumBoard', 0.0125, 0.25, 800)]),
      of('bim-r1', 'roof', 'roof', [layer('boards', 0.02, 0.13, 600), layer('mineralWool', 0.08, 0.04, 30), layer('metalSheet', 0.001, 50, 7850)]),
    ],
    openingTypes: [
      opening('bim-d80', 'P80', 'door', 0.8, 2.05, 0, 1, 'swing'), opening('bim-d90', 'P90', 'door', 0.9, 2.05, 0, 1, 'swing'), opening('bim-d160', 'P160', 'door', 1.6, 2.05, 0, 2, 'swing'),
      opening('bim-v120', 'V120', 'window', 1.2, 1.1, 0.95, 2, 'sliding'), opening('bim-v180', 'V180', 'window', 1.8, 1.1, 0.95, 2, 'sliding'), opening('bim-v60', 'V60', 'window', 0.6, 0.6, 1.45, 1, 'swing'),
    ],
  };
}

const LEAST_STOREY = 2.2;

/** The storeys a model without levels shows by itself: the heights its beams and slabs gather at, no two closer than a storey. */
export function storeysOfModel(): number[] {
  const count = new Map<number, number>();
  const add = (z: number) => { const k = Math.round(z * 100) / 100; count.set(k, (count.get(k) ?? 0) + 1); };
  const zOf = (id: number) => modelStore.nodes.get(id)?.z ?? 0;
  for (const e of modelStore.elements.values()) if (Math.abs(zOf(e.nodeI) - zOf(e.nodeJ)) < 0.01) add(zOf(e.nodeI));
  for (const s of [...modelStore.quads.values(), ...modelStore.plates.values()]) { const z = s.nodes.map(zOf); if (Math.max(...z) - Math.min(...z) < 0.01) add(z[0]!); }
  const all = [...modelStore.nodes.values()].map((n) => n.z ?? 0);
  if (!all.length) return [];
  const base = Math.round(Math.min(...all) * 100) / 100, out = [base];
  for (const [z] of [...count].sort((p, q) => q[1] - p[1] || p[0] - q[0])) if (out.every((v) => Math.abs(v - z) >= LEAST_STOREY)) out.push(z);
  return out.length > 1 ? out.sort((p, q) => p - q) : [];
}

export interface StartOptions { storeys: number; height: number; baseName: string; storeyName: (n: number) => string }

/** Levels and types for a project that has none; what it already has is kept. */
export function startBuilding(o: StartOptions, say: Say): void {
  const a = architecture(), types = starterTypes(say);
  const found = storeysOfModel(), heights = found.length ? found.slice(1).map((z, i) => z - found[i]!) : Array.from({ length: o.storeys }, () => o.height);
  const grid: StructuralGrid | null = (modelStore.grid?.levels.length ?? 0) > 1 ? null : {
    axes: modelStore.grid?.axes ?? [],
    levels: levelsFromHeights(heights, found[0] ?? 0, [o.baseName, ...heights.map((_, i) => o.storeyName(i + 1))]),
  };
  const loose = modelStore.elements.size + modelStore.quads.size + modelStore.plates.size > 0 && physicalGroups().length === 0;
  if (loose) recognizePhysicalElements();
  const blank = modelStore.analysis?.selfWeight === undefined && modelStore.elements.size + modelStore.quads.size + modelStore.plates.size === 0, own = planSelfWeight(modelStore.model.loadCases, true).selfWeight;
  modelStore.batchViews(() => {
    if (blank && own.length) modelStore.adoptAnalysis({ selfWeight: own });
    if (grid) modelStore.setGrid(grid);
    putArchitecture({
      ...a,
      constructions: [...a.constructions, ...types.constructions.filter((t) => !a.constructions.some((c) => c.id === t.id || (c.kind === t.kind && c.layers.length > 0)))],
      openingTypes: a.openingTypes?.length ? a.openingTypes : types.openingTypes,
      ...(a.walls.length || a.weights ? {} : { weights: { on: true } }),
    });
  });
}

export const buildingStarted = (): boolean => (modelStore.grid?.levels.length ?? 0) >= 2 && architecture().constructions.some((c) => c.kind === 'wall') && !!architecture().openingTypes?.length;

/** The concrete the building's elements of a kind are drawn in: the project's choice, else the first there is. */
export function concreteFor(kind: 'column' | 'beam' | 'slab' | 'wall'): number | null {
  const chosen = (designData().buildingMaterials as Record<string, number> | undefined)?.[kind];
  if (chosen !== undefined && modelStore.materials.has(chosen)) return chosen;
  return [...modelStore.materials.values()].find((m) => familyOfMaterial(m) === 'concrete')?.id ?? null;
}

export const levelAbove = (id: string, levels: readonly Level[]): Level | undefined => { const l = levels.find((x) => x.id === id); return l ? levels.find((x) => x.z > l.z + 1e-6) : undefined; };
