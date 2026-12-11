/**
 * A first way to join the members of a joint, for one that has none stated: what carries the
 * others is found (a column that goes on through, the lowest column, the member that goes on
 * through) and each other member is taken to it by the connection its place suggests: in a braced
 * bay the beams by fin plates, as the gussets take the faces beside them. Every choice here is a
 * start the reader changes.
 */
import { connectedWall, cross, dot, lowest, outOf, pairedParts, supportFace, unit, sameRun, type FeJointMember } from '../connection/fe/layout-kit';
import type { Vec3 } from '../connection/fe/types';
import { BOLT_DIAMETERS, bolts, defaultConnection, heldBy, sizingBolts, type Connection, type TrussNodeConnection } from './connections';
import { shearTabLayout } from '../connection/typology/shear-tab';
import { gussetLayout } from '../connection/typology/gusset';
import { gussetCarrier } from './from-typology';
import { jointFeLayout } from '../connection/fe/layout';
import { apexMate } from '../connection/fe/layout-truss';

const opposite = (a: FeJointMember, b: FeJointMember) => dot(outOf(a), outOf(b)) < -0.95;
const through = (members: readonly FeJointMember[], m: FeJointMember) => members.some((o) => sameRun(o, m));

/** A member that never carries others: a brace or one pinned at its end. */
const light = (m: FeJointMember) => m.kind === 'brace' || !!m.pinned;

/** The area of a member's section, to tell the heavier of two members. */
function area(m: FeJointMember): number {
  const s = m.section!;
  switch (s.shape) {
    case 'i': case 'channel': return 2 * s.b * s.tf + (s.h - 2 * s.tf) * s.tw;
    case 'tee': return s.b * s.tf + (s.h - s.tf) * s.tw;
    case 'angle': return (s.h + s.b - s.t) * s.t;
    case 'box': return 2 * (s.h + s.b - 2 * s.t) * s.t;
    case 'flat': return s.b * s.t;
    case 'pipe': return Math.PI * (s.d - s.t) * s.t;
  }
}

/** How many of `members` lie in one plane with `m`, at the most: the members of the truss or frame it is a member of. */
function companions(members: readonly FeJointMember[], m: FeJointMember): number {
  let most = 0;
  for (const o of members) {
    const c = cross(outOf(m), outOf(o));
    if (o === m || Math.hypot(...c) < 0.2) continue;
    const n = unit(c);
    const inPlane = members.filter((x) => Math.abs(dot(outOf(x), n)) < 0.17);
    most = Math.max(most, inPlane.filter((x, k) => !inPlane.slice(0, k).some((y) => pairedParts(x, y))).length);
  }
  return most;
}

/** Of `bearers`, the one most of the members lie in one plane with, the heavier of two. */
const central = (members: readonly FeJointMember[], bearers: readonly FeJointMember[]) =>
  [...bearers].sort((a, b) => companions(members, b) - companions(members, a) || area(b) - area(a))[0];

/** `m` and what goes on through the joint with it as the same member. */
const runOf = (members: readonly FeJointMember[], m: FeJointMember) => members.filter((o) => o === m || sameRun(o, m));

/**
 * The members that carry the rest: a column and what goes on through the joint with it, or the
 * lowest column, or the member that goes on through (unless another has more of the members in
 * one plane with it), or the member most of the others lie in one plane with; never a brace, a
 * bar pinned at its end or a part of a member set off the node while there is another.
 */
export function carriersOf(members: readonly FeJointMember[]): FeJointMember[] {
  const sized = members.filter((m) => m.section);
  const onNode = sized.filter((m) => !light(m) && !m.eccentric);
  const bearers = onNode.length ? onNode : sized.filter((m) => !light(m));
  const columns = bearers.filter((m) => m.kind === 'column');
  const goesOn = bearers.find((m) => through(sized, m)), best = sized.length > 2 ? central(sized, bearers) : undefined;
  const onward = goesOn && best && companions(sized, best) > companions(sized, goesOn) ? best : goesOn;
  const head = columns.find((m) => through(sized, m)) ?? (columns.length ? lowest(columns) : onward ?? best)
    ?? (sized.some((m) => m.kind === 'column') ? lowest(sized.filter((m) => m.kind === 'column')) : undefined);
  return head ? runOf(sized, head) : [];
}

/** A member that a truss node takes onto a gusset: a brace, a bar pinned at its end, or an angle, a tee or a flat. */
const web = (m: FeJointMember) => m.kind === 'brace' || !!m.pinned || ['angle', 'tee', 'flat'].includes(m.section!.shape);

/** Whether the connections make a joint, laid out together with every member of the node. */
function fits(members: readonly FeJointMember[], connections: readonly Connection[]): boolean {
  const laid = jointFeLayout({ origin: [0, 0, 0], members: [...members], connections: connections.map((c, k) => fitConnection({ ...c, id: k + 1 }, members)), cases: [{ id: 'trial', forces: new Map() }] });
  return 'input' in laid;
}

const trussNode = (id: number, to: FeJointMember, list: readonly FeJointMember[]): TrussNodeConnection => {
  const node = defaultConnection('trussNode', id, list[0]!.id, to.id) as TrussNodeConnection;
  return { ...node, members: list.map((m) => ({ id: m.id, join: bolts(16, 3) })) };
};

/** At an apex both chords end on the gusset and pass all their force through it: the one it lies on is joined as the one it meets. */
function matched(c: TrussNodeConnection, members: readonly FeJointMember[]): TrussNodeConnection {
  const mate = apexMate(members, c);
  const join = mate ? c.members.find((x) => x.id === mate.id)?.join : undefined;
  return join ? { ...c, carrierJoin: join } : c;
}

/**
 * The gussets of the bars that come to a node, each on a member that can carry it with what is
 * already decided: the members that carry the rest first, then the others from the heaviest, a
 * member never on one whose gusset it carries itself. Bars on the same member and in one plane
 * share a gusset.
 */
function gussetsOf(sized: readonly FeJointMember[], carriers: readonly FeJointMember[], webs: readonly FeJointMember[], decided: readonly Connection[]): Connection[] {
  const truss = (m: FeJointMember) => ['angle', 'tee', 'flat'].includes(m.section!.shape);
  const others = sized.filter((m) => !light(m) && !carriers.includes(m)).sort((a, b) => Number(truss(b)) - Number(truss(a)) || area(b) - area(a));
  const groups: { to: FeJointMember; n: Vec3; members: FeJointMember[] }[] = [];
  const carrierOf = new Map<FeJointMember, FeJointMember>();
  const made = (list: typeof groups) => list.map((g, k) => matched(trussNode(k + 1, g.to, g.members), sized));
  for (const w of webs) {
    for (const to of [...carriers, ...others]) {
      if (to === w || carrierOf.get(to) === w || runOf(sized, to).includes(w)) continue;
      const c = cross(outOf(to), outOf(w));
      if (Math.hypot(...c) < 0.2) continue;
      const n = unit(c);
      const group = groups.find((g) => runOf(sized, g.to).includes(to) && Math.abs(dot(g.n, n)) > 0.985);
      const tried = group ? groups.map((g) => (g === group ? { ...g, members: [...g.members, w] } : g)) : [...groups, { to, n, members: [w] }];
      if (!fits(sized, [...decided, ...made(tried)])) continue;
      if (group) group.members.push(w); else groups.push({ to, n, members: [w] });
      carrierOf.set(w, to);
      break;
    }
  }
  return made(groups);
}

/**
 * The chords a truss node's gusset takes as it should once members go on through the joint or stop
 * there: a member in line with the chord the gusset lies on, which goes on alone and no connection
 * holds, is taken onto the gusset as the chord it meets end to end, joined as that chord is; one
 * that goes on through with that chord again is let go, as the chord carries it.
 */
export function settleChords(connections: readonly Connection[], members: readonly FeJointMember[]): Connection[] {
  const held = new Set(connections.flatMap(heldBy));
  return connections.map((c) => {
    if (c.kind !== 'trussNode') return c;
    const carrier = members.find((m) => m.id === c.to);
    if (!carrier?.section) return c;
    const run = runOf(members, carrier);
    const kept = c.members.filter((x) => !run.some((m) => m.id === x.id));
    const alone = run.length === 1;
    const chord = alone ? members.find((m) => m.section && m !== carrier && !held.has(m.id) && !light(m) && !through(members, m) && opposite(m, carrier)) : undefined;
    if (!chord && kept.length === c.members.length) return c;
    if (chord) held.add(chord.id);
    return fitConnection({ ...c, members: chord ? [...kept, { id: chord.id, join: c.carrierJoin }] : kept }, members);
  });
}

/**
 * A first way to join the members of a node. What carries the rest is found first; members that
 * run over it are seated on it or lapped; bars go onto gussets, each tried with what is already
 * decided; the members left are taken to what carries them by the first connection their place
 * asks for that can be laid out with them, the one it asks for first when none can.
 */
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
  const partner = (m: FeJointMember) => rest.find((o) => sameRun(o, m));
  const angular = (m: FeJointMember) => ['angle', 'tee', 'flat'].includes(m.section!.shape);
  for (const m of rest) {
    if (done.has(m) || web(m)) continue;
    const twin = m.section!.shape === 'channel' || angular(m) || angular(head) ? partner(m) : undefined;
    const to = carriers.find((c) => supportFace(c, outOf(m)));
    if (to && !angular(to)) continue;
    done.add(m);
    if (twin) done.add(twin);
    const hosts = [head, ...sized.filter((x) => x !== m && !light(x) && angular(x) && !runOf(sized, head).includes(x))];
    const apex = carriers.length === 1 ? sized.find((x) => x !== m && !light(x) && dot(outOf(x), outOf(head)) < -0.5) : undefined;
    const ridge = apex ? [matched(trussNode(out.length + 2, head, [apex]), sized)] : [];
    const over = hosts.flatMap((to) => (['seat', 'lap'] as const).map((kind) => defaultConnection(kind, next(), m.id, to.id))).find((c) => fits(sized, [...out, c, ...ridge]));
    out.push(over ?? defaultConnection('lap', next(), m.id, head.id));
  }
  for (const c of gussetsOf(sized, carriers, rest.filter((m) => !done.has(m) && web(m)), out)) {
    out.push({ ...c, id: next() });
    for (const id of heldBy(c)) done.add(sized.find((m) => m.id === id)!);
  }
  const settled = settleChords(out, sized);
  out.splice(0, out.length, ...settled);
  for (const c of settled) for (const id of heldBy(c)) { const m = sized.find((x) => x.id === id); if (m) done.add(m); }
  const braced = sized.some((m) => m.kind === 'brace');
  for (const m of rest) {
    if (done.has(m)) continue;
    done.add(m);
    if (m.kind === 'brace') {
      const to = gussetCarrier(sized, m);
      if (to && connectedWall(m.section!)) out.push(defaultConnection('gusset', next(), m.id, to.id));
      continue;
    }
    const to = carriers.find((c) => supportFace(c, outOf(m)));
    if (!to) {
      out.push(defaultConnection('lap', next(), m.id, head.id));
      continue;
    }
    const face = supportFace(to, outOf(m))!;
    const lightEnd = m.pinned || face.web || m.section!.shape === 'channel' || braced;
    const kinds = m.section!.shape === 'angle' || m.section!.shape === 'flat' ? (['gusset', 'lap'] as const) : lightEnd ? (['cleat', 'finPlate', 'endPlate', 'welded'] as const) : (['endPlate', 'finPlate', 'cleat', 'welded'] as const);
    const tried = kinds.map((kind) => defaultConnection(kind, next(), m.id, to.id));
    out.push(tried.find((c) => fits(sized, [...out, c])) ?? tried[0]!);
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
