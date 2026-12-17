import { describe, expect, it } from 'vitest';
import { isGeometryBacked, resolveCanonicalSection } from '../../section/canonical';
import { ALL_PROFILES, type SteelProfile } from '../steel-profiles';
import { FAMILY_CLASSIFICATION } from '../section-catalog';
import { BASE_TOLERANCE as BASE, FAMILY_ALLOWANCE, NOMINAL_CEILING, PRINTED_AS_IS, printedPrecision, profileVerification, type CatalogueKey as Key } from '../catalogue-verification';

const KEYS: readonly Key[] = ['a', 'iy', 'iz'];

interface Measured { profile: SteelProfile; dev: Record<Key, number> }

function measure(): { measured: Measured[]; unresolved: string[] } {
  const measured: Measured[] = [], unresolved: string[] = [];
  for (const p of ALL_PROFILES) {
    if (FAMILY_CLASSIFICATION[p.family].fidelity === 'propertiesOnly') continue;
    const r = resolveCanonicalSection({ id: 1, name: p.name, a: p.a * 1e-4, iy: p.iy * 1e-8, iz: p.iz * 1e-8 } as never);
    if (!isGeometryBacked(r)) { unresolved.push(p.name); continue; }
    const got: Record<Key, number> = { a: r.properties.a * 1e4, iy: r.properties.iy * 1e8, iz: r.properties.iz * 1e8 };
    measured.push({ profile: p, dev: { a: (got.a - p.a) / p.a, iy: (got.iy - p.iy) / p.iy, iz: (got.iz - p.iz) / p.iz } });
  }
  return { measured, unresolved };
}

const { measured, unresolved } = measure();

describe('the catalogue against its own geometry', () => {
  it('draws every profile of a family that claims an outline', () => {
    expect(unresolved).toEqual([]);
    expect(measured.length).toBeGreaterThan(7000);
  });

  it('reproduces the printed area and inertias of every exact profile', () => {
    const off: string[] = [];
    for (const { profile: p, dev } of measured) {
      if (FAMILY_CLASSIFICATION[p.family].fidelity !== 'exact') continue;
      for (const k of KEYS) {
        const allowed = PRINTED_AS_IS[p.name]?.[k] ?? FAMILY_ALLOWANCE[p.family]?.[k] ?? BASE;
        if (Math.abs(dev[k]) > allowed + printedPrecision(p[k])) off.push(`${p.name} ${k} ${(dev[k] * 100).toFixed(2)} %`);
      }
    }
    expect(off).toEqual([]);
  });

  it('names only printed values that really are off, so a corrected one leaves the list', () => {
    const stale = Object.entries(PRINTED_AS_IS).flatMap(([name, keys]) => {
      const m = measured.find((x) => x.profile.name === name);
      if (!m) return [`${name}: not in the catalogue`];
      return Object.keys(keys).filter((k) => Math.abs(m.dev[k as Key]) <= BASE + printedPrecision(m.profile[k as Key])).map((k) => `${name} ${k}`);
    });
    expect(stale).toEqual([]);
  });

  it('keeps each nominal-dimension family inside the deviation it is known to have', () => {
    const off: string[] = [];
    for (const { profile: p, dev } of measured) {
      if (FAMILY_CLASSIFICATION[p.family].fidelity !== 'nominalDimensions') continue;
      const ceiling = NOMINAL_CEILING[p.family];
      if (ceiling === undefined) { off.push(`${p.family}: no ceiling recorded`); continue; }
      for (const k of KEYS) if (Math.abs(dev[k]) > ceiling) off.push(`${p.name} ${k} ${(dev[k] * 100).toFixed(2)} %`);
    }
    expect([...new Set(off)]).toEqual([]);
  });

  it('rates a profile verified only where its outline is checked here and agrees', () => {
    expect(profileVerification({ family: 'IPE', name: 'IPE 300' })).toBe('verified');
    expect(profileVerification({ family: 'GBI', name: 'I32c' })).toBe('partial');
    expect(profileVerification({ family: 'AISCW', name: 'AISC W36x135' })).toBe('partial');
    expect(profileVerification({ family: 'AISCL', name: 'AISC L4x4x1/2' })).toBe('toVerify');
  });

  it('reads the precision a table prints', () => {
    expect(printedPrecision(0.4)).toBeCloseTo(0.125, 12);
    expect(printedPrecision(3370)).toBeCloseTo(5 / 3370, 12);
    expect(printedPrecision(1148.4)).toBeCloseTo(0.05 / 1148.4, 12);
    expect(printedPrecision(0)).toBe(0);
    expect(printedPrecision(1e-7)).toBe(0);
  });
});
