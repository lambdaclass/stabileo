/**
 * A steel sheet: every steel member of the model checked to one code, in its design groups, each
 * group read by its worst member.
 */
import { modelStore } from '../store/model.svelte';
import { catalogueProfileOf } from '../store/steel-optimise.svelte';
import { isDesignedMember } from '../engine/design/behaviour-demands';
import { materialFamilyOf } from '../engine/steel/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { isVariableMember } from '../section/variable';
import type { SteelProfile } from '../data/steel-profiles';
import { checkerFor, type MemberVerdict, type SheetMember } from './checkers';
import { steelGroups, type SteelGroup } from './groups';
import type { SteelSheetCode } from './codes';

export interface SheetGroup extends SteelGroup {
  members: SheetMember[];
  /** The worst member: the one the group's profile is chosen for. */
  governing?: SheetMember;
  ratio: number | null;
  verdict: MemberVerdict;
  sectionName: string;
  /** The catalogue profile the group has, when it is exactly one: only then can the sheet change it. */
  profile: SteelProfile | null;
  /** The group's members share one profile; a group that mixes them is changed as one. */
  mixed: boolean;
}

export interface SteelSheet {
  code: SteelSheetCode;
  groups: SheetGroup[];
  counts: Record<MemberVerdict, number>;
}

const VERDICT_RANK: Record<MemberVerdict, number> = { fail: 3, incomplete: 2, skipped: 1, ok: 0 };

/** The steel members a sheet checks: hot-rolled steel, designed, of one section along their length. */
export function steelMemberIds(): number[] {
  const out: number[] = [];
  for (const e of modelStore.elements.values()) {
    const m = modelStore.materials.get(e.materialId);
    if (!m?.fy || m.fy <= 80 || (e as { composite?: unknown }).composite) continue;
    if (materialFamilyOf(m as never, catalogueGradeFamily).family !== 'steel') continue;
    if (!isDesignedMember(e, modelStore.sections) || isVariableMember(modelStore.sections, e)) continue;
    out.push(e.id);
  }
  return out.sort((a, b) => a - b);
}

/** A group read by its members: the worst verdict, the largest ratio. */
export function groupOf(g: SteelGroup, members: SheetMember[]): SheetGroup {
  const governing = members.reduce<SheetMember | undefined>((w, m) =>
    (!w || VERDICT_RANK[m.verdict] > VERDICT_RANK[w.verdict] || (m.verdict === w.verdict && (m.ratio ?? -1) > (w.ratio ?? -1)) ? m : w), undefined);
  const sections = new Set(g.elementIds.map((id) => modelStore.elements.get(id)?.sectionId));
  const section = modelStore.sections.get(g.sectionId);
  return {
    ...g, members, ...(governing ? { governing } : {}),
    ratio: members.reduce<number | null>((r, m) => (m.ratio === null ? r : Math.max(r ?? 0, m.ratio)), null),
    verdict: governing?.verdict ?? 'skipped',
    sectionName: section?.name ?? '—',
    profile: catalogueProfileOf(section),
    mixed: sections.size > 1,
  };
}

/** Check every steel member to `code` against the analysis on hand. */
export function buildSheet(code: SteelSheetCode): SteelSheet {
  const ids = steelMemberIds();
  const verdicts = checkerFor(code).check(ids);
  const named = [...modelStore.model.groups.values()].filter((g) => g.kind === 'selection' && g.origin === 'user');
  const groups = steelGroups(ids, modelStore.elements, modelStore.nodes, named)
    .map((g) => groupOf(g, g.elementIds.map((id) => verdicts.get(id)!).filter(Boolean)));
  const counts: Record<MemberVerdict, number> = { ok: 0, fail: 0, incomplete: 0, skipped: 0 };
  for (const g of groups) for (const m of g.members) counts[m.verdict]++;
  return { code, groups, counts };
}
