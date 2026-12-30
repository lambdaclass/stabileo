import type { CanonicalGeometry } from '../engine/wasm-solver';
import { buildSectionOutline } from '../engine/generators/section-outline';
import { canCompose, resolveProfile } from '../engine/generators/profile-resolve';
import { isBuiltUpArrangement } from './profile-spec';

/**
 * The outline of a section made of catalogue profiles, about its centroid and in its own unrotated
 * axes. Undefined when the catalogue has no outline for the profile but the assembly is centred on
 * its bounding rectangle; null when it is not, or the profile is unknown.
 */
export function composedGeometry(c: { profileName: string; arrangement: string; gapMm: number }): CanonicalGeometry | null | undefined {
  if (!isBuiltUpArrangement(c.arrangement)) return null;
  const o = buildSectionOutline({ profileName: c.profileName, arrangement: c.arrangement, gapMm: c.gapMm, rotationDeg: 0 });
  if (o.unavailable === 'noGeometry') {
    const part = resolveProfile(c.profileName);
    return part && !canCompose(part, c.arrangement) ? undefined : null;
  }
  if (o.unavailable) return null;
  return { version: 1, polygons: o.polygons.map((p) => ({ ...p, materialId: 0 })), source: { kind: 'custom' }, arcSegments: 0, rotation: 0 };
}
