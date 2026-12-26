import { isPlainObject } from './actions';
import { AiActionError } from './limits';

export const CHOOSE_SCOPE_TOOL = 'choose_scope';

export const SCOPES = ['modify', 'rebuild'] as const;
export type Scope = (typeof SCOPES)[number];
/** The two ways to take a request about the model on the canvas, in the person's words. */
export interface ScopeSpec { modify: string; keep: string; rebuild: string; recommended: Scope }

/** Added to a request in Auto while the way to take changes of this model is still open. */
export const SCOPE_NOTE = `There is a model on the canvas. When this asks to change a part of that structure, and not just a value or a detail, call ${CHOOSE_SCOPE_TOOL} right away, before working the change out: the person first chooses between changing only that part and building the model again. For anything else go straight to it.`;

/** Added to a request in Auto once they chose to have only what they ask changed. */
export const SCOPE_KEPT_NOTE = 'There is a model on the canvas, and in this conversation the person chose to have only what they ask changed: do a change of it with edit_model or the other edit tools and leave the rest as it is. Build a new model only when they ask for a structure that has nothing to do with this one.';

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, n) : '');

export function parseScope(input: unknown): ScopeSpec {
  const o = isPlainObject(input) ? input : {};
  const modify = clip(o.modify, 240), rebuild = clip(o.rebuild, 240);
  if (!modify || !rebuild) throw new AiActionError(`${CHOOSE_SCOPE_TOOL} needs modify and rebuild: one sentence each on what would be done`);
  return { modify, keep: clip(o.keep, 240), rebuild, recommended: o.recommended === 'rebuild' ? 'rebuild' : 'modify' };
}

export function scopeToolDefinition(interpretation: Record<string, unknown>) {
  return {
    name: CHOOSE_SCOPE_TOOL,
    description: 'The person asks for a change of the model on the canvas that could be done two ways: changing only the part they name, or building the whole model again with the change in it. Call this first, before working anything out, and answer with it at once: the app shows both and the person chooses. Use it for a change of a part of the structure (columns or beams in another material or of another kind, a mezzanine, a bay, a storey or bracing added, a part taken out, other main dimensions). Do not use it when they already said which way they want it, when the change is a value or a detail (a load, a section, a support, a name), when they ask for a structure that has nothing to do with this one, when they ask to calculate, check or show something, or when they ask a question',
    input_schema: {
      type: 'object',
      properties: {
        modify: { type: 'string', description: 'One short sentence: what would change in the model, e.g. "Swap the 12 latticed columns for concrete ones"' },
        keep: { type: 'string', description: 'What would stay as it is, in a few words, e.g. "roof, purlins, bracing and loads"' },
        rebuild: { type: 'string', description: 'One short sentence: what would be built from scratch, e.g. "A new 20 × 40 m shed on concrete columns, with its loads"' },
        recommended: { type: 'string', enum: [...SCOPES], description: 'The one you recommend; modify unless the change reaches most of the structure' },
        interpretation,
      },
      required: ['modify', 'keep', 'rebuild', 'recommended', 'interpretation'],
    },
  };
}

export function scopeAnswerPrompt(request: string, spec: ScopeSpec, chosen: Scope): string {
  const what = chosen === 'modify'
    ? `The person chose to change only what they asked for: ${spec.modify}${spec.keep ? ` What stays as it is: ${spec.keep}.` : ''}`
    : `The person chose to build the model again from scratch with the change in it: ${spec.rebuild} Take from the model on the canvas everything the request does not change: its dimensions, spacing, supports, place and loads.`;
  return `${request}\n\n${what}\n\nDo it now; do not ask which way again.`;
}
