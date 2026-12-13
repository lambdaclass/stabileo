import { describe, expect, it } from 'vitest';
import { isGeometryBacked, resolveCanonicalSection } from '../../section/canonical';
import { ALL_PROFILES, type SteelProfile } from '../steel-profiles';
import { FAMILY_CLASSIFICATION } from '../section-catalog';

type Key = 'a' | 'iy' | 'iz';
const KEYS: readonly Key[] = ['a', 'iy', 'iz'];

function printedPrecision(v: number): number {
  const text = String(v);
  if (text.includes('.')) return (0.5 * 10 ** -text.split('.')[1]!.length) / Math.abs(v);
  let n = Math.round(Math.abs(v)), zeros = 0;
  while (n > 0 && n % 10 === 0) { n /= 10; zeros++; }
  return (0.5 * 10 ** zeros) / Math.abs(v);
}

const BASE = 0.01;

const FAMILY_ALLOWANCE: Partial<Record<SteelProfile['family'], Partial<Record<Key, number>>>> = {
  // IS 808:1989 computes its angles for a toe it leaves "reasonably square" (is-sections.ts).
  ISA: { a: 0.03, iy: 0.043, iz: 0.043 },
  // IRAM-IAS U 500-558 prints areas to three figures on 1–3 cm² legs, and its radii sit in merged cells (iram-angles.ts).
  L: { a: 0.021 },
  // IRAM-IAS U 500-561 likewise; the inertias were integrated with a toe the table does not give (iram-tees.ts).
  T: { a: 0.019, iy: 0.019, iz: 0.019 },
};

const PRINTED_AS_IS: Readonly<Record<string, Partial<Record<Key, number>>>> = {
  // GB/T 706: the b and c I-beams' weak-axis inertia steps by a constant (gb-sections.ts).
  I25b: { iz: 0.04 }, I28b: { iz: 0.042 }, I32b: { iz: 0.038 }, I32c: { iz: 0.065 },
  I56b: { iz: 0.046 }, I56c: { iz: 0.05 }, I63b: { iz: 0.024 }, I63c: { iz: 0.042 },
  // GB/T 706: [25b and [25c strong axis, [28c and [32c weak axis (gb-sections.ts).
  '[25b': { iy: 0.027 }, '[25c': { iy: 0.053 }, '[28c': { iz: 0.016 }, '[32c': { iz: 0.026 },
  // IS 808, 1989 and 2021 alike (is-sections.ts).
  'ISLB 250': { iz: 0.035 }, 'ISLB 275': { iz: 0.034 }, 'ISLB 300': { iz: 0.035 }, 'ISLB 325': { iz: 0.037 },
  'ISLB 350': { iz: 0.02 }, 'ISSC 250': { iz: 0.017 },
};

const NOMINAL_CEILING: Partial<Record<SteelProfile['family'], number>> = {
  W: 0.056, C: 0.048, AISCPIPE: 0.035, AISCHP: 0.03, M: 0.022, AISCWT: 0.017, AISCW: 0.015, HP: 0.014,
};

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

  it('reads the precision a table prints', () => {
    expect(printedPrecision(0.4)).toBeCloseTo(0.125, 12);
    expect(printedPrecision(3370)).toBeCloseTo(5 / 3370, 12);
    expect(printedPrecision(1148.4)).toBeCloseTo(0.05 / 1148.4, 12);
  });
});
