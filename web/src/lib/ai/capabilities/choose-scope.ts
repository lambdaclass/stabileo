import { isPlainObject } from './actions';
import { AiActionError } from './limits';

export const CHOOSE_SCOPE_TOOL = 'choose_scope';

export const SCOPES = ['modify', 'adapt', 'rebuild'] as const;
export type Scope = (typeof SCOPES)[number];
/**
 * The ways to take a request about the model on the canvas, in the person's words. `affected` are the
 * elements they did not name that have to change with it, and `adapt` what would be done to them;
 * both or neither.
 */
export interface ScopeSpec { modify: string; keep: string; rebuild: string; recommended: Scope; affected?: string; adapt?: string }

/** Added to a request in Auto while the way to take changes of this model is still open. */
export const SCOPE_NOTE = `There is a model on the canvas. When this asks to change a part of that structure, and not just a value or a detail, call ${CHOOSE_SCOPE_TOOL} right away, before working the change out: the person first chooses between changing only that part, changing it with the elements it affects, and building the model again. For anything else go straight to it.`;

/** Added to a request in Auto once they chose to have only what they ask changed. */
const KEPT = (what: string) => `There is a model on the canvas, and in this conversation the person chose to have ${what}: do a change of it with edit_model or the other edit tools and leave the rest as it is. Build a new model only when they ask for a structure that has nothing to do with this one.`;
export const SCOPE_KEPT_NOTE: Record<Exclude<Scope, 'rebuild'>, string> = {
  modify: KEPT('only what they ask changed'),
  adapt: KEPT('what they ask done and the elements it affects adapted to it, saying which'),
};

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, n) : '');

export function parseScope(input: unknown): ScopeSpec {
  const o = isPlainObject(input) ? input : {};
  const modify = clip(o.modify, 240), rebuild = clip(o.rebuild, 240);
  if (!modify || !rebuild) throw new AiActionError(`${CHOOSE_SCOPE_TOOL} needs modify and rebuild: one sentence each on what would be done`);
  const affected = clip(o.affected, 240), adapt = clip(o.adapt, 240), adapts = !!affected && !!adapt;
  return { modify, keep: clip(o.keep, 240), rebuild, recommended: o.recommended === 'rebuild' ? 'rebuild' : adapts ? 'adapt' : 'modify', ...(adapts ? { affected, adapt } : {}) };
}

export function scopeToolDefinition(interpretation: Record<string, unknown>) {
  return {
    name: CHOOSE_SCOPE_TOOL,
    description: 'The person asks for a change of the model on the canvas that could be done in more than one way: changing only the part they name, changing it and adapting the elements it affects, or building the whole model again with the change in it. Call this first, before working anything out, and answer with it at once: the app shows them and the person chooses. Think as the engineer of the job: what would really have to change with it on site for it to be carried, joined and built well? An overhead crane added to a shed changes the columns it rides on (latticed up to the runway, or a wider solid web below it, with the shaft going on to the end node of the truss); a storey added changes the columns and footings below; a wider span changes its beams. Name those in affected and say in adapt what would be done to them. Leave both out when nothing else has to change (swapping sections of the same kind, adding bracing, taking out a secondary piece). Use it for a change of a part of the structure (columns or beams in another material or of another kind, a mezzanine, a bay, a storey or bracing added, a part taken out, other main dimensions). Do not use it when they already said which way they want it, when the change is a value or a detail (a load, a section, a support, a name), when they ask for a structure that has nothing to do with this one, when they ask to calculate, check or show something, or when they ask a question',
    input_schema: {
      type: 'object',
      properties: {
        modify: { type: 'string', description: 'One short sentence: what would change in the model, e.g. "Swap the 12 latticed columns for concrete ones"' },
        keep: { type: 'string', description: 'What would stay as it is, in a few words, e.g. "roof, purlins, bracing and loads"' },
        affected: { type: 'string', description: 'The elements they did not name that would have to change with it, in a few words with their count when you know it, e.g. "the 10 columns under the runway". Leave out when none' },
        adapt: { type: 'string', description: 'One short sentence: what is asked done with those elements adapted to it, e.g. "Add the runway beams and turn the columns into latticed ones up to them, with the shaft up to the truss". Give it always with affected' },
        rebuild: { type: 'string', description: 'One short sentence: what would be built from scratch, e.g. "A new 20 × 40 m shed on concrete columns, with its loads"' },
        recommended: { type: 'string', enum: [...SCOPES], description: 'The one you recommend: adapt when other elements are affected, modify when none is, rebuild only when the change reaches most of the structure' },
        interpretation,
      },
      required: ['modify', 'keep', 'rebuild', 'recommended', 'interpretation'],
    },
  };
}

export function scopeAnswerPrompt(request: string, spec: ScopeSpec, chosen: Scope): string {
  const keep = spec.keep ? ` What stays as it is: ${spec.keep}.` : '';
  const what = chosen === 'modify'
    ? `The person chose to change only what they asked for: ${spec.modify}${keep}${spec.affected ? ` They know that this would affect ${spec.affected}, and want them left as they are: do not adapt them, and say in one sentence what is left to check in them.` : ''}`
    : chosen === 'adapt'
    ? `The person chose to have what they asked done and only the elements it affects adapted: ${spec.adapt ?? spec.modify} The elements to adapt: ${spec.affected ?? 'the ones that carry it'}.${keep} Everything else stays exactly as it is.`
    : `The person chose to build the model again from scratch with the change in it: ${spec.rebuild} Take from the model on the canvas everything the request does not change: its dimensions, spacing, supports, place and loads.`;
  return `${request}\n\n${what}\n\nDo it now; do not ask which way again.`;
}
