import { t } from '../../i18n';
import { callsForChange, isSteelItem, reviewLines, type SeniorItem, type SeniorReview } from '../../review/senior-review';
import type { Scope, ScopeSpec } from '../capabilities/choose-scope';
import type { ReviewedModel } from './reviewed';

/** A correction of everything a review found, carried on over as many steps as it takes. */
export interface Repair {
  way: Scope;
  /** What the AI was already asked and left as it was: not asked again. */
  asked: string[];
  rounds: number;
  /** The steel sheet corrected the profiles of the model as it is: what still fails, no profile of its family solves. */
  sized: boolean;
  /** Members failing when the steel sheet last ran out of rounds. */
  failing?: number;
  /** The first step starts from the model as it was reviewed. */
  on?: ReviewedModel;
}

export const MAX_ROUNDS = 3;
export const SAG: ReadonlySet<string> = new Set(['deflection', 'footbridge-sag']);

export type RepairMove = { do: 'ai'; items: SeniorItem[]; extra: string[] } | { do: 'steel' } | { do: 'end' };

/** An item by what it is about and how much of the model it reaches, whatever its place in the list or its exact figure. */
const mark = (i: SeniorItem) => `${i.key.replace(/-\d+$/, '')}:${(i.elementIds ?? i.nodeIds ?? i.shellIds ?? []).length}`;
export const signature = (items: readonly SeniorItem[], extra: readonly string[]): string => [...items.map(mark).sort(), ...extra].join('|');

/**
 * What to do next about what the last review found. `sheet`: the steel sheet can size profiles here.
 * `issues`: the building's own incidences, open until it no longer has them; `readings`: the AI's of
 * the first review, which no later one takes again. What only the AI can change goes first, since it
 * moves the forces the profiles are sized for.
 */
export function nextMove(r: Repair, review: SeniorReview, said: { issues?: readonly string[]; readings?: readonly string[] }, sheet: boolean): RepairMove {
  const open = review.items.filter(callsForChange), steel = open.some(isSteelItem), size = sheet && steel && !r.sized;
  const items = open.filter((i) => (isSteelItem(i) ? !size : !(size && SAG.has(i.key))));
  const more = [...(said.issues ?? []), ...(r.rounds === 0 ? said.readings ?? [] : [])];
  if (r.rounds < MAX_ROUNDS && items.length + more.length > 0 && !r.asked.includes(signature(items, more))) return { do: 'ai', items, extra: more };
  return size ? { do: 'steel' } : { do: 'end' };
}

/** Whether another run of the steel sheet can still help: it stopped for its rounds alone, with fewer members failing than the run before left. */
export const goesOn = (r: Pick<Repair, 'failing'>, ran: { how: string; failing?: number }): boolean => ran.how === 'more' && ran.failing! < (r.failing ?? Infinity);

export const repairLines = (m: Extract<RepairMove, { do: 'ai' }>): string[] => [...reviewLines(m.items), ...m.extra];

/** Profiles alone never need more than their sizes; anything else may reach the elements around it. */
export function repairSpec(review: SeniorReview, tried?: Scope): ScopeSpec {
  const open = review.items.filter(callsForChange);
  return {
    modify: t('ai.repair.what.modify'), adapt: t('ai.repair.what.adapt'), rebuild: t('ai.repair.what.rebuild'), keep: '',
    recommended: tried === 'modify' || open.some((i) => !isSteelItem(i) && !SAG.has(i.key)) ? 'adapt' : 'modify',
  };
}

const HOW: Record<Scope, string> = {
  modify: 'The person chose to have only what has to change changed: correct the sections, materials, end releases, supports, loads, combinations and data of what the findings name. Do not add, move or take out elements, and leave the rest as it is.',
  adapt: 'The person chose to have what fails corrected together with the elements it affects: where another section is not enough, change the kind of the element, brace it to shorten its buckling length, or add or change what carries it. Everything the findings do not reach stays exactly as it is.',
  rebuild: 'The person chose to have the model built again: build the whole structure from scratch with a scheme that solves these findings, taking from the model on the canvas its purpose, main dimensions, place and loads.',
};

export function repairPrompt(way: Scope, findings: readonly string[], o: { digest?: string; asGenerated?: boolean; sized: boolean; profiles?: boolean }): string {
  const numbers = o.digest ? `\n\nThe solved model in numbers:\n${o.digest}` : '';
  const tool = way === 'rebuild' ? '' : o.asGenerated
    ? ' Work on the current model with edit_model or the other edit tools, or, since it is still exactly as you built it, call the same generator again with only the corrected parameters changed.'
    : ' Work on the current model with edit_model or the other edit tools; do not build it again.';
  const profiles = o.profiles && !o.sized
    ? 'Give the steel members listed a section that verifies.'
    : o.sized
    ? 'The app\'s steel sheet already sized the steel profiles and no profile of their family solves the ones still listed: give those another family, a built-up section, less buckling length or another scheme, as far as the choice above lets you.'
    : 'The steel profiles are sized after by the app\'s steel sheet: do not change them for their strength.';
  return `The review of the model on the canvas, after solving it, found (member, node and shell ids in brackets):\n${findings.map((f) => `- ${f}`).join('\n')}${numbers}\n\n${HOW[way]}${tool} Correct every one of them in this same answer. Where a finding gives a size that verifies, use it. ${profiles} Say what you changed and why, and name any finding that cannot be solved this way with the reason.`;
}
