import { modelStore } from '../../store/model.svelte';
import { steelMemberIds } from '../../steel-sheets/sheet';
import { steelFunctions } from '../../steel-sheets/functions';
import { steelRole, type SteelRole } from '../../steel-sheets/groups';
import { writeProfile } from '../../store/steel-optimise.svelte';
import { profileByName } from '../../data/steel-profiles';
import { LIBRARY_SECOND_ORDER, LIBRARY_SIZES } from './sizes-data';

export type SizeRule = readonly [section: string, role: SteelRole, fn: string, profile: string];

/**
 * The profiles the steel sheet sized an example to, written over the ones its model was generated
 * with. A rule names the members it changes as the sheet groups them: the section they were
 * generated with, their role and their function, all read before any of them changes.
 */
export function applyLibrarySizes(exampleId: string, rules: readonly SizeRule[] | undefined = LIBRARY_SIZES[exampleId]): void {
  if (LIBRARY_SECOND_ORDER.has(exampleId)) modelStore.adoptAnalysis({ perCombination: 'pdelta' });
  if (!rules?.length) return;
  const ids = steelMemberIds();
  const functions = steelFunctions(modelStore.model as never, ids);
  const byRule = new Map<SizeRule, number[]>();
  for (const id of ids) {
    const e = modelStore.elements.get(id)!;
    const name = modelStore.sections.get(e.sectionId)?.name;
    const role = steelRole(e as never, modelStore.nodes as never);
    const fn = functions.get(id) ?? '';
    const rule = rules.find((r) => r[0] === name && r[1] === role && r[2] === fn);
    if (rule) byRule.set(rule, [...(byRule.get(rule) ?? []), id]);
  }
  for (const [rule, members] of byRule) {
    const profile = profileByName(rule[3]);
    if (!profile) throw new Error(`library size: no profile ${rule[3]}`);
    const sections = new Map<number, number[]>();
    for (const id of members) {
      const sectionId = modelStore.elements.get(id)!.sectionId;
      sections.set(sectionId, [...(sections.get(sectionId) ?? []), id]);
    }
    for (const [sectionId, elementIds] of sections) writeProfile(sectionId, elementIds, profile, false);
    if (TUBES.has(profile.family)) for (const id of members) modelStore.updateElement(id, { tensionConnection: { i: AROUND, j: AROUND } });
  }
}

/** A tube welded all round its end (CIRSOC 302 §2.1(1)(a)): a project's bolted typical joint does not fit it. */
const AROUND = { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' } as const;
const TUBES = new Set(['CHS', 'RHS', 'SHS']);
