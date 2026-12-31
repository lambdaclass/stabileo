import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { composedUnit } from '../unit-atoms';
import { readChoice, systemOf, UNIT_KINDS, UNIT_OPTIONS, UNIT_SYSTEMS, unitsOf } from '../unit-choice';
import { formatValue, fromDisplay, toDisplay, unitLabel, UNIT_QUANTITIES, type Quantity } from '../units';
import { fixedNumber, loadQuantity, plainQuantity } from '../unit-format';
import { typedValue, unitInputCommit, unitInputText } from '../unit-input';
import { anyChoice, EVERY_PAIR, keptIn, worth } from './reference-units';

const RUNS = { seed: 20261230, numRuns: 400 };
const AFFINE: ReadonlySet<Quantity> = new Set(['temperature']);
/** Tiny, huge, negative and zero, as a model can hold them: below 1e-300 a double keeps fewer digits, whatever is done to it. */
const values = () => fc.oneof(
  fc.constantFrom(0, 1e-12, -1e-12, 1e-6, 0.001, 1, -1, 1e6, 1e12, -1e12),
  fc.double({ min: -1e6, max: 1e6, noNaN: true }), fc.double({ min: -1e-3, max: 1e-3, noNaN: true }),
).map((v) => (Math.abs(v) < 1e-300 ? 0 : v));
const quantity = () => fc.constantFrom(...UNIT_QUANTITIES);

describe('a factor', () => {
  it('is what the published tables say, for every unit a menu offers', () => {
    for (const kind of UNIT_KINDS) {
      if (kind === 'temperature' || kind === 'speed') continue;
      for (const unit of UNIT_OPTIONS[kind]) {
        const [num, den] = composedUnit(unit)!.ratio;
        expect((num / den) * worth(unit), `${kind} in ${unit}`).toBeCloseTo(1, 13);
      }
    }
  });

  it('gives these figures, worked out by hand', () => {
    const kgfm = systemOf({ system: 'SI', force: 'kgf' }), us = 'Imperial' as const;
    expect(fromDisplay(250, 'distributedLoad', kgfm)).toBe(2.4516625);
    expect(fromDisplay(1, 'moment', us)).toBeCloseTo(1.3558179483314, 12);
    expect(fromDisplay(1, 'distributedLoad', us)).toBeCloseTo(14.593902937206, 11);
    expect(fromDisplay(36, 'stress', us)).toBeCloseTo(248.2112625540610, 10);
    expect(fromDisplay(150, 'density', us)).toBeCloseTo(23.563119576936927, 12);
    expect(fromDisplay(100, 'areaLoad', us)).toBeCloseTo(4.788025898033584, 13);
    expect(fromDisplay(210, 'stress', 'MKS')).toBeCloseTo(20.593965, 12);
    expect(toDisplay(12345.678, 'length', us)).toBeCloseTo(40504.1929133858, 8);
    expect(toDisplay(20, 'temperature', us)).toBe(68);
    expect(toDisplay(20, 'temperatureDelta', us)).toBe(36);
    expect(toDisplay(100, 'speed', systemOf({ system: 'SI', per: { speed: 'km/h' } }))).toBe(360);
  });

  it('takes a kilogram-force and never a kilogram: the menus offer no unit of mass', () => {
    for (const k of UNIT_KINDS) for (const u of UNIT_OPTIONS[k]) expect(u.split(/[/·]/), u).not.toContain('kg');
    expect(composedUnit('kg/m')).toBeNull();
    expect(composedUnit('t/m')).toBeNull();
  });
});

describe('any choice of units', () => {
  it('names a unit whose published worth is the factor it converts with', () => {
    fc.assert(fc.property(anyChoice(), quantity(), (c, q) => {
      if (q === 'rotation') return;
      const us = systemOf(c), slope = toDisplay(1, q, us) - toDisplay(0, q, us);
      expect(slope * worth(unitLabel(q, us)) / keptIn(q)).toBeCloseTo(1, 11);
    }), RUNS);
  });

  it('brings every value back to the one the model holds', () => {
    fc.assert(fc.property(anyChoice(), quantity(), values(), (c, q, v) => {
      const us = systemOf(c), back = fromDisplay(toDisplay(v, q, us), q, us);
      expect(Math.abs(back - v)).toBeLessThanOrEqual(AFFINE.has(q) ? 1e-13 * Math.max(64, Math.abs(v)) : 1e-15 * Math.abs(v));
    }), { ...RUNS, numRuns: 2000 });
  });

  it('keeps a force times a length a moment, over a length a line load, over an area a pressure', () => {
    fc.assert(fc.property(anyChoice(), fc.double({ min: 0.01, max: 1e4, noNaN: true }), fc.double({ min: 0.01, max: 1e3, noNaN: true }), (c, f, l) => {
      const us = systemOf(c);
      const inBase = (v: number, q: Quantity) => toDisplay(v, q, us) * worth(unitLabel(q, us));
      const F = inBase(f, 'force'), L = inBase(l, 'length');
      expect(inBase(f * l, 'moment') / (F * L)).toBeCloseTo(1, 11);
      expect(inBase(f / l, 'distributedLoad') / (F / L)).toBeCloseTo(1, 11);
      expect(inBase(f / l ** 2, 'areaLoad') / (F / L ** 2)).toBeCloseTo(1, 11);
      expect(inBase(f / l ** 2 / 1000, 'stress') / (F / L ** 2)).toBeCloseTo(1, 11);
    }), RUNS);
  });

  it('is read back from its own code, and an unknown code reads as what the model holds', () => {
    fc.assert(fc.property(anyChoice(), (c) => {
      const us = systemOf(c), own = unitsOf(us);
      for (const k of UNIT_KINDS) if (c.per?.[k]) expect(own[k]).toBe(c.per[k]);
      expect(systemOf(readChoice(JSON.parse(JSON.stringify(c)))!)).toBe(us);
      expect(UNIT_SYSTEMS).toContain(readChoice({ ...c, length: 'furlong', per: { force: 'stone' } })!.system);
    }), RUNS);
    for (const broken of ['custom:', 'custom:furlong;kN', 'custom:m;kN;kN', 'nonsense'] as never[]) for (const q of UNIT_QUANTITIES) {
      expect(toDisplay(7, q, broken)).toBe(toDisplay(7, q, 'SI'));
      expect(unitLabel(q, broken)).toBe(unitLabel(q, 'SI'));
    }
  });
});

describe('a unit stated by a file or a link', () => {
  it('that does not read with the powers it is written with is left out, and every magnitude still has its unit', () => {
    const stated: Record<string, string>[] = [{ sectionProps: 'm³/m²' }, { moment: 'kN·m³/m²' }, { sectionProps: 'kgf·m/kgf' }, { moment: 'm·kN' }, { force: 'MN·m·m·m·m·m·m/mm·mm·mm·mm·mm·mm' }];
    for (const per of stated) {
      const read = readChoice({ system: 'MKS', per })!;
      expect(read, JSON.stringify(per)).toEqual({ system: 'MKS' });
      const coded = `custom:${UNIT_KINDS.map((k) => per[k] ?? unitsOf('MKS')[k]).join(';')};${per.sectionProps ?? 'cm'}` as never;
      for (const q of UNIT_QUANTITIES) expect(toDisplay(7, q, coded), q).toBe(toDisplay(7, q, 'SI'));
    }
    for (const k of UNIT_KINDS) for (const u of UNIT_OPTIONS[k]) expect(readChoice({ system: 'SI', per: { [k]: u } })?.per?.[k], `${k} ${u}`).toBe(u);
  });
});

describe('a field', () => {
  it('opened and left alone commits nothing, and its own figure retyped is the value it held', () => {
    fc.assert(fc.property(anyChoice(), quantity(), values(), (c, q, v) => {
      if (AFFINE.has(q)) return;
      const us = systemOf(c), shown = unitInputText(v, q, us);
      expect(unitInputCommit(shown, v, q, us)).toBeNull();
      expect(typedValue(Number(shown), v, q, us)).toBe(v);
    }), { ...RUNS, numRuns: 1500 });
  });

  it('commits what is typed in its unit, to the last bit the unit allows', () => {
    fc.assert(fc.property(anyChoice(), fc.constantFrom<Quantity>('force', 'distributedLoad', 'areaLoad', 'moment', 'length'), fc.integer({ min: 1, max: 99999 }), (c, q, n) => {
      const us = systemOf(c), kept = unitInputCommit(String(n), n * 3 + 1, q, us);
      if (kept === null) return;
      expect(kept / (n * worth(unitLabel(q, us)))).toBeCloseTo(1, 12);
    }), RUNS);
  });
});

describe('a load that is there', () => {
  it('never reads 0 in any unit, with automatic decimals', () => {
    fc.assert(fc.property(anyChoice(), fc.constantFrom<Quantity>('force', 'distributedLoad', 'areaLoad', 'moment'), fc.double({ min: 1e-6, max: 1e6, noNaN: true }), fc.boolean(), (c, q, size, down) => {
      const us = systemOf(c), v = down ? -size : size;
      for (const text of [loadQuantity(v, q, 1, us), plainQuantity(v, q, 1, us)]) {
        const n = Number(text.split(' ')[0]);
        expect(n, text).not.toBe(0);
        expect(Math.sign(n)).toBe(Math.sign(v));
        expect(text.endsWith(` ${unitLabel(q, us)}`)).toBe(true);
      }
      expect(Number(formatValue(v, q, us))).not.toBe(0);
    }), RUNS);
  });

  it('and a zero one reads 0, never «-0» nor an exponent', () => {
    for (const us of EVERY_PAIR) for (const q of ['force', 'moment', 'distributedLoad', 'areaLoad'] as const) for (const zero of [0, -0]) {
      expect(Number(fixedNumber(zero, q, 2, us))).toBe(0);
      expect(fixedNumber(zero, q, 2, us)).not.toMatch(/-|e/);
      expect(formatValue(zero, q, us)).toBe('0');
    }
  });
});
