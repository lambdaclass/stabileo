import { describe, it, expect } from 'vitest';
import { UK_UB, UK_UC, UK_PFC } from '../uk-sections';
import { resolveCanonicalSection } from '../../section/canonical';
import { hasCanonicalGeometryExport } from '../../engine/wasm-solver';
import { ALL_PROFILES, PROFILE_FAMILIES, familyToShape, profileByName } from '../steel-profiles';
import { DESIGN_CODES, FAMILY_CLASSIFICATION } from '../section-catalog';
import type { Section } from '../../store/model.svelte';

const UK = [...UK_UB, ...UK_UC, ...UK_PFC];
const rel = (a: number, b: number) => Math.abs(a - b) / b;
const d = hasCanonicalGeometryExport() ? describe : describe.skip;

d('British UB, UC and PFC outlines', () => {
  for (const p of UK) {
    it(`${p.name}: the outline gives the producer's A, Iy and Iz`, () => {
      const r = resolveCanonicalSection({ id: 1, name: p.name, a: p.a * 1e-4, iz: p.iz * 1e-8 } as Section);
      expect(r.state).toBe('geometry-backed');
      if (r.state !== 'geometry-backed') return;
      expect(rel(r.properties.a * 1e4, p.a)).toBeLessThan(0.006);
      expect(rel(r.properties.iy * 1e8, p.iy)).toBeLessThan(0.006);
      expect(rel(r.properties.iz * 1e8, p.iz)).toBeLessThan(0.008);
    });
  }
});

describe('British section catalogue', () => {
  it('ships the full producer ranges', () => {
    expect([UK_UB.length, UK_UC.length, UK_PFC.length]).toEqual([131, 62, 16]);
    expect(PROFILE_FAMILIES.UKB).toBe(UK_UB);
    expect(PROFILE_FAMILIES.UKC).toBe(UK_UC);
    expect(PROFILE_FAMILIES.UKPFC).toBe(UK_PFC);
  });

  it('keeps the designation mass within the 20 mm root-radius rolls of A at 7850 kg/m³', () => {
    for (const p of UK) expect(rel(p.a * 0.785, p.weight), p.name).toBeLessThan(p.r === 20 ? 0.025 : 0.016);
  });

  it('gives every section the dimensions its outline needs and a torsion constant', () => {
    for (const p of UK) {
      for (const v of [p.h, p.b, p.tw, p.tf, p.r, p.j]) expect(v, p.name).toBeGreaterThan(0);
      expect(2 * p.tf!, p.name).toBeLessThan(p.h);
    }
  });

  it('every name is unique in the catalogue', () => {
    const names = ALL_PROFILES.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('finds a section written the British way', () => {
    expect(profileByName('UB 457x191x67')?.name).toBe('UKB 457x191x67');
    expect(profileByName('457 x 191 x 67 UB')?.name).toBe('UKB 457x191x67');
    expect(profileByName('305×305×97 UC')?.name).toBe('UKC 305x305x97');
    expect(profileByName('PFC 150x75x18')?.name).toBe('UKPFC 150x75x18');
    expect(profileByName('UKPFC 430x100x64')?.name).toBe('UKPFC 430x100x64');
    expect(profileByName('UB 457x191x66')).toBeNull();
  });

  it('classifies the families under BS EN 10365 and offers them with Eurocode 3', () => {
    for (const f of ['UKB', 'UKC', 'UKPFC'] as const) {
      expect(FAMILY_CLASSIFICATION[f]).toMatchObject({ standard: 'BS EN 10365', country: 'GB', fidelity: 'exact' });
      expect(DESIGN_CODES.find((c) => c.id === 'eurocode-3')!.families).toContain(f);
    }
    expect([familyToShape('UKB'), familyToShape('UKC'), familyToShape('UKPFC')]).toEqual(['I', 'H', 'U']);
  });
});
