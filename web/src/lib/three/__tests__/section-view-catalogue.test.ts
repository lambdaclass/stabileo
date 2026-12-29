/**
 * Every catalogue profile is drawn in the sections view, from every family, the ones added later
 * included: as resolved by the engine, and from its own fields before the engine is up.
 */
import { describe, it, expect } from 'vitest';
import { ALL_PROFILES, FAMILY_LIST, PROFILE_FAMILIES, type ProfileFamily } from '../../data/steel-profiles';
import { toSectionFields } from '../../section/section-choice';
import { hasCanonicalGeometryExport } from '../../engine/wasm-solver';
import { expectDrawsItself, resolved, unresolved } from './section-view-helpers';

const d = hasCanonicalGeometryExport() ? describe : describe.skip;

function picked(name: string) {
  const fields = toSectionFields({ kind: 'standard', spec: { profileName: name, arrangement: 'single', gapMm: 0, rotationDeg: 0 } }, 0);
  expect(fields, `${name}: the catalogue does not resolve its own profile`).not.toBeNull();
  return fields!;
}

describe('the catalogue the sections view is checked against', () => {
  it('lists every family, so a family added to the catalogue is checked with the rest', () => {
    const listed = new Set(ALL_PROFILES.map((p) => p.family));
    for (const family of Object.keys(PROFILE_FAMILIES) as ProfileFamily[]) {
      if (PROFILE_FAMILIES[family].length === 0) continue;
      expect(listed.has(family), `${family} is not in ALL_PROFILES`).toBe(true);
      expect(FAMILY_LIST, `${family} is not in FAMILY_LIST`).toContain(family);
    }
  });
});

d('every catalogue profile in the sections view', () => {
  const families = [...new Set(ALL_PROFILES.map((p) => p.family))];
  it.each(families)('%s, resolved by the engine', (family) => {
    for (const p of ALL_PROFILES.filter((q) => q.family === family)) {
      const sec = resolved(picked(p.name));
      // The engine's outline has the fillets and tapers the published area includes; a family the
      // engine cannot resolve is drawn from its plates, without them.
      const tol = sec.canonical?.kind === 'geometry-backed' ? { area: 0.06, box: 0.01 } : { area: 0.12, box: 0.01 };
      expectDrawsItself(sec, `${family} ${p.name}`, tol);
    }
  });

  it.each(families)('%s, before the engine resolves it', (family) => {
    for (const p of ALL_PROFILES.filter((q) => q.family === family)) {
      expectDrawsItself(unresolved(picked(p.name)), `${family} ${p.name}`, { area: 0.12, box: 0.01 });
    }
  });
});
