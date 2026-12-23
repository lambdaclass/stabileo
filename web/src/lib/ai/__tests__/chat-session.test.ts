import { beforeEach, describe, it, expect } from 'vitest';
import { AiChatSession } from '../chat-session.svelte';
import type { SavedChat } from '../chat-archive';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { tabManager } from '../../store/tabs.svelte';
import '../../store/index';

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
    s.justApplied = true;
    s.comparedModels.set(1, []);
    await s.reset();
    expect(stored.map((c) => [c.id, c.title, c.messages.length, c.history.length, c.mode])).toEqual([[first, '¿Qué canto para 6 m?', 2, 2, 'ask']]);
    expect(s.id).not.toBe(first);
    expect([s.messages.length, s.history.length, s.mode, s.justApplied, s.comparedModels.size]).toEqual([0, 0, 'auto', false, 0]);
  });

  it('forgets the confirmed plan reading it was building from, fresh or taken up: a later build keeps to no reading it was not sent with', async () => {
    const { s } = session();
    const reading = { id: 'r', flights: [], top: [], unlaid: [], storeys: [], roofM: null };
    s.reading = reading;
    await s.reset();
    expect(s.reading).toBeNull();
    s.reading = reading;
    await s.resume({ id: 'old', owner: null, title: 'x', startedAt: 1, updatedAt: 2, mode: 'build', messages: [], history: [] });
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
      id: 'old', owner: null, title: 'Galpón', startedAt: 5, updatedAt: 9, mode: 'build',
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

  it('is busy while a draft waits or a request, a comparison, a review or a sizing runs', () => {
    const { s } = session();
    expect(s.busy).toBe(false);
    for (const set of [() => (s.pendingDraft = {}), () => (s.buildLoading = true), () => (s.comparing = true), () => (s.reviewing = true), () => (s.sizingIndex = 0)]) {
      set();
      expect(s.busy).toBe(true);
      s.pendingDraft = null; s.buildLoading = false; s.comparing = false; s.reviewing = false; s.sizingIndex = -1;
    }
  });
});

describe('the conversation and the account it is had under', () => {
  it('is closed and kept for its account when that account leaves, and the next one starts with nothing of it', () => {
    const { s, stored } = session();
    s.followAccount('ana');
    s.messages.push({ role: 'user', text: 'La torre del cliente' });
    s.history.push({ role: 'user', content: 'La torre del cliente' });
    s.input = 'a medio escribir';
    const abort = new AbortController();
    s.abortController = abort;
    s.followAccount(null);
    expect(stored.map((c) => [c.owner, c.title])).toEqual([['ana', 'La torre del cliente']]);
    expect([s.messages.length, s.history.length, s.input, s.owner, abort.signal.aborted]).toEqual([0, 0, '', null, true]);
    s.followAccount('beto');
    expect(s.messages).toHaveLength(0);
  });

  it('had before signing in goes on under the account', async () => {
    const { s, stored } = session();
    s.messages.push({ role: 'user', text: 'Una viga' });
    s.followAccount('ana');
    expect(s.messages).toHaveLength(1);
    await s.save();
    expect(stored.map((c) => c.owner)).toEqual(['ana']);
  });
});

describe('a draft and the tab it stands in', () => {
  beforeEach(() => { tabManager.init(); modelStore.clear(); historyStore.clear(); });
  const place = (s: AiChatSession) => {
    modelStore.batch(() => { modelStore.addNode(0, 0, 0); modelStore.addNode(3, 0, 0); });
    s.pendingDraft = { nodes: [] };
    s.pendingIndex = 0;
  };

  it('is not undone from another tab, and still can be from its own', () => {
    const { s } = session();
    place(s);
    const home = tabManager.activeTabId!;
    expect(s.draftHere).toBe(true);
    tabManager.createTab();
    modelStore.addNode(9, 9, 0);
    s.undoDraft();
    s.releaseLostDraft();
    expect([s.draftHere, modelStore.nodes.size, !!s.pendingDraft]).toEqual([false, 1, true]);
    tabManager.switchTab(home);
    expect([s.draftHere, modelStore.nodes.size]).toEqual([true, 2]);
    s.undoDraft();
    expect(modelStore.nodes.size).toBe(0);
  });

  it('goes whole, with what was edited on it since, and never takes a step from before it', () => {
    const { s } = session();
    modelStore.addNode(7, 7, 0);
    place(s);
    modelStore.addNode(5, 0, 0);
    s.undoDraft();
    expect([...modelStore.nodes.values()].map((n) => n.x)).toEqual([7]);
    s.releaseLostDraft();
    expect([s.pendingDraft, s.pendingIndex]).toEqual([null, -1]);
    s.undoDraft();
    expect(modelStore.nodes.size).toBe(1);
  });

  it('is let go once its tab is closed', () => {
    const { s } = session();
    place(s);
    const home = tabManager.activeTabId!;
    tabManager.createTab();
    tabManager.discardTab(home);
    s.releaseLostDraft();
    expect(s.pendingDraft).toBeNull();
  });
});
