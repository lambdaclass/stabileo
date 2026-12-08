/**
 * A proposal made to build. A joint proposed from its members can still fail to assemble: two
 * parts in one place, a bolt with no plate behind it, a hole too near an edge. Each connection is
 * then tried another way, the one that changes least first (the same connection welded instead of
 * bolted, then another kind its member can take), keeping the first that makes the joint build.
 * Only when no way does is the connection left out, and its member with it, which the study says.
 */
import { defaultConnection, heldBy, type Connection, type ConnectionKind, type Fastening } from './connections';
import { fitConnection } from './propose';
import type { JointStudy } from './study';

const welded = (j: Fastening): Fastening => (j.by === 'bolts' ? { by: 'weld', type: 'fillet', leg: 6, sides: 'both' } : j);

/** `c` with every seam it bolts welded instead. */
export function weldedInstead(c: Connection): Connection {
  switch (c.kind) {
    case 'endPlate': return { ...c, join: welded(c.join) };
    case 'finPlate': return { ...c, join: welded(c.join) };
    case 'splice': return { ...c, flanges: welded(c.flanges), web: welded(c.web) };
    case 'gusset': return { ...c, join: welded(c.join) };
    case 'cleat': return { ...c, supportJoin: welded(c.supportJoin), memberJoin: welded(c.memberJoin) };
    case 'trussNode': return { ...c, members: c.members.map((m) => ({ ...m, join: welded(m.join) })), carrierJoin: welded(c.carrierJoin) };
    case 'lap': return { ...c, join: { by: 'weld', type: 'fillet', leg: 6, sides: 'one' } };
    case 'seat': return { ...c, memberJoin: welded(c.memberJoin), supportJoin: welded(c.supportJoin) };
    case 'welded': case 'basePlate': return c;
  }
}

/** The kinds a connection may be made instead, the nearest first. */
const OTHERS: Partial<Record<ConnectionKind, ConnectionKind[]>> = {
  endPlate: ['welded', 'cleat', 'finPlate'],
  cleat: ['finPlate', 'endPlate', 'welded'],
  finPlate: ['cleat', 'endPlate', 'welded'],
  seat: ['lap'],
  lap: ['seat'],
  splice: ['endPlate', 'welded'],
  gusset: ['lap'],
};

/** The ways to make `c`, after `c` itself: welded instead, then the other kinds and those welded. */
export function alternatives(c: Connection, study: Pick<JointStudy, 'members'>): Connection[] {
  const out: Connection[] = [];
  const weldedC = weldedInstead(c);
  if (weldedC !== c) out.push(weldedC);
  if (c.kind !== 'basePlate' && c.kind !== 'trussNode') {
    for (const kind of OTHERS[c.kind] ?? []) {
      const other = fitConnection(defaultConnection(kind, c.id, c.member, c.to), study.members as never);
      out.push(other, weldedInstead(other));
    }
  }
  return out;
}

/** `connections` with the one at `i` made another way that builds, when one does. */
function oneOther(study: JointStudy, connections: Connection[], builds: (s: JointStudy) => boolean): Connection[] | null {
  for (let i = connections.length - 1; i >= 0; i--) {
    for (const a of alternatives(connections[i]!, study)) {
      const tried = connections.map((x, k) => (k === i ? a : x));
      if (builds({ ...study, connections: tried })) return tried;
    }
  }
  return null;
}

/**
 * The study with connections that build, as `builds` says: as it is when it already does; else
 * with one connection made another way; else with every seam welded, and one connection more
 * made another way if that is still needed; else with one connection, or two, of braces or bars
 * pinned at their ends left out. A connection of a member that carries is never left out: the
 * study is then returned as it is, and its build says why. `left` lists the members left out.
 */
export function settle(study: JointStudy, builds: (s: JointStudy) => boolean): { study: JointStudy; left: number[] } {
  const light = (c: Connection) => c.kind !== 'basePlate' && heldBy(c).every((id) => { const m = study.members.find((x) => x.id === id); return !!m && (m.kind === 'brace' || !!m.pinned); });
  if (builds(study)) return { study, left: [] };
  const done = (connections: Connection[]) => ({ study: { ...study, connections }, left: [] as number[] });
  const one = oneOther(study, study.connections, builds);
  if (one) return done(one);
  const allWelded = study.connections.map(weldedInstead);
  if (builds({ ...study, connections: allWelded })) return done(allWelded);
  const weldedAndOne = oneOther(study, allWelded, builds);
  if (weldedAndOne) return done(weldedAndOne);
  const n = study.connections.length;
  for (const drop of [1, 2]) {
    for (let i = n - 1; i >= 0; i--) for (let j = drop === 1 ? i : i - 1; j >= (drop === 1 ? i : 0); j--) {
      const out = new Set([i, j]);
      if ([...out].some((k) => !light(study.connections[k]!))) continue;
      const kept = allWelded.filter((_, k) => !out.has(k));
      if (kept.length === 0 || !builds({ ...study, connections: kept })) continue;
      return { study: { ...study, connections: kept }, left: [...out].map((k) => study.connections[k]!.member) };
    }
  }
  return { study, left: [] };
}
