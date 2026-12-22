import { cirsoc201Engine, type SectionKernelConstructor } from '../engine/codes/argentina/cirsoc201-engine';
import type { Bar, Materials, Outline, PreparedSection } from '../engine/codes/argentina/cirsoc201-section';
import { canonicalExactJson } from '../provenance/exact-hash';

// The demand sets the lifetime only. Recheck axial limits and utilization in the
// caller on every pass, and never retain a WASM section or an unavailable capacity.
type SectionMemo = Map<string, Map<string, number>>;
const capacities = new WeakMap<object, { kernel: SectionKernelConstructor; sections: SectionMemo }>();

export function wallMoment(
  demand: object | undefined, outline: Outline, bars: readonly Bar[], material: Materials,
  solve: PreparedSection['momentCapacityAtAxial'],
): (n: number, mx: number, my: number) => number | undefined {
  const compute = (n: number, mx: number, my: number) => solve(n, mx, my)?.phiMn;
  if (!demand) return compute;
  const kernel = cirsoc201Engine('Section');
  let entry = capacities.get(demand);
  if (entry?.kernel !== kernel) {
    entry = { kernel, sections: new Map() };
    capacities.set(demand, entry);
  }
  const section = canonicalExactJson([outline, bars.map((b) => [b.x, b.y, b.area]), material]);
  // Candidates and loads are scanned in the same order on each rebuild.
  // Keep the prefix when full so a long scan cannot evict all of its own hits.
  let values = entry.sections.get(section);
  if (!values) {
    if (entry.sections.size >= 8) return compute;
    values = new Map();
    entry.sections.set(section, values);
  }
  return (n, mx, my) => {
    if (!Number.isFinite(n) || !Number.isFinite(mx) || !Number.isFinite(my)) return compute(n, mx, my);
    const key = canonicalExactJson([n, mx, my]);
    const hit = values.get(key);
    if (hit !== undefined) return hit;
    const phiMn = compute(n, mx, my);
    if (values.size < 256 && phiMn !== undefined && Number.isFinite(phiMn) && phiMn > 1e-9) {
      values.set(key, phiMn);
    }
    return phiMn;
  };
}
