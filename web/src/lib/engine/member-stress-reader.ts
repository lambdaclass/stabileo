import { memberOutlines } from '../section/variable';
import type { Section } from '../store/model.svelte';
import { sectionStressModel, type MemberStressModel, type SectionLike, type SectionStressModel } from './member-stresses';

type Member = Parameters<ReturnType<typeof memberOutlines>>[0];

/**
 * What each member's σ is read on, for a pass over many of them: the table's and the workbook's one
 * reading. Each section, and each station of a pair of ends, is worked out once.
 */
export function memberStressReader(sections: ReadonlyMap<number, Section>): (e: Member) => MemberStressModel | null {
  const outlineOf = memberOutlines(sections);
  const models = new Map<SectionLike, SectionStressModel | null>();
  const modelOf = (s: SectionLike) => {
    let m = models.get(s);
    if (m === undefined) models.set(s, m = sectionStressModel(s));
    return m;
  };
  return (e) => {
    const outline = outlineOf(e);
    if (!outline) return null;
    if (typeof outline !== 'function') return modelOf(outline);
    return (t: number) => { const s = outline(t); return s && modelOf(s); };
  };
}
