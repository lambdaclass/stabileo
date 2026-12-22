import { sameSection } from '../diff';
import { dimensionsHold, frameShape, generalProps, sectionNames } from './write';
import type { ExchangeModel, XSection } from '../exchange';
import type { InteropLink } from '../link';
import type { CsiChanges } from './snapshot';

/**
 * The frames whose section in Stabileo is not the one the program gives them, each with the
 * section to take: by its catalogue name when it has one, its shape and dimensions or, failing
 * those, its properties, so the program can define it; a section the program already defines
 * (`defined`, used or not) goes by its name there. The material stays the program's unless
 * Stabileo's is one the program has, by name.
 */
export function csiChanges(source: ExchangeModel, current: ExchangeModel, link: InteropLink, defined: readonly XSection[] = source.sections): CsiChanges {
  const out: CsiChanges = { schema: 'stabileo.csi.changes', version: 1, sections: [] };
  const fileSection = new Map(source.sections.map((s) => [s.id, s]));
  const known = new Set(source.materials.map((m) => m.id));
  const stbSection = new Map(current.sections.map((s) => [s.id, s]));
  const stbMember = new Map(current.members.map((m) => [m.id, m]));
  const names = sectionNames(current);
  const materialName = new Map(current.materials.map((m) => [m.id, m.name]));
  for (const m of source.members) {
    const stb = link.members[m.id];
    const mine = stb === undefined ? undefined : stbMember.get(String(stb));
    if (!mine) continue;
    const want = stbSection.get(mine.section), have = fileSection.get(m.section);
    if (!want || (have && sameSection(want, have))) continue;
    const same = defined.find((s) => sameSection(want, s));
    const { shape, row } = want.catalogue || dimensionsHold(want) ? frameShape(want) : { shape: 'General', row: generalProps(want) };
    const n = (k: string) => (row[k] !== undefined ? Number(row[k]) : undefined);
    out.sections.push({
      frame: m.id, name: same?.id ?? names.get(want.id)!, shape,
      ...(known.has(materialName.get(mine.material) ?? '') ? { material: materialName.get(mine.material)! } : {}),
      ...(n('t3') ? { t3: n('t3') } : {}), ...(n('t2') ? { t2: n('t2') } : {}), ...(n('tf') ? { tf: n('tf') } : {}), ...(n('tw') ? { tw: n('tw') } : {}),
      area: want.a, i33: want.iy, i22: want.iz, j: want.j ?? 0,
    });
  }
  return out;
}
