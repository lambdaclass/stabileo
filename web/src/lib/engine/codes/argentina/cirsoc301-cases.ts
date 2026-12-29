/** The distinct questions among many asked of the engine: each member's data once, each set of forces on it once, and where each one asked finds its answer. */
import type { SteelDesignParams } from './cirsoc301';
import type { EngineForces } from './cirsoc301-kernel';

type Forces = Omit<EngineForces, 'elementId'>;

export interface DistinctCases { members: object[]; forces: EngineForces[]; at: number[] }

export function distinctCases(
  asked: ReadonlyArray<{ params: SteelDesignParams; forces: Forces }>,
  member: (id: number, p: SteelDesignParams) => object,
  firstId = 0,
): DistinctCases {
  const byObject = new Map<SteelDesignParams, number>(), byData = new Map<string, number>(), byForces = new Map<string, number>();
  const members: object[] = [], forces: EngineForces[] = [];
  const at = asked.map(({ params, forces: f }) => {
    let id = byObject.get(params);
    if (id === undefined) {
      const data = JSON.stringify(member(0, params));
      id = byData.get(data);
      if (id === undefined) {
        id = firstId + members.length;
        members.push(member(id, params));
        byData.set(data, id);
      }
      byObject.set(params, id);
    }
    const key = `${id}|${f.Nu}|${f.Muz}|${f.Muy}|${f.Vu}|${f.Tu ?? 0}`;
    let k = byForces.get(key);
    if (k === undefined) {
      k = forces.length;
      forces.push({ elementId: id, Nu: f.Nu, Muz: f.Muz, Muy: f.Muy, Vu: f.Vu, ...(f.Tu ? { Tu: f.Tu } : {}) });
      byForces.set(key, k);
    }
    return k;
  });
  return { members, forces, at };
}
