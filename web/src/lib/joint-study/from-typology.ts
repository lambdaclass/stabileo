/**
 * A typology of the normative design read as the connections of a joint: the same plates, bolts
 * and welds, stated piece by piece so that each can then be changed on its own.
 */
import { dot, outOf, sameSection, supportFace, type FeJointMember } from '../connection/fe/layout-kit';
import type { Typology, TypologyParams } from '../connection/typology/types';
import { fillet, type Connection, type Fastening } from './connections';

export type Proposed = { connections: Connection[] } | { unsupportedKey: string };

const through = (members: readonly FeJointMember[], m: FeJointMember) => members.some((o) => o !== m && dot(outOf(o), outOf(m)) < -0.95 && sameSection(o.section, m.section));

/** The member that offers `main` a face: a column before any other, as a beam is taken to its column. */
export function faceFor(members: readonly FeJointMember[], main: FeJointMember, braces = true): FeJointMember | null {
  const others = members.filter((m) => m !== main && m.section && (braces || m.kind !== 'brace'));
  return [...others.filter((o) => o.kind === 'column'), ...others.filter((o) => o.kind !== 'column')].find((m) => supportFace(m, outOf(main))) ?? null;
}

/** What carries a brace on its gusset: of the members with a face towards it, one that goes on through the joint first. */
export function gussetCarrier(members: readonly FeJointMember[], brace: FeJointMember): FeJointMember | null {
  const faced = members.filter((m) => m !== brace && m.kind !== 'brace' && m.section && supportFace(m, outOf(brace)));
  return faced.find((m) => through(members, m)) ?? faced[0] ?? null;
}

export function connectionsOfTypology(kind: Typology, p: TypologyParams, members: readonly FeJointMember[], mainId?: number, concreteFc?: number): Proposed {
  const base = kind === 'basePinned' || kind === 'baseFixed';
  const role = (m: FeJointMember) => (kind === 'gusset' ? m.kind === 'brace' : (m.kind === 'column') === base);
  const main = members.find((m) => m.id === mainId) ?? members.find(role) ?? members[0];
  if (!main?.section) return { unsupportedKey: 'jointFe.unsupported.section' };
  const joined = { id: 1, member: main.id };
  const bolted: Fastening = { by: 'bolts', d: p.boltD, grade: p.boltGrade, rows: p.rows };
  const weld = fillet(p.weldLeg);
  const none: Proposed = { unsupportedKey: 'jointFe.unsupported.support' };
  switch (kind) {
    case 'basePinned': case 'baseFixed':
      return { connections: [{ ...joined, kind: 'basePlate', plateT: p.plateT, length: p.plateN ?? null, width: p.plateB ?? null, anchorD: p.anchorD ?? 20, anchors: p.anchors ?? 4, flangeWeld: weld, webWeld: weld, concreteFc: concreteFc ?? 25 }] };
    case 'endPlate': case 'knee': case 'apex': {
      const to = kind === 'apex' ? members.find((m) => m !== main && m.kind !== 'column' && m.section?.shape === 'i') ?? null : faceFor(members, main);
      return to ? { connections: [{ ...joined, kind: 'endPlate', to: to.id, plateT: p.plateT, width: null, height: null, gauge: null, join: bolted, flangeWeld: weld, webWeld: weld, stiffeners: !!p.stiffeners }] } : none;
    }
    case 'shearTab': {
      const to = faceFor(members, main);
      return to ? { connections: [{ ...joined, kind: 'finPlate', to: to.id, plateT: p.plateT, height: null, supportWeld: weld, join: bolted }] } : none;
    }
    case 'splice': {
      const to = members.find((m) => m !== main && dot(outOf(m), outOf(main)) < -0.99);
      return to ? { connections: [{ ...joined, kind: 'splice', to: to.id, plateT: p.plateT, flanges: bolted, web: bolted }] } : none;
    }
    case 'gusset': {
      const to = gussetCarrier(members, main);
      return to ? { connections: [{ ...joined, kind: 'gusset', to: to.id, plateT: p.plateT, supportWeld: weld, join: bolted }] } : none;
    }
  }
}
