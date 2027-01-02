import { saySection } from './look';
import type { FittingKind, PlacedNetwork } from './solids';
import type { System } from './types';

export interface RunRow { key: string; system: System; size: string; length: number; runs: string[] }
export interface FittingRow { key: string; system: System; kind: FittingKind; /** An elbow's turn, in degrees. */ turn?: number; size: string; count: number; runs: string[] }

/** What a network is bought by: metres of each size, and its fittings. Lengths go from point to point, through the fittings. */
export function networkTally(placed: PlacedNetwork, keep: (runId: string) => boolean = () => true): { runs: RunRow[]; fittings: FittingRow[] } {
  const runs = new Map<string, RunRow>(), fittings = new Map<string, FittingRow>(), systems = new Map(placed.runs.map((r) => [r.system.id, r.system]));
  for (const r of placed.runs) {
    if (!keep(r.run.id)) continue;
    const size = saySection(r.size), key = `${r.system.id}|${size}`, row = runs.get(key) ?? { key, system: r.system, size, length: 0, runs: [] };
    row.length += r.length; row.runs.push(r.run.id); runs.set(key, row);
  }
  for (const f of placed.fittings) {
    if (f.kind === 'end' || f.kind === 'straight' || !f.runs.some(keep)) continue;
    const size = saySection(f.size), turn = f.turn === undefined ? undefined : Math.round(f.turn), key = [f.systemId, f.kind, turn ?? '', size].join('|'), row = fittings.get(key) ?? { key, system: systems.get(f.systemId)!, kind: f.kind, ...(turn === undefined ? {} : { turn }), size, count: 0, runs: [] };
    row.count++; row.runs.push(...f.runs); fittings.set(key, row);
  }
  const by = (a: { system: System; size: string }, b: { system: System; size: string }) => a.system.name.localeCompare(b.system.name) || a.size.localeCompare(b.size, undefined, { numeric: true });
  return { runs: [...runs.values()].sort(by), fittings: [...fittings.values()].sort((a, b) => by(a, b) || a.kind.localeCompare(b.kind) || (a.turn ?? 0) - (b.turn ?? 0)) };
}
