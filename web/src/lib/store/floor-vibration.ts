/** The vibration of the project's steel floors under walking, by NBR 8800 Annex I: bays from the sheet's beams, mass from the solved load cases. */
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { designData, patchOwnDesignData } from './design-data';
import { steelShape } from './steel-shape';
import { evaluateDiagramAt } from '../engine/diagrams-3d';
import { isCompositeCase } from '../engine/loads/combination-cases';
import { assessFloor, COMFORT, dampingOf, liveShare, slabInertia, uncrackedInertia, type AssessedMode, type VibrationVerdict } from '../engine/codes/brazil/nbr8800/floor-vibration';
import { floorVibrationOf, type FloorVibrationSettings } from '../model/floor-vibration';
import { floorBays, type FloorBayGeometry } from '../steel-sheets/floor-bays';
import type { SheetPiece } from '../steel-sheets/sheet';
import { formHeight } from '../engine/design/materials/composite';
import type { BeamSpec } from '../engine/codes/brazil/nbr8800/composite-beam';

export type FloorSettings = Required<Omit<FloorVibrationSettings, 'tc' | 'hF' | 'mass'>> & Pick<FloorVibrationSettings, 'tc' | 'hF' | 'mass'>;
export type FloorGap = 'irregular' | 'slab' | 'mass' | 'section';

export interface FloorVibrationRow {
  key: string; level: string; bay: FloorBayGeometry;
  /** The secondary beams alike, each by its pieces, and the main beam of the one read. */
  secondaries: SheetPiece[][]; main?: SheetPiece[];
  mass?: number; Ib?: number; Ip?: number;
  modes: AssessedMode[]; governing?: AssessedMode;
  verdict: VibrationVerdict | 'missing'; missing?: FloorGap;
}

export function floorSettings(level: string): FloorSettings {
  return { use: 'office', criterion: 'peak', ceiling: false, partitions: false, openPlan: false, light: false, ...designData().steelSheets?.vibration?.[level] };
}

export function setFloorSettings(level: string, patch: { [K in keyof FloorVibrationSettings]?: FloorVibrationSettings[K] | undefined }): void {
  const d = designData().steelSheets, next = floorVibrationOf({ [level]: { ...d?.vibration?.[level], ...patch } })?.[level] ?? {};
  patchOwnDesignData({ steelSheets: { ...d, vibration: { ...d?.vibration, [level]: next } } });
}

export const floorLimits = (s: FloorSettings) => ({ ap: COMFORT[s.use][0], R: COMFORT[s.use][1], damping: dampingOf(s) });

const specOf = (p: SheetPiece) => { const c = (modelStore.elements.get(p.elementIds[0]!) as { composite?: BeamSpec } | undefined)?.composite; return c?.kind === 'beam' ? c : undefined; };

type Forces = NonNullable<ReturnType<typeof resultsStore.perCase3D.get>>['elementForces'];
const byElement = new WeakMap<Forces, Map<number, Forces[number]>>();
function forceOf(forces: Forces, id: number): Forces[number] | undefined {
  let index = byElement.get(forces);
  if (!index) { index = new Map(); for (const f of forces) if (!index.has(f.elementId)) index.set(f.elementId, f); byElement.set(forces, index); }
  return index.get(id);
}

/** kg/m² on a beam: its dead load and the lasting share of its live load, from the drop of shear along it over its spacing. */
function massOn(pieces: readonly SheetPiece[], bay: FloorBayGeometry, live: number): number | undefined {
  let kN = 0, solved = false;
  for (const c of modelStore.loadCases) {
    const type = (c.type ?? '').toUpperCase(), factor = type === 'D' ? 1 : type === 'L' ? live : 0;
    if (!factor || isCompositeCase(c)) continue;
    const forces = resultsStore.perCase3D.get(c.id)?.elementForces;
    if (!forces) return undefined;
    solved = true;
    for (const id of pieces.flatMap((p) => p.elementIds)) {
      const ef = forceOf(forces, id);
      if (!ef) return undefined;
      kN += factor * (evaluateDiagramAt(ef, 'shearZ', 0) - evaluateDiagramAt(ef, 'shearZ', 1));
    }
  }
  const width = bay.edge === 'secondary' ? bay.b / 2 : bay.b, mass = Math.abs(kN) * 1e3 / 9.81 / (bay.Lb * width);
  return solved && mass > 20 ? mass : undefined;
}

function assess(bay: FloorBayGeometry, secondary: readonly SheetPiece[], main: readonly SheetPiece[] | undefined): Omit<FloorVibrationRow, 'key' | 'level' | 'bay' | 'secondaries' | 'main'> {
  const s = floorSettings(bay.level), spec = specOf(secondary[0]!), tc = s.tc ?? spec?.tc, mass = s.mass ?? massOn(secondary, bay, liveShare(s.use));
  const known = mass !== undefined ? { mass } : {}, gap = (missing: FloorGap) => ({ ...known, modes: [], verdict: 'missing' as const, missing });
  if (bay.irregular) return gap('irregular');
  if (!tc) return gap('slab');
  if (mass === undefined) return gap('mass');
  const slab = { tc, hF: s.hF ?? (spec ? formHeight(spec) : 0), light: s.light };
  const inertia = (pieces: readonly SheetPiece[], L: number, spacing: number, oneSided: boolean) => {
    const each = pieces.map((p) => { const sec = modelStore.sections.get(p.sectionId), shape = sec && steelShape(sec as never, 250); return shape && shape.iy > 0 && shape.a > 0 ? uncrackedInertia(shape, slab, L, spacing, oneSided) : 0; });
    return Math.min(...each);
  };
  const Ib = inertia(secondary, bay.Lb, bay.b, bay.edge === 'secondary'), Ip = main && inertia(main, bay.spacings * bay.b, bay.Lb, bay.edge === 'main');
  if (!Ib || (main && !Ip)) return gap('section');
  const modes = assessFloor({ ...s, mass, Lb: bay.Lb, b: bay.b, Ib, Is: slabInertia(slab), spacings: bay.spacings, Ip: Ip ?? 0, np: bay.np, nb: bay.nb, edge: bay.edge }, s.criterion);
  const rank = (m: AssessedMode) => (m.verdict === 'fail' ? 2 : m.verdict === 'outside' ? 1 : 0);
  const governing = [...modes].sort((p, q) => rank(q) - rank(p) || q.ratio - p.ratio)[0]!;
  return { mass, Ib, ...(Ip ? { Ip } : {}), modes, governing, verdict: governing.verdict };
}

/** A row per kind of bay, read at its worst beam; the alike are listed in it. */
export function floorVibration(pieces: readonly SheetPiece[]): FloorVibrationRow[] {
  const byKey = new Map(pieces.map((p) => [p.key, p])), at = (id: number) => { const n = modelStore.nodes.get(id)!; return [n.x, n.y, n.z ?? 0] as const; };
  const posts = new Set([...pieces.filter((p) => p.role === 'column').flatMap((p) => p.elementIds.flatMap((id) => { const e = modelStore.elements.get(id); return e ? [e.nodeI, e.nodeJ] : []; })), ...[...modelStore.supports.values()].map((s) => s.nodeId)]);
  const beams = pieces.filter((p) => p.role === 'beam').map((p) => ({ key: p.key, level: p.level ?? '', i: p.startNode, j: p.endNode, a: at(p.startNode), b: at(p.endNode) }));
  const rows = new Map<string, FloorVibrationRow>(), weight = (r: Pick<FloorVibrationRow, 'verdict' | 'governing'>) => ({ missing: 3, fail: 2, outside: 1, ok: 0 })[r.verdict] * 1e3 + (r.governing?.ratio ?? 0);
  for (const bay of floorBays(beams, posts)) {
    const secondary = bay.secondary.map((k) => byKey.get(k)!), main = bay.main?.map((k) => byKey.get(k)!);
    const key = JSON.stringify([bay.level, secondary.map((p) => p.sectionId), main?.map((p) => p.sectionId), bay.Lb.toFixed(2), bay.b.toFixed(2), bay.spacings, bay.edge, !!bay.irregular]);
    const read = assess(bay, secondary, main), old = rows.get(key);
    if (!old) rows.set(key, { key, level: bay.level, bay, secondaries: [secondary], ...(main ? { main } : {}), ...read });
    else rows.set(key, { ...(weight(read) > weight(old) ? { key, level: bay.level, bay, ...(main ? { main } : {}), ...read } : old), secondaries: [...old.secondaries, secondary] });
  }
  return [...rows.values()];
}
