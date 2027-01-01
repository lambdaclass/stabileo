import type { ConversationMessage } from './client';
import { MAX_MESSAGES, MAX_TEXT_BYTES, byteLength, promptLine } from './capabilities/limits';
import type { AnyBuildingSpec, Assumption, EditableField } from './assumptions';
import { siteInput, type Site } from './site';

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

const PARAM: Partial<Record<EditableField, [string, string?]>> = {
  'column.b': ['column_section', 'b'], 'column.h': ['column_section', 'h'],
  'beam.b': ['beam_section', 'b'], 'beam.h': ['beam_section', 'h'],
  slabThickness: ['slab_thickness'], wallThickness: ['wall_thickness'],
  deadLoad: ['dead_load'], liveLoad: ['live_load'],
};

const paramOf = (f: EditableField): [string, string?] | undefined => (f.startsWith('site.') ? ['site', f.slice(5)] : PARAM[f]);

function specValue(s: AnyBuildingSpec, f: EditableField): number | undefined {
  if (f === 'deadLoad') return s.deadLoad;
  if (f === 'liveLoad') return s.liveLoad;
  if (f.startsWith('site.')) {
    const site = (s as { site?: Site }).site;
    const v = site && siteInput(site)[f.slice(5)];
    return typeof v === 'number' ? v : undefined;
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
    const path = paramOf(f);
    if (v === undefined || !path) continue;
    const [key, dim] = path;
    if (dim) input[key] = { ...((input[key] as Record<string, unknown> | undefined) ?? {}), [dim]: v };
    else input[key] = v;
  }
  return { ...call, input };
}

/** How much of the app's own count of a change is kept with the turn that made it. */
const CHANGE_CHARS = 300;

/** What the AI keeps of a draft it made: its words, for an edit what the app counted that it changed, and for a building the parameters it can start a correction from. */
export function draftTurn(message: string, call: ToolCall | null, edited: readonly string[] = [], changed = ''): string {
  const text = message.trim();
  if (!call) return text;
  if (call.name === 'ask_before_building') return `${text}\n\n[You asked before building: ${JSON.stringify(call.input)}]`;
  if (!isBuildingCall(call)) {
    const what = promptLine(changed, CHANGE_CHARS);
    return `${text}\n\n[You drafted this with the ${call.name} tool.${what ? ` What it changed, as the app counted it: ${what}.` : ''}]`;
  }
  const hand = edited.length
    ? ` The person then set ${[...new Set((edited as EditableField[]).map((f) => paramOf(f)?.[0]).filter(Boolean))].join(', ')} by hand; these parameters already hold their values, keep them.`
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

/**
 * A request to fix what the review of the applied model found, on the model it was read on, with its
 * results in numbers. `asGenerated`: that model is still just as a generator built it, so the same
 * generator with corrected parameters gives it back with nothing else changed.
 */
export function reviewPrompt(text: string, findings: readonly string[], digest = '', asGenerated = false): string {
  const numbers = digest ? `\n\nThe solved model in numbers:\n${digest}` : '';
  const how = asGenerated
    ? 'Fix these on the current model: change part of it with edit_model or the other edit tools, or, since it is still exactly as you built it, call the same generator again with only the corrected parameters changed.'
    : 'Fix these on the current model with edit_model or the other edit tools, changing only what they ask; do not build it again.';
  return `${text}\n\nThe review of the model on the canvas, after solving it, found (member, node and shell ids in brackets):\n${findings.map((f) => `- ${f}`).join('\n')}${numbers}\n\n${how} Where a finding gives a size that verifies, use it. The steel profiles are sized after by the app's steel sheet: do not change them for their strength. Keep everything else as it is, and say what you changed and why.`;
}

/** A request to bring down what is far under its capacity, to the sizes the app found still verify. */
export function smallerPrompt(text: string, findings: readonly string[]): string {
  return `${text}\n\nThe app designed these elements again and found the smaller sizes they still verify with (member and shell ids in brackets):\n${findings.map((f) => `- ${f}`).join('\n')}\n\nGive them those sizes with edit_model, the same size to elements of one kind on one floor where that keeps the building regular and never a smaller one than found, a column never wider than the one under it. Keep everything else as it is, and say what you changed.`;
}

/** The newest turns that fit a request, whole exchanges only, starting with the person's. */
export function historyToSend(history: readonly ConversationMessage[], maxCount = MAX_MESSAGES, maxBytes = HISTORY_BYTES): ConversationMessage[] {
  let start = history.length, bytes = 0;
  while (start > 0) {
    const next = byteLength(history[start - 1]!.content);
    if (history.length - start + 1 > maxCount || bytes + next > maxBytes) break;
    bytes += next;
    start--;
  }
  while (start < history.length && history[start]!.role !== 'user') start++;
  return history.slice(start);
}

/** What is sent of a conversation and how many of its first messages no longer fit: the model is told on the first one that goes. */
export function sentHistory(history: readonly ConversationMessage[], maxCount = MAX_MESSAGES, maxBytes = HISTORY_BYTES): { messages: ConversationMessage[]; cut: number } {
  const messages = historyToSend(history, maxCount, maxBytes);
  const cut = history.length - messages.length;
  if (cut === 0 || messages.length === 0) return { messages, cut };
  const [first, ...rest] = messages;
  return { messages: [{ ...first!, content: `[The first ${cut} messages of this conversation no longer fit and are not here. If the person refers to something said in them, say that you no longer have it and ask.]\n\n${first!.content}` }, ...rest], cut };
}

/** A note on what became of a draft, added to the AI's own turn so the next request knows. */
export function withNote(content: string, note: string): string {
  return `${content}\n[${note}]`;
}

const RANKED = 'Ranked again by';

/** The objective the person last ranked a comparison by, in place of the one before. */
export const withRanking = (content: string, ranking: string): string =>
  withNote(content.split('\n').filter((line) => !line.startsWith(`[${RANKED} `)).join('\n'), `${RANKED} ${ranking}`);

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

/** Sent with a request again when its draft reached past what the person had selected. */
export function onlySelectionPrompt(text: string, asked: { elements: readonly number[]; nodes: readonly number[] }): string {
  const what = [asked.elements.length ? `members ${asked.elements.join(', ')}` : '', asked.nodes.length ? `nodes ${asked.nodes.join(', ')}` : ''].filter(Boolean).join(' and ');
  return `${text}\n\nThe person asked this of what they had selected on the canvas: ${what}. Change only those, with the supports and loads that stand on them, and leave every other member, support and load exactly as it is: do not change a section or a material that other members share, give the selected ones their own. If it cannot be done without changing something else, change nothing and say what and why in one sentence.`;
}
