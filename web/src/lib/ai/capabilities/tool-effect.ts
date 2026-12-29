import { CREATE_SYSTEM_TOOL } from '../knowledge/system-tool';
import { APP_TOOL } from './app-tool';
import { ASK_TOOL } from './ask';
import type { AiIntent } from '../modes';
import { CHOOSE_SCOPE_TOOL, scopeToolDefinition } from './choose-scope';
import { AiActionError } from './limits';
import { editToolCatalog, INTERPRETATION, type ToolDef } from './registry';

/** What a tool does to the model on the canvas: puts another in its place, changes it, or leaves it alone. */
export type ToolEffect = 'replaces' | 'edits' | 'none';

const LEAVES_IT: ReadonlySet<string> = new Set([ASK_TOOL, APP_TOOL, CHOOSE_SCOPE_TOOL]);
const EDITS_IT: ReadonlySet<string> = new Set([...editToolCatalog().map((g) => g.action), 'edit_model', CREATE_SYSTEM_TOOL]);

export const toolEffect = (name: string): ToolEffect => (LEAVES_IT.has(name) ? 'none' : EDITS_IT.has(name) ? 'edits' : 'replaces');

/** The tools a request may use: none to ask, only those that keep the model to modify it, and the choice between the two ways when it is still open. `detached`: the model is not the one on the canvas, where the system tool draws. */
export function toolsFor(all: readonly ToolDef[], intent: AiIntent | undefined, mayAskScope: boolean, detached = false): ToolDef[] {
  if (intent === 'ask') return [];
  if (detached) return toolsFor(all.filter((t) => t.name !== CREATE_SYSTEM_TOOL), intent, mayAskScope);
  if (intent === 'modify') return all.filter((t) => toolEffect(t.name) !== 'replaces');
  return mayAskScope && !intent ? [...all, scopeToolDefinition(INTERPRETATION)] : [...all];
}

export const KEEP_THE_MODEL = 'the person asked only to change the model on the canvas, so it is never built again: change it with edit_model or the other edit tools, sending only what changes';

export function refuseReplacing(name: string): void {
  if (toolEffect(name) === 'replaces') throw new AiActionError(`${name} would put a whole new model in place of the one on the canvas; ${KEEP_THE_MODEL}`);
}
