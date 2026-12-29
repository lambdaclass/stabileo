import { sameSection } from '../diff';
import { dimensionsHold, frameShape, generalProps, sectionNames } from './write';
import type { ExchangeModel, XSection } from '../exchange';
import type { InteropLink } from '../link';
import type { CsiChanges } from './snapshot';
import { Findings, type Finding } from '../report';

/**
 * The frames whose section in Stabileo is not the one the program gives them (a frame cut into
 * pieces by a slab's mesh is one frame, sent when its pieces agree), each with the
 * section to take: by its catalogue name when it has one, its shape and dimensions or, failing
 * those, its properties, so the program can define it; a section the program already defines
 * (`defined`, used or not) goes by its name there. The material stays the program's unless
 * Stabileo's is one the program has, by name.
 */
export function csiChanges(source: ExchangeModel, current: ExchangeModel, link: InteropLink, defined: readonly XSection[] = source.sections): { changes: CsiChanges; findings: Finding[] } {
  const out: CsiChanges = { schema: 'stabileo.csi.changes', version: 1, sections: [] };
  const f = new Findings();
  const fileSection = new Map(source.sections.map((s) => [s.id, s]));
  const known = new Set(source.materials.map((m) => m.id));
  const stbSection = new Map(current.sections.map((s) => [s.id, s]));
  const stbMember = new Map(current.members.map((m) => [m.id, m]));
  const names = sectionNames(current);
  const materialName = new Map(current.materials.map((m) => [m.id, m.name]));
  const frames = new Map<string, typeof source.members>();
  for (const m of source.members) {
    const frame = m.id.replace(/#\d+$/, '');
    frames.set(frame, [...(frames.get(frame) ?? []), m]);
  }
  for (const [frame, pieces] of frames) {
    const mine = pieces.map((m) => { const stb = link.members[m.id]; return stb === undefined ? undefined : stbMember.get(String(stb)); });
    if (mine.some((m) => !m)) continue;
    const wants = mine.map((m) => stbSection.get(m!.section)!);
    if (wants.some((w) => !w || !sameSection(w, wants[0]!))) { f.on('skipped', 'csiOut.piecesDiffer', 'member', frame); continue; }
    const m = pieces[0]!;
    const want = wants[0]!, have = fileSection.get(m.section);
    if (have && sameSection(want, have)) continue;
    const same = defined.find((s) => sameSection(want, s));
    const { shape, row } = want.catalogue || dimensionsHold(want) ? frameShape(want) : { shape: 'General', row: generalProps(want) };
    const n = (k: string) => (row[k] !== undefined ? Number(row[k]) : undefined);
    out.sections.push({
      frame, name: same?.id ?? names.get(want.id)!, shape,
      ...(known.has(materialName.get(mine[0]!.material) ?? '') ? { material: materialName.get(mine[0]!.material)! } : {}),
      ...(n('t3') ? { t3: n('t3') } : {}), ...(n('t2') ? { t2: n('t2') } : {}), ...(n('tf') ? { tf: n('tf') } : {}), ...(n('tw') ? { tw: n('tw') } : {}),
      area: want.a, i33: want.iy, i22: want.iz, j: want.j ?? 0,
    });
  }
  return { changes: out, findings: f.list };
}
