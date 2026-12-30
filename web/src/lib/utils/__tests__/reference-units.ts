/**
 * What one of each unit is worth, copied from published tables and not from the app's own factors:
 * NIST SP 811 (2008), appendix B, for the pound-force, inch, foot, psi, psf and mph, and the
 * definition of standard gravity (3rd CGPM, 1901) for the kilogram-force. In kN and metres, and
 * MPa where the model keeps stresses.
 */
import fc from 'fast-check';
import { chosenUnits, systemOf, UNIT_KINDS, UNIT_OPTIONS, UNIT_SYSTEMS, type UnitChoice, type UnitSystem } from '../unit-choice';
import type { Quantity } from '../units';

const ONE: Record<string, number> = {
  mm: 1e-3, cm: 1e-2, m: 1, in: 0.0254, ft: 0.3048,
  N: 1e-3, kN: 1, MN: 1e3, kgf: 9.80665e-3, tf: 9.80665, lbf: 4.4482216152605e-3, kip: 4.4482216152605, rad: 1,
};
/** Units with a name of their own, in kN and m. */
const NAMED: Record<string, number> = {
  kPa: 1, MPa: 1e3, psi: 6.894757293168361, ksi: 6894.757293168361, psf: 0.04788025898033584, ksf: 47.88025898033584, pcf: 0.15708746384624618,
  'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, '°C': 1, '°F': 5 / 9,
};
const POWER: Record<string, number> = { '²': 2, '³': 3, '⁴': 4, '⁶': 6 };

/** One of `label`, in kN and metres. */
export function worth(label: string): number {
  if (Object.hasOwn(NAMED, label)) return NAMED[label]!;
  const [top, ...under] = label.split('/');
  const product = (part: string) => part.split('·').reduce((acc, token) => {
    const p = POWER[token.slice(-1)] ?? 1, one = ONE[p > 1 ? token.slice(0, -1) : token];
    if (one === undefined) throw new Error(`no published value for «${token}» in «${label}»`);
    return acc * one ** p;
  }, 1);
  return under.reduce((acc, part) => acc / product(part), product(top!));
}

/** What the model keeps a quantity in, in kN and metres: MPa for stresses, the base units for the rest. */
export const keptIn = (q: Quantity): number => (q === 'stress' ? 1e3 : 1);

/** Any choice a person can make: a quick system, a length, a force, and any magnitude on its own. */
export const anyChoice = (): fc.Arbitrary<UnitChoice> => fc.record({
  system: fc.constantFrom(...UNIT_SYSTEMS),
  length: fc.option(fc.constantFrom(...UNIT_OPTIONS.length), { nil: undefined }),
  force: fc.option(fc.constantFrom(...UNIT_OPTIONS.force), { nil: undefined }),
  per: fc.record(Object.fromEntries(UNIT_KINDS.map((k) => [k, fc.option(fc.constantFrom(...UNIT_OPTIONS[k]), { nil: undefined, freq: 2 })])) as never),
}).map(({ system, length, force, per }) => {
  const own = Object.fromEntries(Object.entries(per as Record<string, string | undefined>).filter(([, v]) => v !== undefined));
  return { system, ...(length ? { length } : {}), ...(force ? { force } : {}), ...(Object.keys(own).length ? { per: own } : {}) } as UnitChoice;
});

/** Every pair of length and force, and the four quick systems: a set small enough to go through whole. */
export const EVERY_PAIR: ReadonlyArray<UnitSystem> = [...new Set([
  ...UNIT_SYSTEMS, ...UNIT_OPTIONS.length.flatMap((length) => UNIT_OPTIONS.force.map((force) => systemOf({ system: 'SI', length, force } as UnitChoice))),
])];
/** A handful that between them change every magnitude: the other quick systems, five pairs, and one with magnitudes of its own. */
export const OTHER_CHOICES: readonly UnitChoice[] = [
  { system: 'SImm' }, { system: 'MKS' }, { system: 'Imperial' }, { system: 'SI', force: 'kgf' }, { system: 'SI', length: 'cm', force: 'N' }, { system: 'SI', length: 'in', force: 'lbf' },
  { system: 'SI', length: 'ft', force: 'kN' }, { system: 'MKS', per: { areaLoad: 'psf', stress: 'psi', springK: 'kN/mm', temperature: '°F', density: 'kgf/m³' } },
];
export const labelsOf = (c: UnitChoice): Record<string, string> => chosenUnits(c) as unknown as Record<string, string>;

/** The number a cell of a report or a sheet reads, or null. */
export const cellNumber = (s: unknown): number | null => {
  if (typeof s === 'number') return s;
  const text = String(s ?? '').trim();
  return /^[-+]?\d+(\.\d+)?(e[-+]?\d+)?$/i.test(text) ? Number(text) : null;
};
/** Half of the last figure a text is written to. */
export const resolution = (s: unknown): number => {
  const text = String(s ?? '').trim().toLowerCase(), [m, e] = text.split('e');
  return 0.5 * 10 ** (Number(e ?? 0) - (m!.split('.')[1]?.length ?? 0));
};
