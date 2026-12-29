/** Concentrated forces the project states on its tubes, checked by CIRSOC 302-2005, chapter 8, with the stress the analysis gives the tube there. */
import { modelStore } from './model.svelte';
import { activePerCombo3D, activeResultSet3D } from './active-results';
import { specialElements, statusOf } from './special-elements';
import { extractForcesAtStation } from '../engine/station-forces';
import { tubeLocalForceRows } from '../engine/design/connections/cirsoc302-local';
import type { CheckRow } from '../design-contract';
import type { TubeLoadEntry } from '../model/special-elements';

export interface TubeLoadCheck { entry: TubeLoadEntry; rows: CheckRow[]; status: CheckRow['status'] }

const lengthOf = (e: { nodeI: number; nodeJ: number }) => {
  const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
  return Math.hypot(b.x - a.x, (b.y ?? 0) - (a.y ?? 0), (b.z ?? 0) - (a.z ?? 0));
};

/** Largest compression stress at x over the active combinations, MPa; null without results. */
function compressionAt(elementId: number, x: number): number | null {
  const e = modelStore.elements.get(elementId)!, s = modelStore.sections.get(e.sectionId)!, L = lengthOf(e);
  if (!(s.a > 0) || !(s.iy! > 0) || !(s.iz > 0)) return null;
  let sets = [...activePerCombo3D().values()];
  const single = sets.length === 0 ? activeResultSet3D() : null;
  if (single) sets = [single];
  let f: number | null = null;
  for (const r of sets) {
    const ef = r.elementForces.find((q) => q.elementId === elementId);
    if (!ef) continue;
    const q = extractForcesAtStation(ef, L > 0 ? Math.min(1, Math.max(0, x / L)) : 0);
    const kPa = -q.n / s.a + (Math.abs(q.my) * (s.h ?? 0)) / 2 / s.iy! + (Math.abs(q.mz) * (s.b ?? s.h ?? 0)) / 2 / s.iz;
    f = Math.max(f ?? 0, kPa / 1000);
  }
  return f;
}

export function tubeLoadChecks(): TubeLoadCheck[] {
  return (specialElements().tubeLoads ?? []).map((entry) => {
    const e = modelStore.elements.get(entry.elementId), s = e ? modelStore.sections.get(e.sectionId) : undefined, shape = (s?.shape ?? '').toUpperCase();
    const f = e && s ? compressionAt(entry.elementId, entry.x) : null;
    if (!e || !s?.t || (shape !== 'RHS' && shape !== 'CHS') || f === null) {
      const rows: CheckRow[] = [{ code: 'cirsoc-302', edition: '2005', clause: '8', title: 'Force on a tube', titleKey: 'check.hssLocal.missing', formula: f === null && s ? 'solve the model' : 'a hollow section', inputs: [], ratio: null, status: 'notVerified' }];
      return { entry, rows, status: 'notVerified' };
    }
    const mat = modelStore.materials.get(e.materialId) as { fy?: number; e?: number } | undefined, b = (s.b ?? 0) * 1000, h = (s.h ?? 0) * 1000;
    if (!mat?.fy) {
      const rows: CheckRow[] = [{ code: 'cirsoc-302', edition: '2005', clause: '8', title: 'Force on a tube', titleKey: 'check.hssLocal.missing', formula: 'a steel with its yield stress', inputs: [], ratio: null, status: 'notVerified' }];
      return { entry, rows, status: 'notVerified' };
    }
    const rows = tubeLocalForceRows({
      kind: entry.kind, shape: shape === 'CHS' ? 'round' : 'rect', seamed: (s as { fabrication?: string }).fabrication !== 'rolled',
      tube: { t: s.t * 1000, Fy: mat.fy, ...(shape === 'CHS' ? { D: h || b } : entry.side ? { B: h, H: b } : { B: b, H: h }) },
      P: entry.P, t1: entry.t1, f, ...(mat.e ? { E: mat.e } : {}), ...(entry.b1 !== undefined ? { b1: entry.b1 } : {}), ...(entry.Fy1 ? { Fy1: entry.Fy1 } : {}), ...(entry.N ? { N: entry.N } : {}),
      ...(entry.opposed ? { opposed: true } : {}), ...(entry.walls ? { walls: entry.walls } : {}),
    });
    return { entry, rows, status: statusOf(rows) };
  });
}
