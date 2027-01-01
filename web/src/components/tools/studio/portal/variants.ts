import type { Section } from '../kit/catalog';
import type { Engine } from '../kit/engine.svelte';
import { pickPortal, portalBuckling, solvePortal } from './solve';
import { settle, type PortalState } from './state';

export type Variant = { key: 'fixed' | 'pinned' | 'ridge' | 'flat'; patch: Partial<PortalState>; /** The lightest profile that would hold; null when none does. */ section: Section | null; /** Steel of the whole frame, kg. */ mass: number };

export const lengthOf = (s: Pick<PortalState, 'span' | 'height' | 'rise'>) => 2 * s.height + 2 * Math.hypot(s.span / 2, s.rise);

/** The same frame with its other bases, and with the other roof. */
export function* variantsOf(engine: Engine, s: PortalState, sections: readonly Section[]): Generator<void, Variant[]> {
  const by = sections[0], patches: Pick<Variant, 'key' | 'patch'>[] = [
    s.bases === 'pinned' ? { key: 'fixed', patch: { bases: 'fixed' } } : { key: 'pinned', patch: { bases: 'pinned' } },
    s.rise > 0 ? { key: 'flat', patch: { rise: 0 } } : { key: 'ridge', patch: { rise: Number((0.15 * s.span).toFixed(2)) } },
  ];
  const out: Variant[] = [];
  for (const { key, patch } of patches) {
    const other = settle({ ...s, ...patch }), section = pickPortal(engine, other, solvePortal(engine, other, by), portalBuckling(engine, other, by), by, sections);
    out.push({ key, patch, section, mass: section ? section.mass * lengthOf(other) : Infinity });
    yield;
  }
  return out;
}
