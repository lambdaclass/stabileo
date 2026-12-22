import type { ExchangeModel, XSection } from '../exchange';
import type { InteropLink } from '../link';
import { Findings, type Finding } from '../report';
import { sameSection } from '../diff';
import type { EndForces } from '../revit/changes';
import { readTekla } from './read';
import { sanitizeTekla } from './validate';
import { TEKLA_CHANGES_SCHEMA, type TeklaChanges, type TeklaSnapshot } from './snapshot';

/**
 * A Stabileo section as Tekla's catalogue names it: the catalogue name without spaces, upper
 * case (IPE 300 → IPE300, HEB 300 → HEB300, W12x26 → W12X26). The bridge tries it, and the
 * names Tekla's environments use for the same profile, against the model's catalogue.
 */
export function teklaProfileName(s: XSection): string {
  return (s.catalogue ?? s.name).replace(/\s+/g, '').toUpperCase();
}

export interface TeklaWriteOptions {
  snapshot: TeklaSnapshot;
  current: ExchangeModel;
  link: InteropLink;
  profiles: boolean;
  forces?: { combination: string; byMember: ReadonlyMap<number, EndForces> };
}

const r3 = (v: number) => Math.round(v * 1000) / 1000 + 0;

/**
 * What to ask Tekla to change: each part whose section in Stabileo is not its profile, and the
 * End conditions forces of a chosen combination: major shear (Vz, over the depth), axial (+
 * tension) and major moment (My) at each end. A part cut in pieces takes its first piece's start
 * and its last piece's end, and a profile only when every piece has the same section.
 */
export function teklaChanges(o: TeklaWriteOptions): { changes: TeklaChanges; findings: Finding[] } {
  const f = new Findings();
  const read = readTekla(o.snapshot).model;
  const teklaSection = new Map(read.sections.map((s) => [s.id, s]));
  const stbSection = new Map(o.current.sections.map((s) => [s.id, s]));
  const stbMember = new Map(o.current.members.map((m) => [m.id, m]));
  const out: TeklaChanges = { schema: TEKLA_CHANGES_SCHEMA, version: 1, parts: [] };
  const piecesOf = new Map<string, string[]>();
  for (const ext of Object.keys(o.link.members)) {
    const base = ext.replace(/#\d+$/, '');
    piecesOf.set(base, [...(piecesOf.get(base) ?? []), ext]);
  }
  for (const p of sanitizeTekla(o.snapshot as unknown as Record<string, unknown>).snap.parts) {
    const exts = (piecesOf.get(p.id) ?? []).sort((a, b) => Number(a.split('#')[1] ?? 0) - Number(b.split('#')[1] ?? 0));
    const ids = exts.map((e) => o.link.members[e]).filter((id): id is number => id !== undefined && stbMember.has(String(id)));
    if (!ids.length) continue;
    const entry: TeklaChanges['parts'][number] = { id: p.id };
    if (o.profiles) {
      const secs = ids.map((id) => stbSection.get(stbMember.get(String(id))!.section)).filter((s): s is XSection => !!s);
      const first = secs[0];
      if (first && secs.every((s) => sameSection(s, first))) {
        const now = teklaSection.get(p.profile.trim());
        if (!now || !sameSection(now, first)) entry.profile = teklaProfileName(first);
      } else if (first) {
        f.on('skipped', 'teklaOut.piecesDiffer', 'member', p.id);
      }
    }
    if (o.forces) {
      const a = o.forces.byMember.get(ids[0]), b = o.forces.byMember.get(ids[ids.length - 1]);
      if (a && b) {
        entry.endForces = {
          shear: [r3(Math.abs(a.vzStart)), r3(Math.abs(b.vzEnd))],
          axial: [r3(a.nStart), r3(b.nEnd)],
          moment: [r3(Math.abs(a.myStart)), r3(Math.abs(b.myEnd))],
          combination: o.forces.combination,
        };
      } else f.on('skipped', 'teklaOut.noForces', 'member', p.id);
    }
    if (entry.profile || entry.endForces) out.parts.push(entry);
  }
  return { changes: out, findings: f.list };
}
