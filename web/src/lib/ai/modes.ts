/**
 * The panel's modes, picked in the composer or with a leading slash. Auto leaves the intent to
 * the AI; the others hold it to one: Model builds, Modify only changes the model on the canvas,
 * Ask never touches it, Review runs the app's review of the solved model.
 */
import { i18n, t } from '../i18n';

export type AiMode = 'auto' | 'build' | 'modify' | 'review' | 'ask';
/** What a request to the AI may do, when the person said it by the mode they chose. */
export type AiIntent = 'build' | 'modify' | 'ask';
export const AI_MODES: readonly AiMode[] = ['auto', 'build', 'modify', 'review', 'ask'];

const SLASH: Record<string, AiMode> = {
  auto: 'auto',
  modelar: 'build', model: 'build', build: 'build', construir: 'build', modelo: 'build', modeler: 'build', modellieren: 'build',
  modificar: 'modify', modify: 'modify', cambiar: 'modify', change: 'modify', editar: 'modify', edit: 'modify', alterar: 'modify', mudar: 'modify', modifier: 'modify', changer: 'modify', ändern: 'modify', bearbeiten: 'modify', modificare: 'modify', cambiare: 'modify', wijzigen: 'modify', aanpassen: 'modify', değiştir: 'modify', düzenle: 'modify', módosítás: 'modify', módosít: 'modify', zmień: 'modify', edytuj: 'modify', ubah: 'modify', sửa: 'modify', 修改: 'modify', 変更: 'modify', 수정: 'modify',
  revisar: 'review', review: 'review', revisao: 'review', 'revisão': 'review', verificar: 'review', check: 'review', prüfen: 'review', vérifier: 'review',
  preguntar: 'ask', ask: 'ask', consultar: 'ask', explicar: 'ask', explain: 'ask', perguntar: 'ask', fragen: 'ask', demander: 'ask',
};

const SHOWN: ReadonlyArray<readonly [AiMode, string]> = [['build', 'ai.mode.build'], ['modify', 'ai.mode.modify'], ['review', 'ai.mode.review'], ['ask', 'ai.mode.ask']];
const firstWord = (s: string): string => /^[\p{L}]+/u.exec(s.trim().toLocaleLowerCase(i18n.locale))?.[0] ?? '';

/** The mode whose name on screen, in the language the app is in, starts with this word: what is shown can be typed. */
function modeShown(word: string): AiMode | undefined {
  const typed = firstWord(word);
  return typed ? SHOWN.find(([, key]) => firstWord(t(key)) === typed)?.[0] : undefined;
}

/** A leading `/word` naming a mode, and the text after it; null when the text does not start with one. */
export function slashMode(text: string): { mode: AiMode; rest: string } | null {
  const m = /^\/([\p{L}]+)(?:\s+|$)/u.exec(text.trim());
  if (!m) return null;
  const mode = SLASH[m[1]!.toLowerCase()] ?? modeShown(m[1]!);
  return mode ? { mode, rest: text.trim().slice(m[0].length).trim() } : null;
}

/** What a chosen mode adds to the person's message, so the model holds to it. */
export const MODE_NOTE: Record<AiIntent, string> = {
  build: 'The person chose the Model mode: answer with a tool call that builds or changes the model, or that runs the app (use_app). Ask with ask_before_building only when a decisive datum is missing.',
  modify: 'The person chose the Modify mode: do exactly what they ask on the model on the canvas, and nothing else. Whatever they did not mention stays as it is: geometry, sections, materials, supports, loads, load cases and combinations. Use edit_model or another edit tool, pick what to change with where, and never build the model again. Take out and add nodes, members, slabs, supports and loads only in the part the request is about. When the change needs something beside it to stand and carry its loads (a column under a new beam, the columns that carry a new crane, a section that no longer fits its material, a load that loses its member), do that too and say so in one sentence. What else you would improve, name it in one sentence as a suggestion and leave it as it is. A question is answered in plain text, and a request to calculate, check or show something with use_app.',
  ask: 'The person chose the Ask mode: answer in plain text only. Do not build or change anything, even if the message reads like a request to: then say that you do it as soon as they choose the Auto mode, not how to do it by hand.',
};

/** What the composer does with what was typed. */
export type Composed =
  | { do: 'mode'; mode: AiMode }
  | { do: 'review'; text: string }
  | { do: 'send'; text: string; intent?: AiIntent };

/**
 * What a message typed in the composer comes to, with the mode chosen and whether a draft waits.
 * A draft that waits is corrected by whatever is sent, in the way the draft itself was asked;
 * only a question (Ask) leaves it exactly as it is. A leading slash names the mode with a draft
 * too, and is never sent as part of the message.
 */
export function composed(raw: string, mode: AiMode, draftWaits: boolean): Composed {
  const slash = slashMode(raw);
  const chosen = slash?.mode ?? mode;
  const text = slash ? slash.rest : raw.trim();
  if (slash && !text && slash.mode !== 'review' && !draftWaits) return { do: 'mode', mode: slash.mode };
  if (draftWaits) return chosen === 'ask' ? { do: 'send', text, intent: 'ask' } : { do: 'send', text };
  if (chosen === 'review') return { do: 'review', text };
  return chosen === 'auto' ? { do: 'send', text } : { do: 'send', text, intent: chosen };
}
