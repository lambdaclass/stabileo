/**
 * ÇYTHYE (R.G. 29614 of 4 February 2016, annex replaced by R.G. 30333 of 15 February 2018), Türkiye:
 * sections 7 to 11 write AISC 360-16 with their own numbers, and the members' expressions of 360-16 are
 * those of 360-22, so the strengths stand. It adds the slenderness limits 7.1.1 and 8.1.1, and
 * keeps the 0.93·t wall of electric-resistance-welded tubes (5.4.2), which 360-22 leaves to the product standard.
 */
import type { CheckRow } from '../../design-contract';
import { msg } from '../../codes/message';
import type { SteelDesignParams, SteelVerification } from '../codes/argentina/cirsoc301';
import { withSlendernessLimits } from './aisc-slenderness';

export const CYTHYE_CODE = 'cythye';
export const CYTHYE_EDITION = '2018';
const LIMITS = { compression: { clause: '8.1.1', max: 200 }, tension: { clause: '7.1.1', max: 300 } } as const;
const CHAPTER: Readonly<Record<string, number>> = { B: 5, C: 6, D: 7, E: 8, F: 9, G: 10, H: 11, I: 12, J: 13, K: 14 };
const COMPRESSION: Readonly<Record<string, string>> = { 3: '2.1', 4: '2.2', 5: '3', 6: '4', 7: '5' };
const SHEAR: Readonly<Record<string, string>> = { 3: '5', 4: '3', 5: '4' };

const ERW_WALL = 0.93;

/**
 * 5.4.2: a tube is read with 0.93 of its wall unless it is hot finished (EN 10210) or its table already gives the
 * design wall (AISC). Area, inertias and moduli go with the wall, less than 1 % under those of the thinner tube.
 */
export function withDesignWall(p: SteelDesignParams, family: string | undefined): SteelDesignParams {
  if (!['CHS', 'RHS'].includes(p.shape ?? '') || /^(HF|AISC)/.test(family ?? '')) return p;
  const scaled = Object.fromEntries((['A', 'Iz', 'Iy', 'Zx', 'Zy', 'Sx', 'Sy', 'J', 'tw', 'tf'] as const).flatMap((k) => (p[k] === undefined ? [] : [[k, p[k] * ERW_WALL]])));
  const tc = p.tensionConnection, resolved = tc?.resolved;
  return { ...p, ...scaled, ...(tc && resolved ? { tensionConnection: { ...tc, resolved: { ...resolved, Ae: resolved.Ae * ERW_WALL } } } : {}) };
}

/** E3 → 8.2.1, F7 → 9.7, G4 → 10.3; the equations H1-1a and H1-1b are (11.1a) and (11.1b). */
export function cythyeClause(aisc: string | undefined): string {
  const m = /^([B-K])(\d+)(.*)$/.exec(aisc ?? '');
  if (!m) return aisc ?? '';
  const [, letter, sec, rest] = m as unknown as [string, string, string, string];
  if (letter === 'H' && sec === '1' && rest.startsWith('-')) return `11.1.1 (11.1${rest.slice(-1)})`;
  const own = letter === 'E' ? COMPRESSION[sec] : letter === 'G' ? SHEAR[sec] : undefined;
  return `${CHAPTER[letter]}.${own ?? sec}${rest}`;
}

export function cythyeRows(rows: readonly CheckRow[], v: Pick<SteelVerification, 'inputs'>): CheckRow[] {
  const own = rows.map((r): CheckRow => {
    const clause = cythyeClause(r.clause);
    const basis = r.clause ? [msg('steelSheet.cythye.basis', { clause, aisc: r.clause })] : [];
    return { ...r, code: CYTHYE_CODE, edition: CYTHYE_EDITION, ...(r.clause ? { clause } : {}), derivationMessages: [...basis, ...(r.derivationMessages ?? [])] };
  });
  return withSlendernessLimits(own, v, { code: CYTHYE_CODE, edition: CYTHYE_EDITION, limits: LIMITS, note: (p) => msg('steelSheet.cythye.slenderness', p) });
}
