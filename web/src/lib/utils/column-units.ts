/**
 * How a column built in SI is shown in another system: the unit its heading names, the figure
 * converted, and the decimals that keep what the SI ones resolved. Tables, reports and workbooks
 * take both from the same entry, so none says one unit and holds the other.
 *
 * Pure.
 */
import { toDisplay, unitLabel, type Quantity, type UnitSystem } from './units';
import { extraDecimals, shellUnitIn, smallDisplacement, toShellIn } from './unit-format';

/** What a table holds, where its unit alone does not say it: «kN/m²» is a load, and a shell's stress. */
export interface ColumnOf { shell?: boolean; displacement?: boolean }

export interface ColumnUnit {
  unit: string;
  to: (v: number) => number;
  /** Decimals to add to keep what the SI ones resolved. */
  more: number;
}

const SECTION_DIMS = /^(b|h|tw|tf|t|e|thickness)$/i;
const PLAIN: Record<string, Quantity> = {
  kN: 'force', 'kN·m': 'moment', 'kN/m²': 'areaLoad', 'kN/m³': 'density', MPa: 'stress', 'm⁴': 'inertia', 'kN·m/rad': 'springKr', '°C': 'temperatureDelta',
};

/** The quantity of a column in `token`, given its key and what its table holds. */
function quantityOf(token: string, key: string, of: ColumnOf): Quantity | null {
  if (token === 'kN/m') return /^k[xyz]$/i.test(key) ? 'springK' : 'distributedLoad';
  if (token === 'm') return of.displacement || /^(d[xyz]|sag)$/.test(key) ? 'displacement' : SECTION_DIMS.test(key) ? 'sectionDim' : 'length';
  if (token === 'm²') return /area/i.test(key) ? 'planArea' : 'area';
  return Object.hasOwn(PLAIN, token) ? PLAIN[token]! : null;
}

/** How a column in `token` is shown in `us`; null where nothing changes. */
export function columnUnit(token: string, key: string, us: UnitSystem, of: ColumnOf = {}): ColumnUnit | null {
  if (us === 'SI') return null;
  const shell = (q: 'stress' | 'moment' | 'shear'): ColumnUnit => ({ unit: shellUnitIn(q, us), to: (v) => toShellIn(v, q, us), more: Math.max(0, Math.round(-Math.log10(toShellIn(1, q, us)))) });
  if (token === 'kN·m/m') return shell('moment');
  if (of.shell && token === 'kN/m²') return shell('stress');
  if (of.shell && token === 'kN/m') return shell('shear');
  if (token === 'kN/m²' && /modulus/i.test(key)) return { unit: unitLabel('stress', us), to: (v) => toDisplay(v / 1000, 'stress', us), more: 3 };
  if (token === 'mm') { const s = smallDisplacement(us); return { unit: s.unit, to: (v) => (v / 1000) * s.factor, more: s.extra }; }
  if (token === 'm³') { const ft = unitLabel('planArea', us) === 'ft²'; return ft ? { unit: 'ft³', to: (v) => v * toDisplay(1, 'planArea', us) ** 1.5, more: 0 } : null; }
  const q = quantityOf(token, key, of);
  return q && { unit: unitLabel(q, us), to: (v) => toDisplay(v, q, us), more: extraDecimals(q, us) };
}

export interface ColumnReader {
  /** The unit a heading names. */
  unit: (token: string, key?: string, of?: ColumnOf) => string;
  /** The figure under it: `plain` writes it in SI, with `si` decimals. */
  text: (v: number, token: string, si: number, plain: (v: number) => string, key?: string, of?: ColumnOf) => string;
  /** A sentence that names SI units for figures given apart, with the ones they are shown in. */
  said: (raw: string, key?: string, of?: ColumnOf) => string;
}

const UNIT_TOKENS = /kN·m\/m|kN·m|kN\/m²|kN\/m³|kN\/m|kN|MPa|m²|m³/g;

/** A figure ten times finer than SI's needs none of the zeros after its point, and three figures are kept while SI's own decimals allow them. */
function sized(v: number, c: ColumnUnit, si: number): string {
  const x = c.to(v), ratio = Math.abs(c.to(1));
  if (!Number.isFinite(x)) return '—';
  if (Math.abs(v) < 1e-10) return '0';
  const coarse = Math.max(0, si - Math.round(Math.log10(ratio))), figures = 2 - Math.floor(Math.log10(Math.abs(x)));
  const d = Math.min(20, ratio > 1 ? Math.max(coarse, Math.min(si, figures)) : si + c.more);
  const s = x.toFixed(d);
  if (Number(s) === 0) return x.toExponential(2);
  return ratio >= 10 ? String(Number(s)) : s;
}

/** The columns of a document in `us`, with the decimals the project fixes for a quantity. */
export function columnReader(us: UnitSystem = 'SI', decimals: Partial<Record<Quantity, number>> = {}): ColumnReader {
  const unit = (token: string, key = '', of: ColumnOf = {}) => columnUnit(token, key, us, of)?.unit ?? token;
  return {
    unit,
    text(v, token, si, plain, key = '', of = {}) {
      const c = columnUnit(token, key, us, of), q = of.shell ? null : quantityOf(token, key, of);
      const own = q && (c?.unit ?? token) === unitLabel(q, us) ? decimals[q] : undefined;
      if (own !== undefined && Number.isFinite(v)) { const s = (c ? c.to(v) : v).toFixed(own); return Number(s) === 0 ? (0).toFixed(own) : s; }
      return c ? sized(v, c, si) : plain(v);
    },
    said: (raw, key = '', of = {}) => (us === 'SI' ? raw : raw.replace(UNIT_TOKENS, (token) => unit(token, key, of))),
  };
}
