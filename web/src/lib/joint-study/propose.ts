/**
 * A first way to join the members of a joint, for one that has none stated: what carries the
 * others is found (a column that goes on through, the lowest column, the member that goes on
 * through) and each other member is taken to it by the connection its place suggests: in a braced
 * bay the beams by fin plates, as the gussets take the faces beside them. Every choice here is a
 * start the reader changes.
 */
import { connectedWall, cross, dot, lowest, outOf, sameSection, supportFace, unit, type FeJointMember } from '../connection/fe/layout-kit';
import type { Vec3 } from '../connection/fe/types';
import { BOLT_DIAMETERS, bolts, defaultConnection, sizingBolts, type Connection, type TrussNodeConnection } from './connections';
import { shearTabLayout } from '../connection/typology/shear-tab';
import { gussetLayout } from '../connection/typology/gusset';
import { gussetCarrier } from './from-typology';

const opposite = (a: FeJointMember, b: FeJointMember) => dot(outOf(a), outOf(b)) < -0.95;
const through = (members: readonly FeJointMember[], m: FeJointMember) => members.some((o) => o !== m && opposite(o, m) && sameSection(o.section, m.section));

/** The members that carry the rest: a column and what goes on through the joint with it, or the members that go on through. */
export function carriersOf(members: readonly FeJointMember[]): FeJointMember[] {
  const sized = members.filter((m) => m.section);
  const columns = sized.filter((m) => m.kind === 'column');
  const head = columns.find((m) => through(sized, m)) ?? sized.find((m) => m.kind !== 'brace' && !m.pinned && through(sized, m)) ?? (columns.length ? lowest(columns) : undefined);
  return head ? sized.filter((m) => m === head || (opposite(m, head) && sameSection(m.section, head.section))) : [];
}

/** A member that a truss node takes onto its gusset: a brace, a bar pinned at its end, or an angle, a tee or a flat. */
const web = (m: FeJointMember) => m.kind === 'brace' || !!m.pinned || ['angle', 'tee', 'flat'].includes(m.section!.shape);

/** Groups of members in one plane with `head`, each the members of one gusset. */
function planes(head: FeJointMember, list: readonly FeJointMember[]): FeJointMember[][] {
  const groups: { n: Vec3; members: FeJointMember[] }[] = [];
  for (const m of list) {
    const c = cross(outOf(head), outOf(m)), size = Math.hypot(...c);
    if (size < 0.2) continue;
    const n = unit(c), g = groups.find((x) => Math.abs(dot(x.n, n)) > 0.985);
    if (g) g.members.push(m); else groups.push({ n, members: [m] });
  }
  return groups.map((g) => g.members).sort((a, b) => b.length - a.length);
}

export function proposeConnections(members: readonly FeJointMember[], supported: boolean): Connection[] {
  const sized = members.filter((m) => m.section);
  if (sized.length === 0) return [];
  if (sized.length === 1) return supported ? [defaultConnection('basePlate', 1, sized[0]!.id, null)] : [];
  const carriers = carriersOf(sized);
  const out: Connection[] = [];
  const next = () => out.length + 1;
  if (carriers.length === 0 || carriers.length === sized.length) {
    const [a, b] = sized as [FeJointMember, FeJointMember];
    out.push(defaultConnection(opposite(a, b) && a.section!.shape === 'i' ? 'splice' : 'endPlate', 1, a.id, b.id));
    return out;
  }
  const head = carriers[0]!;
  if (supported && carriers.length === 1 && head.kind === 'column') out.push(defaultConnection('basePlate', next(), head.id, null));
  const done = new Set<FeJointMember>(carriers);
  const rest = sized.filter((m) => !done.has(m));
  const partner = (m: FeJointMember) => rest.find((o) => o !== m && opposite(o, m) && sameSection(o.section, m.section));
  for (const group of planes(head, rest.filter(web))) {
    const node = defaultConnection('trussNode', next(), group[0]!.id, head.id) as TrussNodeConnection;
    out.push({ ...node, members: group.map((m) => ({ id: m.id, join: bolts(16, 3) })) });
    for (const m of group) done.add(m);
  }
  const braced = sized.some((m) => m.kind === 'brace');
  for (const m of rest) {
    if (done.has(m)) continue;
    done.add(m);
    const runsOver = ['channel', 'angle', 'tee', 'flat'].includes(m.section!.shape) || ['angle', 'tee', 'flat'].includes(head.section!.shape);
    const twin = runsOver ? partner(m) : undefined;
    if (twin) done.add(twin);
    if (m.kind === 'brace') {
      const to = gussetCarrier(sized, m);
      if (to && connectedWall(m.section!)) out.push(defaultConnection('gusset', next(), m.id, to.id));
      continue;
    }
    const to = carriers.find((c) => supportFace(c, outOf(m)));
    if (!to || twin) {
      out.push(defaultConnection('lap', next(), m.id, head.id));
      continue;
    }
    const face = supportFace(to, outOf(m))!;
    const light = m.pinned || face.web || m.section!.shape === 'channel' || braced;
    const kind = m.section!.shape === 'angle' || m.section!.shape === 'flat' ? 'gusset' : light ? 'cleat' : 'endPlate';
    out.push(defaultConnection(kind, next(), m.id, to.id));
  }
  return out.map((c) => fitConnection(c, sized));
}

const EDGE = 1.25;

/** The angles clip angles are cut from, the largest first. */
const CLEATS = ['L 80x80x8', 'L 70x70x7', 'L 60x60x6', 'L 50x50x5'];

/**
 * A connection sized to the member it holds: the bolts of a fin plate as many and as large as fit
 * between the flanges, those of a gusset no larger than the wall they go through allows. A
 * connection that cannot be made to fit is left as it is, and its layout says why.
 */
export function fitConnection(c: Connection, members: readonly FeJointMember[]): Connection {
  if (c.kind === 'trussNode') {
    const fit = (id: number, join: typeof c.carrierJoin) => {
      const w = members.find((x) => x.id === id)?.section;
      const wide = w ? Math.min(...(w.shape === 'angle' ? [w.h, w.b].map((x) => (x - w.t) * 1000) : [connectedWall(w)?.clear ?? 1].map((x) => x * 1000))) : 0;
      if (join.by !== 'bolts') return join;
      const d = [...BOLT_DIAMETERS].filter((x) => x <= join.d && EDGE * x <= wide / 2).sort((a, b) => b - a)[0];
      return d ? { ...join, d } : join;
    };
    return { ...c, members: c.members.map((x) => ({ ...x, join: fit(x.id, x.join) })), carrierJoin: fit(c.to, c.carrierJoin) };
  }
  const m = members.find((x) => x.id === c.member);
  const wall = m?.section ? connectedWall(m.section) : null;
  if (!wall) return c;
  const clear = wall.clear * 1000;
  if (c.kind === 'cleat') {
    const support = members.find((x) => x.id === c.to);
    const face = support && m ? supportFace(support, outOf(m)) : null;
    const room = face?.web ? face.clear * 1000 : Infinity;
    for (const angle of CLEATS) {
      const leg = Number(/L (\d+)/.exec(angle)![1]);
      if (2 * (wall.thickness * 500 + leg) > room) continue;
      const d = [...BOLT_DIAMETERS].filter((x) => x <= sizingBolts(c.memberJoin).d && 2.5 * x <= leg - 5).sort((a, b) => b - a)[0];
      if (!d) continue;
      const length = Math.floor((clear - 20) / 10) * 10;
      const rows = Math.max(1, Math.min(sizingBolts(c.memberJoin).rows, Math.floor((length - 3 * d) / (3 * d)) + 1));
      if (length < 3 * d) continue;
      const fit = (j: typeof c.memberJoin) => (j.by === 'bolts' ? { ...j, d, rows } : j);
      return { ...c, angle, memberJoin: fit(c.memberJoin), supportJoin: fit(c.supportJoin) };
    }
    return c;
  }
  if (c.kind === 'finPlate' && c.join.by === 'bolts') {
    const join = c.join;
    for (const d of [...BOLT_DIAMETERS].filter((x) => x <= join.d).sort((a, b) => b - a)) {
      for (let rows = join.rows; rows >= 1; rows--) {
        if (shearTabLayout({ boltD: d, rows }).h <= clear) return { ...c, height: null, join: { ...join, d, rows } };
      }
    }
    return c;
  }
  if (c.kind === 'gusset' && c.join.by === 'bolts') {
    const join = c.join;
    const d = [...BOLT_DIAMETERS].filter((x) => x <= join.d && EDGE * x <= clear / 2).sort((a, b) => b - a)[0];
    if (d && d !== join.d && gussetLayout({ boltD: d, rows: join.rows }).lw > 0) return { ...c, join: { ...join, d } };
  }
  return c;
}
