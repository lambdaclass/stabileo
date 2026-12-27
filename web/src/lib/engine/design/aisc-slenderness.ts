import type { CheckRow } from '../../design-contract';
import { statusOfRatio } from '../../design-contract/status';
import type { EngineMessage } from '../../codes/message';
import type { AngleParams, SteelDesignParams } from '../codes/argentina/cirsoc301';

/** KL/r about the worse of the two geometric axes; null for an angle, whose least radius is about neither. */
export function klr(p: SteelDesignParams): number | null {
  const shape = p.shape ?? 'I';
  if (!['I', 'H', 'U', 'T', 'box', 'RHS', 'CHS', 'rect', 'solid', 'rod'].includes(shape) || !(p.A > 0 && p.Iz > 0 && p.Iy > 0)) return null;
  return Math.max((p.Kx ?? 1) * (p.Lx ?? p.L) / Math.sqrt(p.Iz / p.A), (p.Ky ?? 1) * (p.Ly ?? p.L) / Math.sqrt(p.Iy / p.A));
}

/** The least radius of gyration of one angle, from its two legs as plates. */
export function leastAngleRadius({ legLong: a, legShort: b, t }: Pick<AngleParams, 'legLong' | 'legShort' | 't'>): number {
  const plates = [{ w: t, h: a, x: t / 2, y: a / 2 }, { w: b - t, h: t, x: t + (b - t) / 2, y: t / 2 }];
  const area = plates.reduce((s, p) => s + p.w * p.h, 0);
  const cx = plates.reduce((s, p) => s + p.w * p.h * p.x, 0) / area, cy = plates.reduce((s, p) => s + p.w * p.h * p.y, 0) / area;
  let ix = 0, iy = 0, ixy = 0;
  for (const p of plates) {
    const dx = p.x - cx, dy = p.y - cy, s = p.w * p.h;
    ix += p.w * p.h ** 3 / 12 + s * dy * dy; iy += p.h * p.w ** 3 / 12 + s * dx * dx; ixy += s * dx * dy;
  }
  return Math.sqrt(((ix + iy) / 2 - Math.hypot((ix - iy) / 2, ixy)) / area);
}

export function limitRow(as: { code: string; edition: string; clause: string; max: number; tension?: boolean; note: EngineMessage }, demand: number): CheckRow {
  const ratio = demand / as.max;
  return {
    code: as.code, edition: as.edition, clause: as.clause, title: as.tension ? 'Tension slenderness' : 'Compression slenderness', titleKey: 'steelSheet.check.slenderness', formula: `KL/r ≤ ${as.max}`,
    inputs: [{ symbol: 'KL/r', value: demand, unit: '' }], demand, capacity: as.max, unit: '', ratio, status: statusOfRatio(ratio), derivationMessages: [as.note],
  };
}

export function withRowAfter(rows: CheckRow[], titleKey: string, row: CheckRow): CheckRow[] {
  const at = rows.findIndex((r) => r.titleKey === titleKey);
  return [...rows.slice(0, at + 1), row, ...rows.slice(at + 1)];
}
