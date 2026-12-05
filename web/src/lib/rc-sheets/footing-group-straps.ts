import { EngineMessageError, msg } from '../codes/message';
import { strapForces } from '../engine/foundation/strap-footing';
import { shiftAt, STRAP_MIN_ARM } from './footing-balance';
import { strapDefault } from './footing-strap';
import type { FootingAction, FootingAdopted, FootingGroup, GroupStrap, StrapPartner } from './footing-types';

type Axis = 'x' | 'y';

/** A member column placed from the footing's centroid, as the group reads it. */
interface At { demand: FootingGroup['members'][number]; x: number; y: number }

export function stripStrapPull(p: At, q: FootingAction, axis: Axis, lever: number): { V: number; M: number; e: number; L: number; relief: number; partner: StrapPartner } | null {
  const partner = p.demand.edge?.partners.find((x) => x.axis === axis);
  if (!partner) return null;
  const side = p.demand.edge!.anchor[axis === 'x' ? 0 : 1];
  const inward = side > 0 ? -1 : 1;
  const e = -p[axis] * inward;
  if (!(partner.L > e + STRAP_MIN_ARM)) throw new EngineMessageError(msg('footing.run.strapGeometry'));
  const w = shiftAt(q, lever)[axis] * inward;
  const transfer = strapForces(q.N, [e], [w], [partner.L]);
  return { V: transfer.force[0]!, M: transfer.moment[0]!, e, L: partner.L, relief: transfer.force[0]!, partner };
}

/** Each column's strap as the strip's row gives it: the largest moment and end force over the combinations, the service reaction and the section, its own or the default. */
export function stripStraps(cols: readonly At[], axis: Axis, lever: number, a: Pick<FootingAdopted, 'h' | 'straps'>, combos: readonly string[]): GroupStrap[] {
  return cols.flatMap((p): GroupStrap[] => {
    const s = p.demand.service ? stripStrapPull(p, p.demand.service, axis, lever) : null;
    if (!s) return [];
    const byCombo: Record<string, number> = {};
    let M = 0, V = 0, combo: string | null = null, relief = Infinity;
    for (const name of combos) {
      const q = p.demand.combos.find((k) => k.combo === name);
      const r = q ? stripStrapPull(p, q, axis, lever) : null;
      if (!r) continue;
      byCombo[name] = r.V;
      if (Math.abs(r.M) > M) { M = Math.abs(r.M); V = Math.abs(r.V); combo = name; }
      relief = Math.min(relief, r.relief);
    }
    const P1 = p.demand.service!.N, sec = a.straps?.[axis] ?? s.partner.beam ?? strapDefault(p.demand, a, axis);
    return [{
      axis, partner: s.partner.name, partnerKey: s.partner.key, L: s.L, e: s.e, b: sec.b, h: sec.h, M, V, factor: P1 !== 0 ? (P1 + s.V) / P1 : 1, relief: Number.isFinite(relief) ? relief : 0,
      combo, byCombo, pull: s.V, R1: P1 + s.V, P1, holder: p.demand.key, column: p.demand.name, from: { x: p.demand.at.x, y: p.demand.at.y },
      ...(s.partner.permanent !== undefined ? { partnerPermanent: s.partner.permanent } : {}),
      ...(s.partner.beam ? { group: s.partner.beam.group } : {}),
    }];
  });
}
