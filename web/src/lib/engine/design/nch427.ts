/**
 * NCh 427/1:2016, Chile, which takes ANSI/AISC 360-10 with its sections and equation numbers, read
 * as NSR-10 F.2 is (`nsr10-f2.ts`). It departs in E.2: KL/r of a compression member shall not pass
 * 200, which AISC 360 only recommends.
 */
import type { CheckRow } from '../../design-contract';
import { statusOfRatio } from '../../design-contract/status';
import { msg } from '../../codes/message';
import type { SteelDesignParams, SteelVerification } from '../codes/argentina/cirsoc301';
import { aisc10Rows, SHEAR_SECTION } from './nsr10-f2';

export const NCH427_CODE = 'nch-427-1';
export const NCH427_EDITION = '2016';
export const KLR_MAX = 200;

/** E3 → E.3, G2.1(a) → G.2.1(a), G4 → G.5 (360-10 numbers the shear sections one later); equations stay, H1-1a. */
export function nchClause(aisc: string | undefined): string {
  const m = /^([B-K])(\d+)(.*)$/.exec(aisc ?? '');
  if (!m) return aisc ?? '';
  const [, letter, sec, rest] = m as unknown as [string, string, string, string];
  if (rest.startsWith('-')) return aisc!;
  if (letter === 'G' && sec === '2' && /^\.2(?!\d)/.test(rest)) return `G.3${rest.slice(2)}`;
  return `${letter}.${letter === 'G' ? SHEAR_SECTION[sec] ?? sec : sec}${rest}`;
}

/** KL/r about the worse of the two geometric axes; null for an angle, whose least radius is about neither. */
export function klr(p: SteelDesignParams): number | null {
  const shape = p.shape ?? 'I';
  if (!['I', 'H', 'U', 'T', 'box', 'RHS', 'CHS', 'rect', 'solid', 'rod'].includes(shape) || !(p.A > 0 && p.Iz > 0 && p.Iy > 0)) return null;
  return Math.max((p.Kx ?? 1) * (p.Lx ?? p.L) / Math.sqrt(p.Iz / p.A), (p.Ky ?? 1) * (p.Ly ?? p.L) / Math.sqrt(p.Iy / p.A));
}

/** The AISC 360-22 rows of a member as NCh 427/1's, with E.2's limit where the member is compressed. */
export function nch427Rows(rows: readonly CheckRow[], v: Pick<SteelVerification, 'inputs'>): CheckRow[] {
  const out = aisc10Rows(rows, { code: NCH427_CODE, edition: NCH427_EDITION, clauseOf: nchClause, basisKey: 'steelSheet.nch427.basis', heldKey: 'steelSheet.nch427.held' });
  const at = out.findIndex((r) => r.titleKey === 'steelSheet.check.compression');
  const all = (v.inputs ?? []).map(klr).filter((x): x is number => x !== null);
  if (at < 0 || !all.length) return out;
  const demand = Math.max(...all), ratio = demand / KLR_MAX;
  const row: CheckRow = {
    code: NCH427_CODE, edition: NCH427_EDITION, clause: 'E.2', title: 'Compression slenderness', titleKey: 'steelSheet.check.slenderness', formula: 'KL/r ≤ 200',
    inputs: [{ symbol: 'KL/r', value: demand, unit: '' }], demand, capacity: KLR_MAX, unit: '', ratio, status: statusOfRatio(ratio),
    derivationMessages: [msg('steelSheet.nch427.slenderness', { klr: demand.toFixed(1), limit: KLR_MAX })],
  };
  return [...out.slice(0, at + 1), row, ...out.slice(at + 1)];
}
