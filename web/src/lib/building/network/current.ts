import type { Level } from '../../model/grid';
import { architecture } from '../../store/architecture';
import { modelStore } from '../../store/model.svelte';
import type { Building, BuildingElement } from '../building';
import { commitArchitecture, currentBuilding, newId } from '../project';
import { boundsOf, type Solid } from '../solids';
import { currentSteel } from '../steel/current';
import type { SteelModel } from '../steel/types';
import { meetings, type Meeting } from './clashes';
import { drainFaults, type DrainFault } from './drains';
import { moveRuns } from './route';
import { placeNetwork, type PlacedNetwork, type PlacedRun } from './solids';
import { emptyNetwork, extentOf, FALLS, type NetworkData, type Section, type Service, type System } from './types';

export interface CurrentNetwork {
  net: NetworkData; placed: PlacedNetwork; runs: Map<string, PlacedRun>;
  /** Each run with the elbow at its end, to be seen and picked as any element of the building. */
  elements: BuildingElement[]; shown: BuildingElement[];
  readonly meetings: Meeting[]; readonly faults: DrainFault[];
}

const NONE = emptyNetwork();
export const network = (): NetworkData => architecture().network ?? NONE;
export const commitNetwork = (next: NetworkData): void => { if (next !== network()) commitArchitecture({ network: next }); };

let held: { net: NetworkData; b: Building; value: CurrentNetwork } | null = null;
export function currentNetwork(): CurrentNetwork {
  void modelStore.designData;
  const net = network(), b = currentBuilding();
  if (held?.net !== net || held.b !== b) held = { net, b, value: read(net, b) };
  return held.value;
}

function read(net: NetworkData, b: Building): CurrentNetwork {
  const placed = placeNetwork(net, b.levels), elbows = new Map<string, Solid[]>();
  for (const f of placed.fittings) if (f.solids.length) elbows.set(f.runs[0]!, [...(elbows.get(f.runs[0]!) ?? []), ...f.solids]);
  const elements = placed.runs.map((r): BuildingElement => {
    const solids = [...r.solids, ...(elbows.get(r.run.id) ?? [])], k = boundsOf(solids);
    return { uid: r.run.id, source: 'architecture', ref: r.run.id, kind: 'run', mark: r.system.name, levelId: storeyAt(b.levels, (r.a[2] + r.b[2]) / 2), solids, volume: 0, box: k ? [...k.min, ...k.max] : null, typeName: r.system.name };
  });
  const hidden = new Set(placed.runs.filter((r) => r.system.hidden).map((r) => r.run.id));
  let met: { steel: SteelModel | null; list: Meeting[] } | undefined, drains: DrainFault[] | undefined;
  return {
    net, placed, runs: new Map(placed.runs.map((r) => [r.run.id, r])), elements, shown: elements.filter((e) => !hidden.has(e.uid)),
    get meetings() { const steel = net.runs.length ? currentSteel() : null; if (met?.steel !== steel) met = { steel, list: meetings(net, placed, b, steel) }; return met!.list; }, get faults() { return (drains ??= drainFaults(net, b.levels, placed)); },
  };
}

/** The level a height is over. */
export const storeyAt = (levels: readonly Level[], z: number): string => [...levels].reverse().find((l) => l.z <= z + 1e-6)?.id ?? levels[0]?.id ?? '';

/** How far under its floor a level still shows and takes hold of what runs there, which is where its drains are. */
export const UNDER_FLOOR = 0.7;
export function zoneOf(levels: readonly Level[], levelId: string): { z0: number; floor: number; z1: number } {
  const floor = levels.find((l) => l.id === levelId)?.z ?? 0;
  return { z0: floor - UNDER_FLOOR, floor, z1: levels.find((l) => l.z > floor + 1e-6)?.z ?? floor + 4 };
}

const USUAL: Record<Service, { size: Section; /** Over the floor; without it, it hangs under the slab that closes the storey. */ h?: number; fall?: number; insulation?: number }> = {
  cold: { size: { d: 0.025 }, h: 0.5 }, hot: { size: { d: 0.025 }, h: 0.6, insulation: 0.01 }, gas: { size: { d: 0.025 }, h: 0.3 }, fire: { size: { d: 0.063 } },
  waste: { size: { d: 0.11 }, h: -0.3, fall: 0.02 }, vent: { size: { d: 0.063 } }, rain: { size: { d: 0.11 }, h: -0.3, fall: 0.01 }, power: { size: { d: 0.025 } }, data: { size: { d: 0.02 } },
  supply: { size: { w: 0.4, h: 0.25 }, insulation: 0.025 }, return: { size: { w: 0.4, h: 0.25 } }, exhaust: { size: { d: 0.15 } },
};
/** The height a system is drawn at over a level until the person states another: near the floor, or hung just under the slab. */
export function usualHeight(s: System, levelId: string): number {
  const { h } = USUAL[s.service], b = currentBuilding(), up = zoneOf(b.levels, levelId);
  if (h !== undefined) return h;
  const under = Math.min(up.z1, ...b.elements.filter((e) => e.kind === 'slab' && e.box && Math.abs(e.box[5] - up.z1) < 0.3).map((e) => e.box![2]));
  return Math.floor((under - up.floor - extentOf(s.size, s.insulation ?? 0).h / 2 - 0.05) * 100 + 1e-6) / 100;
}
export function newSystem(service: Service, name: string): System { const { h: _h, ...usual } = USUAL[service]; return { id: newId('sy'), name, service, ...usual }; }

export function saveSystem(s: System): void { const net = network(); commitNetwork({ ...net, systems: net.systems.some((x) => x.id === s.id) ? net.systems.map((x) => (x.id === s.id ? s : x)) : [...net.systems, s] }); }
export const runsOf = (systemId: string): number => network().runs.filter((r) => r.systemId === systemId).length;
export function removeSystem(id: string): boolean { if (runsOf(id)) return false; const net = network(); commitNetwork({ ...net, systems: net.systems.filter((s) => s.id !== id) }); return true; }
export const fallsDown = (s: System): boolean => FALLS.has(s.service);

export function updateRuns(ids: ReadonlySet<string>, edit: { size?: Section | null; systemId?: string; raise?: number }): void {
  const net = network(); let next = net;
  if (edit.raise) next = moveRuns(next, ids, [0, 0, edit.raise]);
  if (edit.size !== undefined || edit.systemId) next = { ...next, runs: next.runs.map((r) => { if (!ids.has(r.id)) return r; const { size: _s, ...bare } = r, size = edit.size === undefined ? r.size : edit.size; return { ...bare, ...(edit.systemId ? { systemId: edit.systemId } : {}), ...(size ? { size } : {}) }; }) };
  commitNetwork(next);
}
