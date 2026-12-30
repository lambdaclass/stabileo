import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t, tp } from '../../i18n';
import { modelStore, uiStore } from '../../store';
import { offerStudy } from '../../store/study-runs';
import { appCommands, commandDocs } from '../app-control';
import { MAX_APP_TURNS, runAppTurn } from '../app-turn';
import { parseAppCall } from '../capabilities/app-tool';
import type { AiChatSession } from '../chat-session.svelte';

const labelOf = (id: string): string => appCommands().find((c) => c.id === id)!.label;
type Said = { role: string; tone?: string; text: string; detail?: string };
const chatOn = (shown = true) => ({ shown, messages: [] as Said[] });
const host = { draft: false, apply: vi.fn(async () => ({ ok: true })), discard: vi.fn() };
const turn = (chat: ReturnType<typeof chatOn>, steps: unknown[], then: string | undefined, n = 0, signal?: AbortSignal) =>
  runAppTurn(chat as unknown as AiChatSession, parseAppCall({ steps, then }, commandDocs()), host, n, signal);

beforeEach(async () => {
  uiStore.analysisMode = 'pro';
  modelStore.clear();
  await modelStore.loadExample('3d-portal-frame');
});
afterEach(() => { uiStore.analysisMode = '3d'; modelStore.clear(); });

describe('one round of the assistant running the app', () => {
  it('tells the person what ran, once each, and goes on only when it has more to do', async () => {
    const chat = chatOn();
    expect(await turn(chat, ['nodes', 'nodes'], undefined)).toBeNull();
    expect(chat.messages).toHaveLength(1);
    expect(chat.messages[0]).toMatchObject({ role: 'system', tone: 'success' });
    expect(chat.messages[0]!.text).toBe(tp('ai.app.done', { list: labelOf('nodes') }));
    expect(await turn(chatOn(), ['nodes'], 'say how many')).toContain('- nodes: done');
  });

  it('a step that failed is shown with its reason and handed back to be put right, asked to go on or not', async () => {
    const gone = offerStudy('modal', () => ({ ok: false, error: 'No mass' }));
    const chat = chatOn();
    const next = await turn(chat, ['modal'], undefined);
    gone();
    expect(chat.messages).toEqual([expect.objectContaining({ tone: 'error', detail: 'No mass' })]);
    expect(chat.messages[0]!.text).toBe(tp('ai.app.failed', { name: labelOf('modal') }));
    expect(next).toContain('- modal: FAILED, the app said: No mass');
  });

  it('stops after its rounds, and when the person went to another tab', async () => {
    expect(await turn(chatOn(), ['nodes'], 'go on', MAX_APP_TURNS - 1)).not.toBeNull();
    expect(await turn(chatOn(), ['nodes'], 'go on', MAX_APP_TURNS)).toBeNull();
    expect(await turn(chatOn(false), ['nodes'], 'go on')).toBeNull();
  });

  it('out of rounds with something still to be told, the app says so and that nothing of it is verified; with nothing left to tell it says nothing more', async () => {
    const left = chatOn();
    expect(await turn(left, ['nodes'], 'go on', MAX_APP_TURNS)).toBeNull();
    expect(left.messages.map((m) => [m.tone, m.text])).toEqual([['success', tp('ai.app.done', { list: labelOf('nodes') })], ['warning', t('ai.app.outOfRounds')]]);
    const gone = offerStudy('modal', () => ({ ok: false, error: 'No mass' }));
    const failed = chatOn();
    expect(await turn(failed, ['modal'], undefined, MAX_APP_TURNS)).toBeNull();
    gone();
    expect(failed.messages.at(-1)).toMatchObject({ tone: 'warning', text: t('ai.app.outOfRounds') });
    const done = chatOn();
    expect(await turn(done, ['nodes'], undefined, MAX_APP_TURNS)).toBeNull();
    expect(done.messages.map((m) => m.tone)).toEqual(['success']);
    const away = chatOn(false);
    expect(await turn(away, ['nodes'], 'go on', MAX_APP_TURNS)).toBeNull();
    expect(away.messages.some((m) => m.text === t('ai.app.outOfRounds'))).toBe(false);
    expect(t('ai.app.outOfRounds')).not.toBe('ai.app.outOfRounds');
  });

  it('lets go at once of an analysis that takes long when the person stops it, and asks nothing more', async () => {
    const gone = offerStudy('harmonic', () => new Promise(() => {}));
    const chat = chatOn(), stop = new AbortController();
    const running = turn(chat, ['harmonic', 'nodes'], 'say the peak', 0, stop.signal);
    setTimeout(() => stop.abort(), 20);
    expect(await running).toBeNull();
    gone();
    expect(chat.messages).toEqual([expect.objectContaining({ tone: 'info', text: t('ai.requestCancelled') })]);
    expect(await turn(chatOn(), ['nodes'], 'go on', 0, stop.signal)).toBeNull();
  });
});
