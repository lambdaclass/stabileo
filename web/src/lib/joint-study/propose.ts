/**
 * A first way to join the members of a joint, for one that has none stated: what carries the
 * others is found (a column that goes on through, the lowest column, the member that goes on
 * through) and each other member is taken to it by the connection its place suggests: in a braced
 * bay the beams by fin plates, as the gussets take the faces beside them. Every choice here is a
 * start the reader changes.
 */
import { connectedWall, dot, lowest, outOf, sameSection, supportFace, type FeJointMember } from '../connection/fe/layout-kit';
import { defaultConnection, type Connection } from './connections';
import { gussetCarrier } from './from-typology';

const opposite = (a: FeJointMember, b: FeJointMember) => dot(outOf(a), outOf(b)) < -0.95;
const through = (members: readonly FeJointMember[], m: FeJointMember) => members.some((o) => o !== m && opposite(o, m) && sameSection(o.section, m.section));

/** The members that carry the rest: a column and what goes on through the joint with it, or the members that go on through. */
export function carriersOf(members: readonly FeJointMember[]): FeJointMember[] {
  const sized = members.filter((m) => m.section);
  const columns = sized.filter((m) => m.kind === 'column');
  const head = columns.find((m) => through(sized, m)) ?? (columns.length ? lowest(columns) : sized.find((m) => m.kind !== 'brace' && through(sized, m)));
  return head ? sized.filter((m) => m === head || (opposite(m, head) && sameSection(m.section, head.section))) : [];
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
  if (supported && carriers.length === 1 && carriers[0]!.kind === 'column') out.push(defaultConnection('basePlate', next(), carriers[0]!.id, null));
  const braced = sized.some((m) => m.kind === 'brace');
  for (const m of sized) {
    if (carriers.includes(m)) continue;
    if (m.kind === 'brace') {
      const to = gussetCarrier(sized, m);
      if (to && connectedWall(m.section!)) out.push(defaultConnection('gusset', next(), m.id, to.id));
      continue;
    }
    const to = carriers.find((c) => supportFace(c, outOf(m)));
    if (!to) continue;
    const face = supportFace(to, outOf(m))!;
    const light = m.pinned || face.web || m.section!.shape === 'channel' || braced;
    const kind = m.section!.shape === 'angle' || m.section!.shape === 'flat' ? 'gusset' : light ? 'finPlate' : 'endPlate';
    out.push(defaultConnection(kind, next(), m.id, to.id));
  }
  return out;
}
