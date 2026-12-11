/**
 * Typical joints: the joints of a structure that are the same joint, as the engineer details them
 * once. Two studies are alike when their members have the same profiles, materials and directions
 * (each member of one matched to one of the other), their connections are the same once their
 * members are matched, and everything else the analysis reads is the same. A group of alike
 * joints is sized once under every combination of every joint in it, so what comes out holds for
 * each, and the sizes are carried to each joint with its own members.
 */
import type { Connection } from '../connections';
import type { JointStudy, StudyMember } from '../study';

export interface Typical {
  /** The study the group is sized as. */
  lead: JointStudy;
  /** Every study of the group, the lead first, with its member for each of the lead's. */
  studies: { study: JointStudy; members: Map<number, number> }[];
}

const r = (v: number) => Math.round(v * 1000) / 1000;

/** What a member is to the analysis, without its id or its name. */
function memberKey(m: StudyMember): string {
  const { id: _id, name: _name, part: _part, ...rest } = m;
  return JSON.stringify(rest, (_k, v) => (typeof v === 'number' ? r(v) : v));
}

/** Every member id `f` gives for the one a connection names. */
export function mapConnection(c: Connection, f: (id: number) => number): Connection {
  const any = { ...(c as unknown as Record<string, unknown>) };
  any.member = f(c.member);
  if (typeof any.to === 'number') any.to = f(any.to as number);
  if (c.kind === 'trussNode') any.members = c.members.map((m) => ({ ...m, id: f(m.id) }));
  return any as unknown as Connection;
}

/** What the analysis reads of a study besides its members, connections and forces. */
function settingsKey(s: JointStudy): string {
  return JSON.stringify([s.plate, s.weldFexx, s.quality, s.findLimit, s.directionalWelds ?? false, s.strainLength ?? null, s.weldStress ?? null, s.friction ?? null, s.analyses ?? null]);
}

/** The match of `s`'s members to `lead`'s, or null when they are not the same members or one of them is not told apart. */
function matchMembers(lead: JointStudy, s: JointStudy): Map<number, number> | null {
  if (lead.members.length !== s.members.length) return null;
  const byKey = new Map<string, number>();
  for (const m of s.members) {
    const key = memberKey(m);
    if (byKey.has(key)) return null;
    byKey.set(key, m.id);
  }
  const match = new Map<number, number>();
  for (const m of lead.members) {
    const own = byKey.get(memberKey(m));
    if (own === undefined) return null;
    match.set(m.id, own);
  }
  return match;
}

/** Whether `s`, its members matched to `lead`'s by `match`, has the lead's connections. */
function sameConnections(lead: JointStudy, s: JointStudy, match: Map<number, number>): boolean {
  if (lead.connections.length !== s.connections.length || (lead.operations?.length ?? 0) > 0 || (s.operations?.length ?? 0) > 0) return false;
  const strip = (c: Connection) => JSON.stringify({ ...c, id: 0 });
  const own = s.connections.map(strip).sort();
  const carried = lead.connections.map((c) => strip(mapConnection(c, (id) => match.get(id) ?? id))).sort();
  return own.every((x, k) => x === carried[k]);
}

/** The studies grouped into typical joints, each study in one group, in the order they came. */
export function typicalGroups(studies: readonly JointStudy[]): Typical[] {
  const groups: Typical[] = [];
  for (const s of studies) {
    const home = groups.find((g) => {
      if (settingsKey(g.lead) !== settingsKey(s)) return false;
      const match = matchMembers(g.lead, s);
      return !!match && sameConnections(g.lead, s, match);
    });
    if (home) home.studies.push({ study: s, members: matchMembers(home.lead, s)! });
    else groups.push({ lead: s, studies: [{ study: s, members: new Map(s.members.map((m) => [m.id, m.id])) }] });
  }
  return groups;
}

/** The lead of a group under every combination of every joint in it, each with the joint's forces on the lead's members. */
export function underAll(group: Typical): JointStudy {
  if (group.studies.length === 1) return group.lead;
  const cases = group.studies.flatMap(({ study, members }) => {
    const back = new Map([...members].map(([lead, own]) => [own, lead]));
    return study.cases.map((c) => ({
      ...c,
      id: `${study.id}/${c.id}`,
      name: `${study.name} · ${c.name}`,
      forces: Object.fromEntries(Object.entries(c.forces).map(([id, f]) => [back.get(Number(id)) ?? Number(id), f])) as typeof c.forces,
    }));
  });
  return { ...group.lead, cases };
}

/**
 * The connections sized for the lead, carried to one study of its group: each with that study's
 * own members, and the id of the connection of that study it was matched to before sizing.
 */
export function carriedTo(sized: readonly Connection[], group: Typical, target: { study: JointStudy; members: Map<number, number> }): Connection[] {
  const strip = (c: Connection) => JSON.stringify({ ...c, id: 0 });
  const free = [...target.study.connections];
  const ids = new Map<number, number>();
  for (const c of group.lead.connections) {
    const key = strip(mapConnection(c, (id) => target.members.get(id) ?? id));
    const k = free.findIndex((x) => strip(x) === key);
    if (k >= 0) { ids.set(c.id, free[k]!.id); free.splice(k, 1); }
  }
  return sized.map((c) => ({ ...mapConnection(c, (id) => target.members.get(id) ?? id), id: ids.get(c.id) ?? c.id }));
}
