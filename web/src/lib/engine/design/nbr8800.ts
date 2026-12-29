/**
 * ABNT NBR 8800:2008, which takes AISC 360-05's member provisions with resistance coefficients
 * γa1 = 1.10 (yielding, buckling) and γa2 = 1.35 (rupture) in place of φ (Tabela 3), read through
 * the member checker's AISC 360-22 branch:
 * - where the two write the same nominal strength (χ of 5.3.3, FLT of Tabela G.1 for doubly
 *   symmetric I and channels, round tubes, 5.5.1.2) the AISC ratio is rescaled by φ·γa;
 * - where they differ on what the checker's inputs carry, the NBR strength is computed: the cap
 *   MRd ≤ 1.50·W·fy/γa1 of 5.4.2.2, the weak axis of I and channel sections, and the web shear of
 *   5.4.3.1 (kv = 5.0, λp = 1.10·√(kv·E/fy), λr = 1.37·√(kv·E/fy), Vpl = 0.60·d·tw·fy);
 * - the rest is held: compression with slender elements (Q of Annex F), slender webs (Annex H),
 *   and the shapes NBR 8800 writes otherwise. Non-compact and slender flanges take FLM of Tabela G.1, note 6.
 * Tension takes the larger of φt·γa1 and φt·γa2, not knowing which of yielding or rupture governed.
 */
import type { CheckRow } from '../../design-contract';
import { msg } from '../../codes/message';
import { statusOfRatio } from '../../design-contract/status';
import type { SteelDesignParams, SteelVerification } from '../codes/argentina/cirsoc301';

export const NBR8800_CODE = 'nbr-8800';
export const NBR8800_EDITION = '2008';
export const GAMMA_A1 = 1.1;
export const GAMMA_A2 = 1.35;

const YIELD = 0.9 * GAMMA_A1;
const TENSION = Math.max(0.9 * GAMMA_A1, 0.75 * GAMMA_A2);

const CLAUSE = { tension: '5.2.2', compression: '5.3.2', flexure: '5.4.2', shear: '5.4.3', interaction: '5.5.1.2', slenderCompression: '5.3.4', slenderTension: '5.2.8' } as const;

type Reading = { factor: number; capacity?: number; clause: string } | { held: string; clause: string };

const isI = (p: SteelDesignParams) => (p.shape ?? 'I') === 'I' || p.shape === 'H';
const isChannel = (p: SteelDesignParams) => p.shape === 'U';
const isBox = (p: SteelDesignParams) => p.shape === 'box' || p.shape === 'RHS';
const root = (p: SteelDesignParams) => Math.sqrt(p.E / p.Fy);

/** 5.4.3.1: VRd of an I or channel web in kN, kv = 5.0 with no stiffeners. */
export function webShearRd(p: SteelDesignParams): number {
  const hw = p.hw ?? p.h - 2 * p.tf;
  const lambda = hw / p.tw;
  const lp = 1.1 * Math.sqrt(5 * p.E / p.Fy), lr = 1.37 * Math.sqrt(5 * p.E / p.Fy);
  const vpl = 0.6 * p.h * p.tw * p.Fy * 1000;
  const k = lambda <= lp ? 1 : lambda <= lr ? lp / lambda : 1.24 * (lp / lambda) ** 2;
  return k * vpl / GAMMA_A1;
}

/** FLM of Tabela G.1 (σr = 0.30·fy; note 6 for rolled and welded shapes), nominal, kN·m. */
export function flangeBucklingMn(p: SteelDesignParams, z: number, w: number): number {
  const lambda = isChannel(p) ? p.b / p.tf : p.b / (2 * p.tf);
  const kc = p.builtUp ? Math.min(0.76, Math.max(0.35, 4 / Math.sqrt((p.hw ?? p.h - 2 * p.tf) / p.tw))) : 1;
  const [limit, critical] = p.builtUp ? [0.95, 0.9 * kc] : [0.83, 0.69];
  const lp = 0.38 * root(p), lr = limit * Math.sqrt(p.E * kc / (0.7 * p.Fy));
  const mpl = z * p.Fy * 1000, mr = 0.7 * w * p.Fy * 1000;
  if (lambda <= lp + 1e-9) return mpl;
  return lambda <= lr ? mpl - (mpl - mr) * (lambda - lp) / (lr - lp) : critical * p.E * 1000 * w / lambda ** 2;
}

/** Tabela G.1 for the weak axis of an I or a channel: FLM with the cap 1.50·W·fy, over γa1, kN·m; null with moduli it cannot read. An I without its moduli takes them from its plates, the root fillets left out. */
export function weakAxisRd(p: SteelDesignParams): number | null {
  const plates = isI(p) ? { zy: 2 * p.tf * p.b * p.b / 4 + (p.h - 2 * p.tf) * p.tw * p.tw / 4, sy: p.Iy / (p.b / 2) } : null;
  const zy = p.Zy ?? plates?.zy, sy = p.Sy ?? plates?.sy;
  if (!(zy !== undefined && sy !== undefined && Number.isFinite(zy) && Number.isFinite(sy) && zy > 0 && sy > 0)) return null;
  return Math.min(flangeBucklingMn(p, zy, sy), 1.5 * sy * p.Fy * 1000) / GAMMA_A1;
}

/** Tabela G.1 for a rectangular tube bent about `axis`: the walls across the bending axis are its flanges, those along it its webs. */
function boxCompact(p: SteelDesignParams, axis: 'strong' | 'weak'): boolean {
  const across = (p.b - 3 * p.tf) / p.tf, along = (p.h - 3 * p.tw) / p.tw;
  const [flange, web] = axis === 'strong' ? [across, along] : [along, across];
  return flange <= 1.12 * root(p) + 1e-9 && web <= 2.42 * root(p) + 1e-9;
}

function flexure(clause: string, p: SteelDesignParams | undefined, axis: 'strong' | 'weak', aiscCapacity: number): Reading {
  if (axis === 'weak' && clause === 'F6' && p && (isI(p) || isChannel(p)) && aiscCapacity > 0) {
    const rd = weakAxisRd(p);
    return rd ? { factor: aiscCapacity / rd, capacity: rd, clause: CLAUSE.flexure } : { held: clause, clause: CLAUSE.flexure };
  }
  if (axis === 'strong' && (clause === 'F2' || clause === 'F3') && p) {
    const plates = isI(p) || isChannel(p) ? { zx: p.b * p.tf * (p.h - p.tf) + p.tw * (p.h - 2 * p.tf) ** 2 / 4, sx: p.Iz / (p.h / 2) } : null;
    const zx = p.Zx ?? plates?.zx, sx = p.Sx ?? plates?.sx;
    if (zx !== undefined && sx !== undefined && Number.isFinite(zx) && Number.isFinite(sx) && zx > 0 && sx > 0) {
      if (clause === 'F2') return { factor: YIELD * Math.max(1, zx / (1.5 * sx)), clause: CLAUSE.flexure };
      if ((isI(p) || isChannel(p)) && aiscCapacity > 0) {
        const rd = Math.min(aiscCapacity / 0.9, flangeBucklingMn(p, zx, sx), 1.5 * sx * p.Fy * 1000) / GAMMA_A1;
        return { factor: aiscCapacity / rd, capacity: rd, clause: CLAUSE.flexure };
      }
    }
  }
  if (clause === 'F8') return { factor: YIELD, clause: CLAUSE.flexure };
  if (clause === 'F7' && p && isBox(p) && boxCompact(p, axis)) return { factor: YIELD, clause: CLAUSE.flexure };
  return { held: clause, clause: CLAUSE.flexure };
}

function shear(clause: string, p: SteelDesignParams | undefined, aiscCapacity: number): Reading {
  if (clause === 'G6') return { factor: YIELD, clause: CLAUSE.shear };
  if (p && (isI(p) || isChannel(p)) && clause.startsWith('G2') && aiscCapacity > 0) {
    const rd = webShearRd(p);
    return { factor: aiscCapacity / rd, capacity: rd, clause: CLAUSE.shear };
  }
  return { held: clause, clause: CLAUSE.shear };
}

const READERS: Readonly<Record<string, (r: CheckRow, clause: string, p: SteelDesignParams | undefined) => Reading>> = {
  'steelSheet.check.tension': () => ({ factor: TENSION, clause: CLAUSE.tension }),
  'steelSheet.check.compression': (_r, clause) => (clause === 'E3' || clause === 'E4' ? { factor: YIELD, clause: CLAUSE.compression } : { held: clause, clause: CLAUSE.compression }),
  'steelSheet.check.flexureStrong': (r, clause, p) => flexure(clause, p, 'strong', r.capacity ?? 0),
  'steelSheet.check.flexureWeak': (r, clause, p) => flexure(clause, p, 'weak', r.capacity ?? 0),
  'steelSheet.check.shear': (r, clause, p) => shear(clause, p, r.capacity ?? 0),
  'steelSheet.check.slenderness': (_r, clause) => ({ factor: 1, clause: clause === 'D.1' ? CLAUSE.slenderTension : CLAUSE.slenderCompression }),
};

/** A row of a kind with no reader is held under its own clause. */
function readingAt(r: CheckRow, p: SteelDesignParams | undefined): Reading {
  const clause = r.clause ?? '';
  const read = r.titleKey ? READERS[r.titleKey] : undefined;
  return read ? read(r, clause, p) : { held: clause, clause };
}

/** A row read under each of the verification's inputs, the readings of an undeclared datum: held under any, else the largest factor and the least capacity. */
function reading(r: CheckRow, ps: readonly SteelDesignParams[]): Reading {
  const all = ps.length ? ps.map((p) => readingAt(r, p)) : [readingAt(r, undefined)];
  const held = all.find((x) => 'held' in x);
  if (held) return held;
  const read = all as Array<{ factor: number; capacity?: number; clause: string }>;
  const worst = read.reduce((a, x) => (x.factor > a.factor ? x : a));
  const caps = read.map((x) => x.capacity).filter((x): x is number => x !== undefined);
  return { ...worst, ...(caps.length ? { capacity: Math.min(...caps) } : {}) };
}

/** The AISC 360-22 rows of a member as NBR 8800:2008's; the interaction takes the largest factor of the checks it combines, and is held with any of them. A row the engine left without a ratio keeps its own reason; a slenderness row its own status, since 5.2.8's limit is a recommendation. */
export function nbr8800Rows(rows: readonly CheckRow[], v: Pick<SteelVerification, 'inputs'>): CheckRow[] {
  const ps = v.inputs ?? [];
  const read = rows.map((r) => (r.titleKey === 'steelSheet.check.interaction' ? null : reading(r, ps)));
  const combined = rows.map((r, i) => ({ r, x: read[i] })).filter(({ r }) => r.titleKey === 'steelSheet.check.tension' || r.titleKey === 'steelSheet.check.compression' || r.titleKey === 'steelSheet.check.flexureStrong' || r.titleKey === 'steelSheet.check.flexureWeak');
  const anyHeld = combined.some(({ x }) => x && 'held' in x);
  const worst = Math.max(1, ...combined.map(({ x }) => (x && 'factor' in x ? x.factor : 1)));
  return rows.map((r, i) => {
    const x = read[i] ?? (anyHeld ? { held: r.clause ?? '', clause: CLAUSE.interaction } : { factor: worst, clause: CLAUSE.interaction });
    const base = { ...r, code: NBR8800_CODE, edition: NBR8800_EDITION, clause: x.clause };
    if (r.ratio === null) return base;
    if ('held' in x) {
      const { demand: _d, capacity: _c, ...rest } = base;
      return { ...rest, ratio: null, status: 'unsupported' as const, derivationMessages: [msg('steelSheet.nbr8800.held', { clause: x.clause, aisc: r.clause ?? '' })] };
    }
    const ratio = r.ratio * x.factor;
    const capacity = x.capacity ?? (r.capacity !== undefined ? r.capacity / x.factor : undefined);
    return {
      ...base, ratio, status: x.factor === 1 ? r.status : statusOfRatio(ratio),
      ...(capacity !== undefined ? { capacity } : {}),
      derivationMessages: [msg('steelSheet.nbr8800.basis', { clause: x.clause, aisc: r.clause ?? '', factor: x.factor.toFixed(3) }), ...(r.derivationMessages ?? [])],
    };
  });
}
