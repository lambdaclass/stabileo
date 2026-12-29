import type { MemberContext } from '../engine/design/other-codes/types';
import type { SteelShape } from '../engine/design/materials/composite';

export const shapeKind = (s: { shape?: string }) => (s.shape ?? '').toUpperCase();

/** The steel part of a composite member, from its section. */
export function steelShape(s: MemberContext['section'], fy: number): SteelShape {
  const k = shapeKind(s);
  const kind: SteelShape['kind'] = k === 'CHS' ? 'CHS' : k === 'RHS' || k === 'SHS' ? 'RHS' : 'I';
  return { kind, b: s.b ?? s.h ?? 0.1, h: s.h ?? 0.1, ...(s.tw ? { tw: s.tw } : {}), ...(s.tf ? { tf: s.tf } : {}), ...(s.t ? { t: s.t } : {}), a: s.a, iy: s.iy ?? 0, iz: s.iz ?? 0, fy, rolled: (s as { fabrication?: string }).fabrication === 'rolled' };
}
