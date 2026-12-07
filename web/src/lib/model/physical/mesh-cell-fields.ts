import type { PlateSurface } from './plate';

type ShellFields = Partial<Pick<PlateSurface, 'materialId' | 'thickness' | 'curved'>> & {
  offset?: Partial<NonNullable<PlateSurface['offset']>>;
};

export function hasLocalCellProperties(cell: ShellFields, surface: PlateSurface, quad: boolean): boolean {
  const { offset } = cell;
  const inherited = surface.offset;
  const zoned = (t: number | undefined) => t !== undefined && (surface.zones ?? []).some((z) => z.thickness === t);
  const localOffset = offset && inherited
    ? offset.frame !== inherited.frame || offset.x !== inherited.x || offset.y !== inherited.y || offset.z !== inherited.z
    : offset !== inherited && !(offset && !inherited && onFace(offset, surface, cell.thickness));
  return localOffset || (cell.materialId !== undefined && cell.materialId !== surface.materialId)
    || (cell.thickness !== undefined && cell.thickness !== surface.thickness && !zoned(cell.thickness)) || (quad && !!cell.curved !== !!surface.curved);
}

/** Whether a cell's offset is the one that seats the plate's `face` on its nodes, for its thickness or the plate's. */
function onFace(off: { frame?: string; x?: number; y?: number; z?: number }, surface: PlateSurface, thickness?: number): boolean {
  if (!surface.face || Math.abs(off.x ?? 0) > 1e-9 || Math.abs(off.y ?? 0) > 1e-9) return false;
  const ts = [thickness, surface.thickness, ...(surface.zones ?? []).map((z) => z.thickness)].filter((t): t is number => t !== undefined);
  return ts.some((t) => Math.abs((off.z ?? 0) - ((surface.rise ?? 0) + (surface.face === 'top' ? -1 : 1) * t / 2)) < 1e-9);
}

type TargetGroup = { kind?: string; members?: { quads?: number[]; plates?: number[] } | null; data?: unknown };
type FloorTarget = { by?: string; groupId?: number };

function slabTarget(group: TargetGroup | undefined): FloorTarget | undefined {
  const data = group?.data as { distribution?: string; target?: FloorTarget } | undefined;
  return group?.kind === 'floorLoad' && data?.distribution === 'slab' ? data.target : undefined;
}

export function pressureFollowsMesh(owner: TargetGroup | undefined, plateId: number): boolean {
  const target = slabTarget(owner);
  return target?.by === 'level' || target?.by === 'range' || target?.by === 'zone'
    || (target?.by === 'group' && target.groupId === plateId);
}

export function cellPressureDefinitions(groups: ReadonlyMap<number, TargetGroup>, plateId: number, quads: ReadonlySet<number>, triangles: ReadonlySet<number>): Set<number> {
  const definitions = new Set<number>();
  if (!quads.size && !triangles.size) return definitions;
  for (const [id, group] of groups) {
    const target = slabTarget(group);
    const members = target?.by === 'own' ? group.members
      : target?.by === 'group' && target.groupId !== undefined && target.groupId !== plateId ? groups.get(target.groupId)?.members : undefined;
    if (members?.quads?.some(key => quads.has(key)) || members?.plates?.some(key => triangles.has(key))) definitions.add(id);
  }
  return definitions;
}
