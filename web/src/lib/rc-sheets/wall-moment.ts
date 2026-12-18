import { cirsoc201Engine, type SectionKernelConstructor } from '../engine/codes/argentina/cirsoc201-engine';
import type { Bar, Materials, Outline, PreparedSection } from '../engine/codes/argentina/cirsoc201-section';
import { canonicalExactJson } from '../provenance/exact-hash';
import { designMemo } from './design-memo';

// The demand sets the lifetime only. Recheck axial limits and utilization in the
// caller on every pass, and never retain a WASM section or an unavailable capacity.
type SectionMemo = ReturnType<typeof designMemo<Map<string, number>>>;
const capacities = new WeakMap<object, { kernel: SectionKernelConstructor; sections: SectionMemo }>();

export function wallMoment(
  demand: object | undefined, outline: Outline, bars: readonly Bar[], material: Materials,
  solve: PreparedSection['momentCapacityAtAxial'],
): (n: number, mx: number, my: number) => number | undefined {
  if (!demand) return (n, mx, my) => solve(n, mx, my)?.phiMn;
  const kernel = cirsoc201Engine('Section');
  let entry = capacities.get(demand);
  if (entry?.kernel !== kernel) {
    entry = { kernel, sections: designMemo<Map<string, number>>(8) };
    capacities.set(demand, entry);
  }
  const section = canonicalExactJson([outline, bars.map((b) => [b.x, b.y, b.area]), material]);
  const values = entry.sections(section, () => new Map());
  return (n, mx, my) => {
    if (!Number.isFinite(n) || !Number.isFinite(mx) || !Number.isFinite(my)) return solve(n, mx, my)?.phiMn;
    const key = canonicalExactJson([n, mx, my]);
    const hit = values.get(key);
    if (hit !== undefined) return hit;
    const phiMn = solve(n, mx, my)?.phiMn;
    if (phiMn !== undefined && Number.isFinite(phiMn) && phiMn > 1e-9) {
      if (values.size >= 256) values.clear();
      values.set(key, phiMn);
    }
    return phiMn;
  };
}
