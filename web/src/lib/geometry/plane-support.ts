import type { DrawPlane } from './plane-projection';

export type PlaneSupportKind = 'fixed' | 'pinned' | 'rollerX' | 'rollerY';

type Dof = 'tx' | 'ty' | 'tz' | 'rx' | 'ry' | 'rz';
type Held = Partial<Record<Dof, boolean>>;

const SPRINGS = ['kx', 'ky', 'kz', 'krx', 'kry', 'krz'] as const;

export interface SpaceSupport extends Partial<Record<(typeof SPRINGS)[number], number>> {
  type: string;
  dofRestraints?: Held;
  dofFrame?: string;
  dofLocalElementId?: number;
}

/** What each named space support holds: the solver's own reading, `supportDofs3D`. */
export const SPACE_SUPPORT_HOLDS: Readonly<Record<string, Held>> = {
  fixed3d: { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true },
  pinned3d: { tx: true, ty: true, tz: true },
  rollerXZ: { ty: true },
  rollerXY: { tz: true },
  rollerYZ: { tx: true },
};

/** How a 2D solve read a space support before it was read by its restraints. */
export const SPACE_SUPPORT_READ_BY_NAME: Readonly<Record<string, PlaneSupportKind>> = {
  fixed3d: 'fixed', pinned3d: 'pinned', rollerXZ: 'rollerX', rollerXY: 'rollerX', rollerYZ: 'rollerX', custom3d: 'pinned',
};

const IN_PLANE: Readonly<Record<DrawPlane, readonly [across: Dof, up: Dof, turn: Dof]>> = {
  xy: ['tx', 'ty', 'rz'],
  xz: ['tx', 'tz', 'ry'],
  yz: ['ty', 'tz', 'rx'],
};
/**
 * What a space support holds in a drawing plane: the plane support it comes to, 'none' when it
 * holds nothing there, and null when no plane support says it (restraints in member axes, a
 * rotation held without both translations, or restraints of its own with a spring). A
 * settlement goes with the support, as it does for a named one. Undefined for a support that is
 * not a space one. Reading one by its name alone
 * holds what it does not: a brace across the plane becomes a pin.
 */
export function spaceSupportInPlane(plane: DrawPlane, s: SpaceSupport): PlaneSupportKind | 'none' | null | undefined {
  const own = s.type === 'custom3d';
  if (!own && !(s.type in SPACE_SUPPORT_HOLDS)) return undefined;
  if (s.dofFrame === 'local' || s.dofLocalElementId !== undefined) return null;
  const held = s.dofRestraints ?? SPACE_SUPPORT_HOLDS[s.type];
  if (!held || (own && SPRINGS.some((field) => (s[field] ?? 0) !== 0))) return null;
  const [across, up, turn] = IN_PLANE[plane].map((dof) => held[dof] === true);
  if (turn) return across && up ? 'fixed' : null;
  return across && up ? 'pinned' : up ? 'rollerX' : across ? 'rollerY' : 'none';
}

/** The support as the plane holds it, without the restraints only space reads. */
export function asPlaneSupport<T extends SpaceSupport>(s: T, kind: PlaneSupportKind): T {
  const { dofRestraints: _held, dofFrame: _frame, dofLocalElementId: _member, ...rest } = s;
  return { ...rest, type: kind } as unknown as T;
}
