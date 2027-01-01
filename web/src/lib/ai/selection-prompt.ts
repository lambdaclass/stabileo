/** The selection as the AI reads it: the types and the prompt's text (`selection-context.ts` fills them). */
import { STEEL_SHEET_CODES, type SteelSheetCode } from '../steel-sheets/codes';
import type { PendingKind } from '../steel-sheets/missing';

export const MAX_SELECTED = 12;

/** What the steel sheet says of a member, read only from a sheet current on the model and results on screen. */
export type SelectedSteel =
  | { state: 'checked'; code: SteelSheetCode; verdict: 'ok' | 'fail'; ratio: number; governs: string }
  | { state: 'pending'; code: SteelSheetCode; reason: Exclude<PendingKind, 'stability'> }
  | { state: 'leftOut'; reason: string }
  | { state: 'unchecked'; outOfDate: boolean };

export interface SelectedMember {
  id: number;
  section: string;
  length: number;
  nodes: [number, number];
  type: string;
  behaviour?: string;
  /** Envelope of the solved results, kN and kN·m. */
  forces?: { nMax: number; nMin: number; my: number; mz: number; v: number };
  steel?: SelectedSteel;
  /** A reinforced-concrete member: its design is the RC sheet's, which the AI does not read. */
  concrete?: true;
}

export interface SelectionContext { members: SelectedMember[]; nodes: number[]; more: number }

const PENDING: Record<Extract<SelectedSteel, { state: 'pending' }>['reason'], string> = {
  secondOrder: 'second-order moments to confirm',
  data: 'project data to declare (an end connection or an angle\'s loading)',
  stays: 'a flange held by stays that are not in the model: design them, then state its bracing',
  scope: 'a member the sheet\'s checks do not cover',
  other: 'a check the sheet could not make',
};

function steelText(s: SelectedSteel): string {
  if (s.state === 'checked') return `steel sheet, ${STEEL_SHEET_CODES[s.code].name}: ratio ${s.ratio}, ${s.verdict === 'ok' ? 'passes' : 'fails'}, governed by ${s.governs}`;
  if (s.state === 'pending') return `steel sheet, ${STEEL_SHEET_CODES[s.code].name}: not verified, pending: ${PENDING[s.reason]}`;
  if (s.state === 'leftOut') return `left out of the steel sheet (${s.reason}): not verified`;
  return `not verified with the steel sheet${s.outOfDate ? ' (its last check is out of date: the model or its results changed since)' : ''}; no ratio is known`;
}

/** The selection as the prompt reads it. */
export function selectionSection(s: SelectionContext): string {
  const lines = s.members.map((m) => {
    const parts = [`member ${m.id}: ${m.section}, ${m.type}${m.behaviour ? ` (${m.behaviour})` : ''}, L = ${m.length} m, nodes ${m.nodes[0]}–${m.nodes[1]}`];
    if (m.forces) parts.push(`envelope N ${m.forces.nMin} to ${m.forces.nMax} kN, My ${m.forces.my} kN·m, Mz ${m.forces.mz} kN·m, V ${m.forces.v} kN`);
    if (m.steel) parts.push(steelText(m.steel));
    if (m.concrete) parts.push('reinforced concrete: its design is done in the RC sheet and is not read here; not verified');
    return `- ${parts.join('; ')}`;
  });
  const unverified = s.members.some((m) => m.steel && m.steel.state !== 'checked');
  return `

The person has SELECTED on the canvas (when they say "this", "these", "here", "acá", "esta viga", they mean these):
${lines.join('\n')}${s.more ? `\n- and ${s.more} more members` : ''}${s.nodes.length ? `\n- nodes ${s.nodes.join(', ')}` : ''}
To change them, use edit_model on these ids. To explain them, answer from these numbers. Where the steel sheet checked a member, say which check governs, why, and what would fix it. Where a member is not verified, say so and never state or estimate a ratio for it${unverified ? `; to know it, run check_steel with use_app` : ''}.`;
}
