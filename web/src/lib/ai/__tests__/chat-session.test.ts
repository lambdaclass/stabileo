import { describe, it, expect } from 'vitest';
import { AiChatSession } from '../chat-session.svelte';
import type { SavedChat } from '../chat-archive';

function session() {
  const stored: SavedChat[] = [];
  const s = new AiChatSession(async (c) => { stored.push(c); });
  return { s, stored };
}

describe('the conversation held outside the panel', () => {
  it('a fresh one keeps the one left first, and starts empty in auto with nothing remembered', async () => {
    const { s, stored } = session();
    const first = s.id;
    s.mode = 'ask';
    s.messages.push({ role: 'user', text: '¿Qué canto para 6 m?' }, { role: 'ai', text: 'Entre L/10 y L/12.' });
    s.history.push({ role: 'user', content: '¿Qué canto para 6 m?' }, { role: 'assistant', content: 'Entre L/10 y L/12.' });
    s.toReview = true;
    s.staleAsk = true;
    s.scope = 'modify';
    s.reviewed = { id: 1 } as never;
    s.beforeDraft = {};
    s.generatedAs = 'x';
    s.comparedModels.set(1, []);
    await s.reset();
    expect(stored.map((c) => [c.id, c.title, c.messages.length, c.history.length, c.mode])).toEqual([[first, '¿Qué canto para 6 m?', 2, 2, 'ask']]);
    expect(s.id).not.toBe(first);
    expect([s.messages.length, s.history.length, s.mode, s.toReview, s.comparedModels.size]).toEqual([0, 0, 'auto', false, 0]);
    expect([s.staleAsk, s.scope, s.reviewed, s.beforeDraft, s.generatedAs, s.solverOn]).toEqual([false, null, null, null, null, null]);
  });

  it('forgets the confirmed plan reading it was building from, fresh or taken up: a later build keeps to no reading it was not sent with', async () => {
    const { s } = session();
    const reading = { id: 'r', flights: [], top: [], unlaid: [], storeys: [], roofM: null };
    s.reading = reading;
    await s.reset();
    expect(s.reading).toBeNull();
    s.reading = reading;
    await s.resume({ id: 'old', title: 'x', startedAt: 1, updatedAt: 2, mode: 'build', messages: [], history: [] });
    expect(s.reading).toBeNull();
  });

  it('an empty one is not kept', async () => {
    const { s, stored } = session();
    await s.reset();
    expect(stored).toEqual([]);
  });

  it('a kept one is taken up with its words, what the AI remembers and its mode, as the next request will send it', async () => {
    const { s, stored } = session();
    s.messages.push({ role: 'user', text: 'otra cosa' });
    const kept: SavedChat = {
      id: 'old', title: 'Galpón', startedAt: 5, updatedAt: 9, mode: 'build',
      messages: [{ role: 'user', text: 'Galpón de 20 m' }, { role: 'ai', text: 'Listo.', fate: 'applied' }],
      history: [{ role: 'user', content: 'Galpón de 20 m' }, { role: 'assistant', content: 'Listo. [create_shed]' }],
    };
    await s.resume(kept);
    expect(stored.map((c) => c.title)).toEqual(['otra cosa']);
    expect([s.id, s.startedAt, s.mode, s.lastDescription, s.pendingIndex]).toEqual(['old', 5, 'build', 'Galpón de 20 m', -1]);
    expect(s.messages).toEqual(kept.messages);
    expect(s.history).toEqual(kept.history);
    s.messages.push({ role: 'user', text: 'más' });
    expect(kept.messages).toHaveLength(2);
  });

  it('a fresh one is told again when its history is cut', async () => {
    const { s } = session();
    s.messages.push({ role: 'user', text: 'a beam' });
    s.cutTold = true;
    await s.reset();
    expect(s.cutTold).toBe(false);
  });

  it('is busy while a draft waits or a request, a comparison, a review or a sizing runs', () => {
    const { s } = session();
    expect(s.busy).toBe(false);
    for (const set of [() => (s.pendingDraft = {}), () => (s.buildLoading = true), () => (s.comparing = true), () => (s.reviewing = true), () => (s.sizing = true), () => (s.applying = true)]) {
      set();
      expect(s.busy).toBe(true);
      s.pendingDraft = null; s.buildLoading = false; s.comparing = false; s.reviewing = false; s.sizing = false; s.applying = false;
    }
  });
});
