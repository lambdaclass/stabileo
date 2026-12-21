import type { ExchangeModel, Vec3, XSection } from '../exchange';
import type { InteropLink } from '../link';
import { Findings, type Finding } from '../report';
import { sameSection } from '../diff';
import { readRevit } from './read';
import { sanitizeRevit } from './validate';
import { REVIT_CHANGES_SCHEMA, type RevitChanges, type RevitSnapshot } from './snapshot';

/** Internal forces at a member's two ends, Stabileo's convention (+N tension), kN and kN·m. */
export interface EndForces {
  nStart: number; nEnd: number; vyStart: number; vyEnd: number; vzStart: number; vzEnd: number;
  mxStart: number; mxEnd: number; myStart: number; myEnd: number; mzStart: number; mzEnd: number;
}

/**
 * The actions of the joints on a member at its ends, from its internal forces: at the start the
 * cut faces backwards, so every component changes sign; at the end it faces forwards.
 */
export function endActions(e: EndForces): { start: { f: Vec3; m: Vec3 }; end: { f: Vec3; m: Vec3 } } {
  const neg = (v: number) => (v === 0 ? 0 : -v);
  return {
    start: { f: [neg(e.nStart), neg(e.vyStart), neg(e.vzStart)], m: [neg(e.mxStart), neg(e.myStart), neg(e.mzStart)] },
    end: { f: [e.nEnd, e.vyEnd, e.vzEnd], m: [e.mxEnd, e.myEnd, e.mzEnd] },
  };
}

export interface RevitWriteOptions {
  snapshot: RevitSnapshot;
  /** The model on screen as `exchangeFromModel` gives it: Stabileo's ids as text. */
  current: ExchangeModel;
  link: InteropLink;
  sections: boolean;
  /** One combination's internal forces by Stabileo member id, when end forces are to be written. */
  forces?: { combination: string; byMember: ReadonlyMap<number, EndForces> };
}

/**
 * What to ask Revit to change: each analytical member whose section in Stabileo is not the one
 * Revit has, and, for a chosen combination, the end actions Revit keeps for connection design.
 * A member Stabileo cut in pieces takes a section only when every piece has the same one, and
 * the forces of its first piece's start and its last piece's end.
 */
export function revitChanges(o: RevitWriteOptions): { changes: RevitChanges; findings: Finding[] } {
  const f = new Findings();
  const read = readRevit(o.snapshot).model;
  const revitSection = new Map(read.sections.map((s) => [s.id, s]));
  const stbSection = new Map(o.current.sections.map((s) => [s.id, s]));
  const stbMember = new Map(o.current.members.map((m) => [m.id, m]));
  const out: RevitChanges = { schema: REVIT_CHANGES_SCHEMA, version: 1, members: [] };
  const piecesOf = new Map<string, string[]>();
  for (const ext of Object.keys(o.link.members)) {
    const base = ext.replace(/#\d+$/, '');
    piecesOf.set(base, [...(piecesOf.get(base) ?? []), ext]);
  }
  for (const m of sanitizeRevit(o.snapshot as unknown as Record<string, unknown>).snap.members) {
    const exts = (piecesOf.get(m.id) ?? []).sort((a, b) => Number(a.split('#')[1] ?? 0) - Number(b.split('#')[1] ?? 0));
    const ids = exts.map((e) => o.link.members[e]).filter((id): id is number => id !== undefined && stbMember.has(String(id)));
    if (!ids.length) continue;
    const entry: RevitChanges['members'][number] = { id: m.id };
    if (o.sections) {
      const secs = ids.map((id) => stbSection.get(stbMember.get(String(id))!.section)).filter((s): s is XSection => !!s);
      const first = secs[0];
      if (first && secs.every((s) => sameSection(s, first))) {
        const now = revitSection.get(m.section);
        if (!now || !sameSection(now, first)) entry.section = { name: first.catalogue ?? first.name, ...(first.catalogue ? { catalogue: first.catalogue } : {}), ...(m.physical ? { family: m.physical.family } : {}) };
      } else if (first) {
        f.on('skipped', 'revitOut.piecesDiffer', 'member', m.id);
      }
    }
    if (o.forces) {
      const a = o.forces.byMember.get(ids[0]), b = o.forces.byMember.get(ids[ids.length - 1]);
      if (a && b) entry.forces = { start: endActions(a).start, end: endActions(b).end, combination: o.forces.combination };
      else f.on('skipped', 'revitOut.noForces', 'member', m.id);
    }
    if (entry.section || entry.forces) out.members.push(entry);
  }
  return { changes: out, findings: f.list };
}
