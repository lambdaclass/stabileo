/**
 * The panel's modes, picked in the composer or with a leading slash. Auto leaves the intent to
 * the AI; the others hold it to one: Model always answers with a tool, Ask never touches the model,
 * Review runs the app's review of the solved model.
 */
export type AiMode = 'auto' | 'build' | 'review' | 'ask';
export const AI_MODES: readonly AiMode[] = ['auto', 'build', 'review', 'ask'];

const SLASH: Record<string, AiMode> = {
  auto: 'auto',
  modelar: 'build', model: 'build', build: 'build', construir: 'build', modelo: 'build', modeler: 'build', modellieren: 'build',
  revisar: 'review', review: 'review', revisao: 'review', 'revisão': 'review', verificar: 'review', check: 'review', prüfen: 'review', vérifier: 'review',
  preguntar: 'ask', ask: 'ask', consultar: 'ask', explicar: 'ask', explain: 'ask', perguntar: 'ask', fragen: 'ask', demander: 'ask',
};

/** A leading `/word` naming a mode, and the text after it; null when the text does not start with one. */
export function slashMode(text: string): { mode: AiMode; rest: string } | null {
  const m = /^\/([\p{L}]+)(?:\s+|$)/u.exec(text.trim());
  if (!m) return null;
  const mode = SLASH[m[1]!.toLowerCase()];
  return mode ? { mode, rest: text.trim().slice(m[0].length).trim() } : null;
}

/** What a chosen mode adds to the person's message, so the model holds to it. */
export const MODE_NOTE: Record<'build' | 'ask', string> = {
  build: 'The person chose the Model mode: answer with a tool call that builds or changes the model, or that runs the app (use_app). Ask with ask_before_building only when a decisive datum is missing.',
  ask: 'The person chose the Ask mode: answer in plain text only. Do not build or change anything, even if the message reads like a request to: then say that you do it as soon as they choose the Auto mode, not how to do it by hand.',
};
