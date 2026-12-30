/** The masonry sheets on the model on screen: the walls declared masonry, their forces by load case and combination, and what the project adopts for them. */
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { activePerCombo3D, activeResultSet3D } from './active-results';
import { physicalGroups } from './physical';
import { patchSpecialElements, specialElements } from './special-elements';
import { isMasonry, masonryWalls, wallForces } from './masonry-walls';
import { slabOutlines } from '../model/building/slab-outlines';
import { storeysOf, type BaseForces, type WallReading } from '../masonry-sheets/walls';
import { masonrySheet, type MasonrySheet, type WallLoads } from '../masonry-sheets/design';
import { readMasonrySheet, type MasonryAdopted, type MasonrySheetCode, type MasonrySheetData } from '../masonry-sheets/types';
import { E070_UNITS, type E070Unit } from '../engine/design/masonry/e070';

const PE_UNITS = Object.keys(E070_UNITS) as E070Unit[];
const KIND_OF = { simple: 'confined', armada: 'joints', reforzada: 'reinforced' } as const;
/** What the project states for its masonry; before the sheets state anything, what its first wall was drawn or checked with. */
export function masonrySettings(): MasonrySheetData {
  const { masonrySheet, masonry } = specialElements();
  if (masonrySheet) return readMasonrySheet(masonrySheet, PE_UNITS);
  const c = Object.values(masonry ?? {})[0];
  return readMasonrySheet(c ? { kind: KIND_OF[c.kind], unit: c.unit, mortar: c.mortar, zone: c.zone, fm: c.fm, vm: c.fv } : undefined, PE_UNITS);
}
export function patchMasonrySheet(p: Partial<MasonrySheetData>): void { patchSpecialElements({ masonrySheet: { ...masonrySettings(), code: masonryCode(), ...p } }); }
export function adoptMasonry(key: string, part: keyof MasonryAdopted, value: MasonryAdopted[keyof MasonryAdopted] | null): void {
  const walls = { ...masonrySettings().walls }, now = { ...walls[key] };
  if (value) now[part] = value as never; else delete now[part];
  if (Object.keys(now).length) walls[key] = now; else delete walls[key];
  patchMasonrySheet({ walls });
}
const codeBeside = (seismic: string): MasonrySheetCode => (seismic === 'e030-seismic' ? 'e070' : seismic.startsWith('asce7') ? 'tms402' : seismic.startsWith('en1998') ? 'ec6' : 'inpres-cirsoc-103-iii');
export const masonryCode = (): MasonrySheetCode => masonrySettings().code ?? codeBeside(modelStore.model.regulations?.roles?.seismic?.adapterId ?? '');

export const hasMasonryWalls = (): boolean => physicalGroups().some(isMasonry);

const nothing = (r: WallReading): BaseForces => ({ n: 0, v: 0, m: 0, across: 0, columns: r.wall.columns.map(() => 0) });
const plus = (a: BaseForces, b: BaseForces): BaseForces => ({ n: a.n + b.n, v: a.v + b.v, m: a.m + b.m, across: a.across + b.across, columns: a.columns.map((c, i) => c + b.columns[i]!) });

export interface MasonryReading { sheet: MasonrySheet; storeys: number; /** Walls with forces missing from some result. */ unread: string[]; readings: WallReading[] }
export type MasonryState = { kind: 'none' } | { kind: 'unsolved' } | { kind: 'noCases' } | { kind: 'noQuake' } | ({ kind: 'read' } & MasonryReading);

function carriesQuake(id: number): boolean | undefined {
  const { combinations, loadCases } = modelStore.model, c = combinations.find((x) => x.id === id);
  return c?.factors.some((f) => f.factor !== 0 && loadCases.find((k) => k.id === f.caseId)?.type === 'E');
}

const LIVE = new Set(['L', 'Lr', 'S']);
/** The walls read and designed with what the project states now. */
export function readMasonry(settings: MasonrySheetData = { ...masonrySettings(), code: masonryCode() }): MasonryState {
  if (!hasMasonryWalls()) return { kind: 'none' };
  const single = resultsStore.perCombo3D.size ? null : activeResultSet3D();
  const combos = [...activePerCombo3D()].map(([id, result]) => ({ name: `c${id}`, result, label: modelStore.model.combinations.find((c) => c.id === id)?.name ?? `${id}`, seismic: carriesQuake(id) }));
  if (single) combos.push({ name: 'c0', result: single, label: '', seismic: undefined });
  if (!combos.length) return { kind: 'unsolved' };
  const cases = [...resultsStore.perCase3D].map(([id, result]) => ({ name: `k${id}`, result, type: modelStore.model.loadCases.find((c) => c.id === id)?.type ?? '' }));
  if (settings.code === 'e070' && !cases.some((c) => c.type === 'D' || c.type === '')) return { kind: 'noCases' };
  if (settings.code === 'e070' && !cases.some((c) => c.type === 'E')) return { kind: 'noQuake' };
  const readings = masonryWalls([...cases, ...combos], true), unread: string[] = [];
  const walls = readings.flatMap((r) => {
    const by = cases.map((c) => ({ ...c, f: wallForces(r, c.name, c.result) })), co = combos.map((c) => ({ ...c, f: wallForces(r, c.name, c.result) }));
    if ([...by, ...co].some((x) => !x.f)) { unread.push(r.wall.name); return []; }
    const total = (keep: (type: string) => boolean) => by.filter((c) => keep(c.type)).reduce((a, c) => plus(a, c.f!), nothing(r));
    const loads: WallLoads = {
      dead: total((x) => x === 'D' || x === ''), live: total((x) => LIVE.has(x)), quakes: by.filter((c) => c.type === 'E').map((c) => c.f!),
      combos: co.map((c) => ({ name: c.label, ...c.f!, ...(c.seismic === undefined ? {} : { seismic: c.seismic }) })),
    };
    return [{ wall: r.wall, loads }];
  });
  const storeys = storeysOf(readings.map((r) => r.wall));
  return { kind: 'read', readings, storeys, unread, sheet: masonrySheet({ walls, settings, storeys, area: areaOver(readings) }) };
}

/** Each storey's plan, m²: the slabs over its walls. */
function areaOver(readings: readonly WallReading[]): (storey: number) => number {
  const outlines = slabOutlines();
  const shoelace = (p: readonly { x: number; y: number }[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;
  return (storey) => {
    const w = readings.find((r) => r.wall.storey === storey)?.wall;
    if (!w) return 0;
    return outlines.filter((o) => Math.abs(o.z - (w.z + w.h)) < 0.4).reduce((s, o) => s + shoelace(o.pts) - o.holes.reduce((a, l) => a + shoelace(l), 0), 0);
  };
}
