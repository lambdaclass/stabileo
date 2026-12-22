import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { KEPT_CHATS, forgetChat, savedChat, storeChat, storedChats, type SavedChat } from '../chat-archive';

const live = {
  id: 'c1',
  owner: null,
  startedAt: 1,
  mode: 'ask' as const,
  messages: [
    { role: 'user' as const, text: '  Galpón   de 20 m de luz\ncon puente grúa ', images: [{ name: 'a.png', mediaType: 'image/png', data: 'AAAA' }] },
    { role: 'ai' as const, text: 'Armé un pórtico.', draft: { nodes: [] }, building: { kind: 'x' }, fate: 'applied' as const, meta: { modelUsed: 'm', latencyMs: 9, tokens: 3 }, rawAiResponse: 'tool_call: create_shed({})' },
    { role: 'system' as const, tone: 'success' as const, text: 'Aplicado.' },
    { role: 'ai' as const, text: 'Pensando…', isBuilding: true },
    { role: 'ai' as const, text: '', comparison: 'running' },
  ],
  history: [
    { role: 'user' as const, content: 'Galpón', images: [{ mediaType: 'image/png', data: 'AAAA' }] },
    { role: 'assistant' as const, content: 'Armé un pórtico.' },
  ],
};

const chat = (id: string, updatedAt: number, owner: string | null = null): SavedChat => ({ id, owner, title: id, startedAt: 0, updatedAt, mode: 'auto', messages: [{ role: 'user', text: id }], history: [] });

describe('savedChat', () => {
  it('keeps the words, the fate of each draft and what the AI remembers, without pictures, drafts or a turn still running', () => {
    const s = savedChat(live as never, 42)!;
    expect(s).toEqual({
      id: 'c1', owner: null, title: 'Galpón de 20 m de luz con puente grúa', startedAt: 1, updatedAt: 42, mode: 'ask',
      messages: [
        { role: 'user', text: '  Galpón   de 20 m de luz\ncon puente grúa ' },
        { role: 'ai', text: 'Armé un pórtico.', fate: 'applied', meta: { modelUsed: 'm', latencyMs: 9, tokens: 3 } },
        { role: 'system', tone: 'success', text: 'Aplicado.' },
      ],
      history: [{ role: 'user', content: 'Galpón' }, { role: 'assistant', content: 'Armé un pórtico.' }],
    });
    expect(JSON.stringify(s)).not.toContain('AAAA');
  });

  it('keeps nothing before the person wrote, and cuts a long title', () => {
    expect(savedChat({ ...live, messages: [{ role: 'system', text: 'hola' }] } as never)).toBeNull();
    const long = savedChat({ ...live, messages: [{ role: 'user', text: 'x'.repeat(200) }] } as never)!;
    expect(long.title).toHaveLength(80);
    expect(long.title.endsWith('…')).toBe(true);
  });
});

describe('the conversations kept on the device', () => {
  beforeEach(async () => { for (const c of await storedChats(null)) await forgetChat(c.id); });

  it('come back latest first, one per id, and one is forgotten on its own', async () => {
    await storeChat(chat('a', 1));
    await storeChat(chat('b', 3));
    await storeChat({ ...chat('a', 5), title: 'a again' });
    expect((await storedChats(null)).map((c) => [c.id, c.title])).toEqual([['a', 'a again'], ['b', 'b']]);
    await forgetChat('a');
    expect((await storedChats(null)).map((c) => c.id)).toEqual(['b']);
  });

  it(`keep the latest ${KEPT_CHATS}`, async () => {
    for (let i = 0; i < KEPT_CHATS + 4; i++) await storeChat(chat(`c${i}`, i));
    const kept = await storedChats(null);
    expect(kept).toHaveLength(KEPT_CHATS);
    expect(kept[0]!.id).toBe(`c${KEPT_CHATS + 3}`);
    expect(kept.at(-1)!.id).toBe('c4');
  });
});

describe('conversations of several accounts on one device', () => {
  it('are listed only to the account they were had under, and one account\'s do not push out another\'s', async () => {
    await storeChat(chat('ana-1', 1, 'ana'));
    await storeChat(chat('nobody-1', 2));
    for (let k = 0; k < KEPT_CHATS + 2; k++) await storeChat(chat(`beto-${k}`, 10 + k, 'beto'));
    expect((await storedChats('ana')).map((c) => c.id)).toEqual(['ana-1']);
    expect((await storedChats('beto')).every((c) => c.owner === 'beto')).toBe(true);
    expect(await storedChats('beto')).toHaveLength(KEPT_CHATS);
    expect((await storedChats(null)).some((c) => c.owner !== null)).toBe(false);
  });
});
