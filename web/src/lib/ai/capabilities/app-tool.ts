import { isPlainObject } from './actions';
import { type Kind, object } from './changes/kinds';
import { AiActionError } from './limits';
import type { ToolDef } from './registry';

export const APP_TOOL = 'use_app';
export const MAX_APP_STEPS = 12;

/** A command of the app as the assistant is told of it. */
export interface AppCommandDoc { id: string; says: string; takes?: Readonly<Record<string, Kind>>; needs?: readonly string[] }
export interface AppStep { command: string; settings: Record<string, unknown> }
export interface AppCall { steps: AppStep[]; then: string | null }

const shapeOf = (c: AppCommandDoc) => (c.takes ? object(c.takes, c.needs ?? []) : null);
const docOf = (c: AppCommandDoc): string => `${c.id}: ${c.says}${c.takes ? ` ${shapeOf(c)!.doc}` : ''}`;

export function appToolDefinition(commands: readonly AppCommandDoc[], interpretation: Record<string, unknown>): ToolDef {
  return {
    name: APP_TOOL,
    description: 'Use the app itself as the person would, on the model on the canvas: calculate, run any analysis, check and size steel, design concrete, show results, select, change what the view shows, undo, choose codes, open a panel, export. The steps run in order and stop at the first one that fails.',
    input_schema: {
      type: 'object',
      properties: {
        interpretation,
        steps: {
          type: 'array', minItems: 1, maxItems: MAX_APP_STEPS,
          items: { type: 'object', properties: { command: { type: 'string', enum: commands.map((c) => c.id) }, settings: { type: 'object', description: 'What the command takes, as listed in the instructions; leave out what the person did not say' } }, required: ['command'] },
        },
        then: { type: 'string', description: 'When the answer depends on what comes out (a value asked for, a change to decide on the results): what to do with it. The app sends you the numbers and you go on. Leave it out when doing the steps is all that was asked.' },
      },
      required: ['interpretation', 'steps'],
    },
  };
}

/** PRO where the Design stage is not offered: its sheets are listed and its detailing is not. */
const withoutDesignStage = (commands: readonly AppCommandDoc[]): boolean => commands.some((c) => c.id === 'steelSheets') && !commands.some((c) => c.id === 'detailing');
const NOT_HERE = '\nThis site has no Design stage: no detailing workspace, drawing sheets, listings, design notes, budget, collaboration or published versions. Asked for one of those, say it is not offered here; the sheets give the bars and their 3D view, the schedules, the steel order and the cut list.';

export const appToolPrompt = (commands: readonly AppCommandDoc[]): string => `

## The app's commands (use_app)
You can do anything the person can do in the app. Asked to calculate, analyse, check, size, show, open or undo something, call use_app: a button to press or a panel to open is yours, never left to them. A command told only by its place (Model › Draw › Nodes) opens that panel, or does what that button does.${withoutDesignStage(commands) ? NOT_HERE : ''}
${commands.map((c) => `- ${docOf(c)}`).join('\n')}`;

function fromText(v: unknown): unknown {
  if (typeof v !== 'string' || !/^\s*[[{]/.test(v)) return v;
  try { return JSON.parse(v); } catch { return v; }
}

export function parseAppCall(input: unknown, commands: readonly AppCommandDoc[]): AppCall {
  const o = isPlainObject(input) ? input : {}, steps = fromText(o.steps);
  if (!Array.isArray(steps) || !steps.length || steps.length > MAX_APP_STEPS) throw new AiActionError(`steps must be a list of 1 to ${MAX_APP_STEPS} commands`);
  return {
    steps: steps.map((raw, k): AppStep => {
      const s = fromText(raw), at = `steps[${k}]`;
      const step = typeof s === 'string' ? { command: s } : isPlainObject(s) ? s : {};
      const c = commands.find((x) => x.id === step.command);
      if (!c) throw new AiActionError(`${at}.command must be one of ${commands.map((x) => x.id).join(', ')}`);
      const given = fromText((step as Record<string, unknown>).settings) ?? {};
      const shape = shapeOf(c);
      if (!shape) {
        if (isPlainObject(given) && Object.keys(given).length) throw new AiActionError(`${at}: ${c.id} takes no settings`);
        return { command: c.id, settings: {} };
      }
      return { command: c.id, settings: shape.read(given, `${at}.settings`) };
    }),
    then: typeof o.then === 'string' && o.then.trim() ? o.then.trim().slice(0, 1000) : null,
  };
}
