import { barArea } from '../../../../lib/rc-sheets/bars';

/** Steel, kg/m³. */
const STEEL = 7850;
/** What a square metre of formwork costs, in cubic metres of concrete. */
export const FORMWORK = 0.25;

export type Bill = { concrete: number; formwork: number; steel: number };

/** The kilograms of `length` metres of a bar of `dia` mm. */
export const barMass = (dia: number, length: number) => barArea(dia) * 1e-4 * length * STEEL;

/** A tie around a b × h section with `cover`, closed with two hooks of ten diameters, and its inner legs, kg. */
export const tieMass = (b: number, h: number, cover: number, dia: number, inner: { along: number; across: number } = { along: 0, across: 0 }) => {
  const w = b - 2 * cover, d = h - 2 * cover, hook = 20 * dia / 1000;
  return barMass(dia, 2 * (w + d) + hook + inner.along * (d + hook) + inner.across * (w + hook));
};

/** The bill in cubic metres of concrete, with `parity` kilograms of steel worth one. */
export const costOf = (bill: Bill, parity: number) => bill.concrete + FORMWORK * bill.formwork + bill.steel / parity;

export const PARITY = 100;
