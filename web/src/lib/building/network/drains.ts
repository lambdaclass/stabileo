import { placeNetwork, type PlacedNetwork } from './solids';
import { FALLS, type NetworkData } from './types';
import type { Level } from '../../model/grid';

/** `flat`: a run falls less than its system asks. `sag`: a low point that is not the way out, where water stays. */
export interface DrainFault { kind: 'flat' | 'sag'; systemId: string; run?: string; joint?: string; fall?: number; asked?: number }

/** What would keep a system that runs by its own weight from emptying. */
export function drainFaults(net: NetworkData, levels: readonly Level[], placed: PlacedNetwork = placeNetwork(net, levels)): DrainFault[] {
  const out: DrainFault[] = [], mine = placed.runs.filter((r) => FALLS.has(r.system.service)), beside = new Map<string, string[]>();
  for (const r of mine) {
    const flat = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), drop = Math.abs(r.b[2] - r.a[2]), asked = r.system.fall ?? 0;
    if (flat > 1e-3 && drop / flat < asked - 1e-4) out.push({ kind: 'flat', systemId: r.system.id, run: r.run.id, fall: drop / flat, asked });
    for (const [p, q] of [[r.run.a, r.run.b], [r.run.b, r.run.a]] as const) beside.set(`${r.system.id}|${p}`, [...(beside.get(`${r.system.id}|${p}`) ?? []), q]);
  }
  const seen = new Set<string>();
  for (const key of beside.keys()) {
    if (seen.has(key)) continue;
    const systemId = key.slice(0, key.lastIndexOf('|')), group: string[] = [], next = [key.slice(key.lastIndexOf('|') + 1)];
    while (next.length) { const j = next.pop()!, k = `${systemId}|${j}`; if (seen.has(k)) continue; seen.add(k); group.push(j); next.push(...(beside.get(k) ?? [])); }
    const z = (j: string) => placed.at.get(j)![2], lowest = Math.min(...group.map(z));
    for (const j of group) if (z(j) > lowest + 1e-4 && beside.get(`${systemId}|${j}`)!.every((q) => z(q) > z(j) + 1e-6)) out.push({ kind: 'sag', systemId, joint: j });
  }
  return out;
}
