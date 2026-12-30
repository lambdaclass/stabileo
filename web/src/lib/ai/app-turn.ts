import { t, tp } from '../i18n';
import { appFollowUp, type ChatHost, runApp } from './app-control';
import type { AppCall } from './capabilities/app-tool';
import type { AiChatSession } from './chat-session.svelte';

/** Steps, their numbers, and the assistant again on them: at most this many times for one request. */
export const MAX_APP_TURNS = 4;
const LAST_ROUND = 'This was the last round of steps for this request: answer the person now in words, with what came out and what was not verified. Call no tool.';

/** Runs what the assistant asked of the app and tells the person; answers with what to send it next, or null when that was all. */
export async function runAppTurn(chat: AiChatSession, call: AppCall, host: ChatHost, turn: number, signal?: AbortSignal): Promise<string | null> {
  const { done, ...report } = await runApp(call, host, () => chat.shown, signal);
  const failed = done.find((d) => !d.ok), ran = done.filter((d) => d.ok).map((d) => d.label);
  const sheets = done.some((d) => d.ok && !!d.data && ('testing' in d.data || 'notice' in d.data));
  if (ran.length) chat.messages.push({ role: 'system', tone: 'success', text: tp('ai.app.done', { list: [...new Set(ran)].join(' · ') }), ...(sheets ? { detail: t('rcSheets.testingNotice') } : {}) });
  if (failed) chat.messages.push({ role: 'system', tone: 'error', text: tp('ai.app.failed', { name: failed.label }), detail: failed.error ?? t('pro.unknownError') });
  if (signal?.aborted) { chat.messages.push({ role: 'system', tone: 'info', text: t('ai.requestCancelled') }); return null; }
  if (!chat.shown || (call.then === null && !failed && !report.read)) return null;
  if (turn >= MAX_APP_TURNS) { chat.messages.push({ role: 'system', tone: 'warning', text: t('ai.app.outOfRounds') }); return null; }
  const said = appFollowUp(call, { done, ...report });
  return turn + 1 >= MAX_APP_TURNS ? `${said}\n\n${LAST_ROUND}` : said;
}
