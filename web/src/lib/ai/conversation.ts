import type { ConversationMessage } from './client';
import { MAX_MESSAGES, MAX_TEXT_BYTES, byteLength } from './capabilities/limits';
import type { AnyBuildingSpec, Assumption, EditableField } from './assumptions';

export interface ToolCall { name: string; input: Record<string, unknown> }

const BUILDING_TOOLS = new Set(['create_building', 'create_building_on_plan', 'create_shed', 'create_roof_truss', 'create_structure', 'create_footbridge', 'create_bridge', 'compare_shed_options', 'create_system', 'knowledge_brief']);
const TOOL_CALL = /^tool_call: ([A-Za-z_]+)\(([\s\S]*)\)$/;
/** Room left in a history entry for the notes added to it later. */
const TURN_BYTES = MAX_TEXT_BYTES - 1024;
/** What the history may take of a request, the system prompt and the current model taking the rest. */
export const HISTORY_BYTES = 160 * 1024;

/** The tool call a draft came from, as the provider recorded it in `rawAiResponse`. */
export function toolCallOf(raw: string | undefined): ToolCall | null {
  const m = raw ? TOOL_CALL.exec(raw.trim()) : null;
  if (!m) return null;
  try {
    const input = JSON.parse(m[2]!);
    return input && typeof input === 'object' && !Array.isArray(input) ? { name: m[1]!, input } : null;
  } catch {
    return null;
  }
}

export const isBuildingCall = (call: ToolCall | null): boolean => !!call && BUILDING_TOOLS.has(call.name);

const PARAM: Record<EditableField, [string, string?]> = {
  'column.b': ['column_section', 'b'], 'column.h': ['column_section', 'h'],
  'beam.b': ['beam_section', 'b'], 'beam.h': ['beam_section', 'h'],
  slabThickness: ['slab_thickness'], wallThickness: ['wall_thickness'],
  deadLoad: ['dead_load'], liveLoad: ['live_load'],
  windSpeed: ['site', 'wind_speed_m_s'], seismicZone: ['site', 'seismic_zone'],
};

function specValue(s: AnyBuildingSpec, f: EditableField): number | undefined {
  if (f === 'deadLoad') return s.deadLoad;
  if (f === 'liveLoad') return s.liveLoad;
  if (f === 'windSpeed' || f === 'seismicZone') {
    const site = (s as { site?: { windSpeed: number; seismicZone: number } }).site;
    return f === 'windSpeed' ? site?.windSpeed : site?.seismicZone;
  }
  if ('kind' in s) return undefined;
  if (f === 'slabThickness') return s.slabThickness;
  if (f === 'wallThickness') return s.wallThickness;
  const [part, dim] = f.split('.') as ['column' | 'beam', 'b' | 'h'];
  return s[part][dim];
}

/** The call with the values the person set by hand in the draft, so the AI starts from the draft they see. */
export function withHandEdits(call: ToolCall, spec: AnyBuildingSpec, edited: readonly string[]): ToolCall {
  const input: Record<string, unknown> = structuredClone(call.input);
  for (const f of edited as EditableField[]) {
    const v = specValue(spec, f);
    const path = PARAM[f];
    if (v === undefined || !path) continue;
    const [key, dim] = path;
    if (dim) input[key] = { ...((input[key] as Record<string, unknown> | undefined) ?? {}), [dim]: v };
    else input[key] = v;
  }
  return { ...call, input };
}

/** What the AI keeps of a draft it made: its words, and for a building the parameters it can start a correction from. */
export function draftTurn(message: string, call: ToolCall | null, edited: readonly string[] = []): string {
  const text = message.trim();
  if (!call) return text;
  if (call.name === 'ask_before_building') return `${text}\n\n[You asked before building: ${JSON.stringify(call.input)}]`;
  if (!isBuildingCall(call)) return `${text}\n\n[You drafted this with the ${call.name} tool.]`;
  const hand = edited.length
    ? ` The person then set ${[...new Set((edited as EditableField[]).map((f) => PARAM[f]?.[0]).filter(Boolean))].join(', ')} by hand; these parameters already hold their values, keep them.`
    : '';
  const full = `${text}\n\n[You drafted this with the ${call.name} tool and these parameters.${hand}\n${JSON.stringify(call.input)}]`;
  return byteLength(full) <= TURN_BYTES ? full : `${text}\n\n[You drafted this with the ${call.name} tool; its parameters are too long to repeat here.]`;
}

/** The AI's turn for a call the app refused: the call as made, cut to fit, and why it was refused, so the next request can correct it. */
export function failedCallTurn(raw: string, error: string): string {
  const call = toolCallOf(raw);
  const why = `[The app could not use this and drew nothing: ${error.replace(/\s+/g, ' ').trim()}. Correct the call rather than start over.]`;
  if (!call) return `${raw.trim()}\n${why}`;
  const input = JSON.stringify(call.input);
  const room = TURN_BYTES - byteLength(why) - 128;
  const shown = byteLength(input) <= room ? input : `${input.slice(0, Math.max(0, room))}…`;
  return `[You called ${call.name} with ${shown}]\n${why}`;
}

/** The person's correction to a draft that is not applied yet, as sent to the AI. */
export function correctionPrompt(text: string, building: boolean, checks: readonly string[] = []): string {
  const found = checks.length ? `\n\nThe app's checks found these problems in the draft (member and node ids in brackets):\n${checks.map((c) => `- ${c}`).join('\n')}` : '';
  const what = building
    ? 'Call the same tool again with the complete corrected parameters: change what the correction asks and keep everything else as it is.'
    : 'Change the draft as asked with edit_model or another edit tool, sending only what changes, and keep everything else as it is; do not write the whole model again.';
  const where = building ? 'the draft you just made' : 'the draft on the canvas, which is the current model you are given';
  return `The person is correcting ${where}. It is not applied yet.\n\nTheir correction:\n${text}${found}\n\n${what} If they only ask a question, answer it in plain text, without Markdown, and build nothing.`;
}

/** A request to fix what the review of the applied model found, on the model as it is now, with its results in numbers. */
export function reviewPrompt(text: string, findings: readonly string[], digest = ''): string {
  const numbers = digest ? `\n\nThe solved model in numbers:\n${digest}` : '';
  return `${text}\n\nThe review of the model on the canvas, after solving it, found (member and node ids in brackets):\n${findings.map((f) => `- ${f}`).join('\n')}${numbers}\n\nFix these on the current model: change part of it with edit_model or the other edit tools, or build it again with corrected parameters when it came from a generator. Keep everything else as it is, and say what you changed and why.`;
}

/** A turn too long to send, its middle left out: the notes on what became of a draft are at its end. */
function clipTurn(content: string): string {
  const bytes = new TextEncoder().encode(content);
  const read = (part: Uint8Array) => new TextDecoder().decode(part).replace(/^\uFFFD+|\uFFFD+$/g, '');
  return `${read(bytes.slice(0, TURN_BYTES - 1024))}\n[…]\n${read(bytes.slice(-1024))}`;
}

/** The newest turns that fit a request, whole exchanges only, starting with the person's. */
export function historyToSend(history: readonly ConversationMessage[], maxCount = MAX_MESSAGES, maxBytes = HISTORY_BYTES): ConversationMessage[] {
  let start = history.length, bytes = 0;
  const turns = history.map((m) => (byteLength(m.content) > MAX_TEXT_BYTES ? { ...m, content: clipTurn(m.content) } : m));
  while (start > 0) {
    const next = byteLength(turns[start - 1]!.content);
    if (history.length - start + 1 > maxCount || bytes + next > maxBytes) break;
    bytes += next;
    start--;
  }
  while (start < turns.length && turns[start]!.role !== 'user') start++;
  return turns.slice(start);
}

/** A note on what became of a draft, added to the AI's own turn so the next request knows. */
export function withNote(content: string, note: string): string {
  return `${content}\n[${note}]`;
}

export type DraftFate = 'applied' | 'discarded' | 'replaced';

export const NOTE: Record<DraftFate, string> = {
  applied: 'The person applied this draft to the model.',
  discarded: 'The person discarded this draft; it is not in the model.',
  replaced: 'The person asked for a correction; the corrected draft below replaces this one.',
};

/** The draft's assumptions with the values the person set by hand in the draft before still marked as theirs. */
export function carryHandEdits(list: Assumption[], before: readonly Assumption[], edited: readonly string[]): { list: Assumption[]; edited: string[] } {
  if (!edited.length) return { list, edited: [] };
  const prev = new Map(before.map((a) => [a.key, a]));
  const kept = new Set<string>();
  const out = list.map((a) => {
    const p = prev.get(a.key);
    const mine = a.edit?.filter((e) => edited.includes(e.field)) ?? [];
    const same = mine.length > 0 && mine.every((e) => p?.edit?.some((x) => x.field === e.field && Math.abs(x.value - e.value) < 1e-6));
    if (!same) return a;
    for (const e of mine) kept.add(e.field);
    return { ...a, source: 'message' as const };
  });
  return { list: out, edited: [...kept] };
}

/** Whether the message only asks to empty the model, so "borrar la losa del medio" is a request and not a reset. */
export function isClearCommand(text: string): boolean {
  return /^\s*(?:please\s+|por favor\s+)?(?:clean|clear|reset|limpiar|limpiá|limpia|limpar|borrar|borrá|borra|vaciar|vaciá|vacía|apagar)(?:\s+(?:todo|el modelo|la estructura|the model|everything|all|tudo|o modelo))?\s*[.!]*\s*$/i.test(text);
}
