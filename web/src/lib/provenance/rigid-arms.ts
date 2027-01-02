type Point = { x?: number; y?: number; z?: number };
type Insertion = { frame?: string; i?: Point; j?: Point };

const SEEN = 1e-3;
const size = (p: Point) => Math.hypot(p.x ?? 0, p.y ?? 0, p.z ?? 0);
const between = (a: Point, b: Point): Point => ({ x: (b.x ?? 0) - (a.x ?? 0), y: (b.y ?? 0) - (a.y ?? 0), z: (b.z ?? 0) - (a.z ?? 0) });

/** Whether a member starts or ends short of its node along its own axis, as a rigid end zone does. */
export function rigidAlongItself(offset: Insertion | undefined, a: Point | undefined, b: Point | undefined): boolean {
  const ends = [offset?.i, offset?.j].filter((o): o is Point => !!o);
  if (offset?.frame === 'local') return ends.some((o) => Math.abs(o.x ?? 0) > SEEN);
  if (!ends.length || !a || !b) return false;
  const axis = between(a, b), length = size(axis);
  return length > 0 && ends.some((o) => Math.abs((o.x ?? 0) * axis.x! + (o.y ?? 0) * axis.y! + (o.z ?? 0) * axis.z!) > SEEN * length);
}

/** Whether a link holds two nodes apart, so that it carries force over a distance. */
export function rigidOverDistance(link: Record<string, unknown>, nodes: ReadonlyMap<unknown, Point>): boolean {
  if (link?.type === 'eccentricConnection') return size({ x: Number(link.offsetX) || 0, y: Number(link.offsetY) || 0, z: Number(link.offsetZ) || 0 }) > SEEN;
  const a = nodes.get(link?.masterNode), b = nodes.get(link?.slaveNode);
  return link?.type === 'rigidLink' && !!a && !!b && size(between(a, b)) > SEEN;
}

/** Whether a link only widens a column's hold on a slab: level, and ending at a node that no member reaches. */
export function widensAColumn(link: Record<string, unknown>, nodes: ReadonlyMap<unknown, Point>, onMembers: ReadonlySet<unknown>): boolean {
  const a = nodes.get(link?.masterNode), b = nodes.get(link?.slaveNode);
  return link?.type === 'rigidLink' && !!a && !!b && Math.abs(between(a, b).z!) <= SEEN && !onMembers.has(link.slaveNode);
}
