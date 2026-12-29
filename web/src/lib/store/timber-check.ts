/** Timber members by the project's timber code: NBR 7190-1 where the project binds it, CIRSOC 601 otherwise. */
import { regulationsStore } from './regulations.svelte';
import { timberCheckRows, timberSection, type TimberDemand, type TimberReference, type TimberSettings } from '../engine/design/materials/timber';
import { NBR7190, nbr7190Rows, type LoadShare } from '../engine/codes/brazil/nbr7190/member';
import { nbr7190Class, nbr7190Reference } from '../engine/codes/brazil/nbr7190/classes';
import type { MemberContext } from '../engine/design/other-codes/types';
import type { CheckRow } from '../design-contract';

export interface TimberRegulation { code: string; edition: string; clauses: string[]; limitKey: string }

const CIRSOC601: TimberRegulation = { code: 'cirsoc-601', edition: '2016', clauses: ['3.3', '3.4', '3.6', '3.7', '3.8', '3.9'], limitKey: 'mat.scope.timber.limit' };
const NBR: TimberRegulation = { ...NBR7190, clauses: ['6.3', '6.4', '6.5'], limitKey: 'mat.scope.timberNbr.limit' };

export const timberRegulation = (): TimberRegulation => (regulationsStore.roles.timber.adapterId === 'nbr7190-2022' ? NBR : CIRSOC601);

/** The values the code reads: those declared, or those of the catalogued NBR class. */
export function timberReferenceOf(material: { timber?: TimberReference; gradeId?: string }): TimberReference | undefined {
  if (material.timber) return material.timber;
  const cls = nbr7190Class(material.gradeId);
  return cls && nbr7190Reference(cls);
}

const held = (r: TimberRegulation, clause: string, title: string, key: string, formula: string): CheckRow[] =>
  [{ code: r.code, edition: r.edition, clause, title, titleKey: key, formula, inputs: [], ratio: null, status: 'unsupported' }];

export function timberMemberRows(
  r: TimberRegulation, ctx: MemberContext, set: TimberSettings,
  geo: { L: number; Lb: number; kStrong?: number; kWeak?: number }, forces: ReadonlyArray<TimberDemand & { shares: readonly LoadShare[] }>,
): CheckRow[] {
  const nbr = r === NBR;
  const ref = timberReferenceOf(ctx.material as never);
  if (!ref || (ref.basis === 'characteristic') !== nbr) return held(r, nbr ? '5.7' : '3.1', 'Strength class', 'check.timber.class', nbr ? 'fc0,k; fm,k; ft0,k; fv0,k; E0,05' : 'Fb; Ft; Fc; Fv; E');
  const sec = timberSection(ctx.section as never);
  if (!sec) return held(r, nbr ? '6.3' : '3.1', 'Section', 'check.timber.section', 'b × h; ∅');
  return nbr ? nbr7190Rows(ref, sec, set.humidity ?? (set.wet ? 3 : 1), geo, forces) : timberCheckRows(ref, sec, set, geo, forces);
}
