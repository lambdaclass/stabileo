import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { KEPT_CHATS, forgetChat, ofProject, savedChat, storeChat, storedChats, type SavedChat } from '../chat-archive';
import { AiChatSession } from '../chat-session.svelte';
import { pendingDrafts } from '../../store/pending-draft';

const live = {
  id: 'c1',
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

const chat = (id: string, updatedAt: number): SavedChat => ({ id, title: id, startedAt: 0, updatedAt, mode: 'auto', messages: [{ role: 'user', text: id }], history: [] });

describe('savedChat', () => {
  it('keeps the words, the fate of each draft and what the AI remembers, without pictures, drafts or a turn still running', () => {
    const s = savedChat(live as never, 42)!;
    expect(s).toEqual({
      id: 'c1', title: 'Galpón de 20 m de luz con puente grúa', startedAt: 1, updatedAt: 42, mode: 'ask',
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
  beforeEach(async () => { for (const who of [null, 'ana', 'ben']) for (const c of await storedChats(who)) await forgetChat(c.id); });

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

describe('whose conversations they are, and of which project', () => {
  beforeEach(async () => { for (const who of [null, 'ana', 'ben']) for (const c of await storedChats(who)) await forgetChat(c.id); });
  const placed = (id: string, updatedAt: number, owner: string | null, project: string): SavedChat => ({ ...chat(id, updatedAt), owner, project, projectName: `Project ${project}` });

  it('an account sees its own and none of another account, signed out or in', async () => {
    await storeChat(placed('of-ana', 1, 'ana', 't1'));
    await storeChat(placed('of-ben', 2, 'ben', 't1'));
    await storeChat(placed('of-nobody', 3, null, 't1'));
    expect((await storedChats('ana')).map((c) => c.id)).toEqual(['of-ana']);
    expect((await storedChats('ben')).map((c) => c.id)).toEqual(['of-ben']);
    expect((await storedChats(null)).map((c) => c.id)).toEqual(['of-nobody']);
  });

  it('a conversation kept before places were is still shown, to whoever uses the browser, and is of no project', async () => {
    await storeChat(chat('older', 1));
    for (const who of [null, 'ana']) expect((await storedChats(who)).map((c) => c.id)).toEqual(['older']);
    expect(ofProject((await storedChats(null))[0]!, 't1')).toBe(false);
    expect(ofProject(chat('older', 1), '')).toBe(false);
  });

  it('is of the project it was had in and of no other', () => {
    expect(ofProject(placed('a', 1, null, 't1'), 't1')).toBe(true);
    expect(ofProject(placed('a', 1, null, 't1'), 't2')).toBe(false);
  });

  it(`each account keeps its own latest ${KEPT_CHATS}`, async () => {
    for (let i = 0; i < KEPT_CHATS + 2; i++) await storeChat(placed(`a${i}`, i, 'ana', 't1'));
    await storeChat(placed('b0', 0, 'ben', 't1'));
    expect(await storedChats('ana')).toHaveLength(KEPT_CHATS);
    expect((await storedChats('ben')).map((c) => c.id)).toEqual(['b0']);
  });

  it('is kept with the account and project of the conversation', async () => {
    const kept: SavedChat[] = [];
    const session = new AiChatSession(async (c) => { kept.push(c); }, 'tab-7', undefined, () => ({ owner: 'ana', projectName: 'Shed 20 m' }));
    session.messages.push({ role: 'user', text: 'a shed' });
    await session.save();
    expect(kept[0]).toMatchObject({ owner: 'ana', project: 'tab-7', projectName: 'Shed 20 m' });
  });

  it('is kept with the project its tab holds when it is kept: another model in the same tab is another project', async () => {
    const kept: SavedChat[] = [];
    let held = 'project-a';
    const session = new AiChatSession(async (c) => { kept.push(c); }, 'tab-7', undefined, () => ({ owner: 'ana', project: held, projectName: 'Shed 20 m' }));
    session.messages.push({ role: 'user', text: 'a shed' });
    await session.save();
    expect(kept[0]).toMatchObject({ project: 'project-a' });
    expect(ofProject(kept[0]!, session.project)).toBe(true);

    held = 'project-b';
    expect(ofProject(kept[0]!, session.project), 'the same tab now holds another project').toBe(false);
  });

  it('a conversation kept before conversations had an owner is not counted against an account, nor dropped by its saves', async () => {
    await storeChat(chat('legacy', 1));
    for (let i = 0; i < KEPT_CHATS + 3; i++) await storeChat(placed(`a${i}`, 10 + i, 'ana', 't1'));
    const seen = await storedChats('ana');
    expect(seen.map((c) => c.id)).toContain('legacy');
    expect(seen.filter((c) => c.owner === 'ana')).toHaveLength(KEPT_CHATS);
    expect((await storedChats('ben')).map((c) => c.id)).toEqual(['legacy']);
  });

  it('a draft that waits when the account changes stays held as a draft: the model the tab had accepted is still the one to save', () => {
    const tabId = 'tab-draft';
    const session = new AiChatSession(async () => undefined, tabId, undefined, () => ({ owner: 'ana', projectName: 'Shed' }));
    const accepted = { nodes: [], elements: [] } as unknown as NonNullable<AiChatSession['accepted']>;
    session.messages.push({ role: 'user', text: 'a shed' }, { role: 'ai', text: 'a draft' });
    session.pendingDraft = { nodes: [[1, {}]] };
    session.pendingIndex = 1;
    session.accepted = accepted;
    session.selfWeightBeforeDraft = { on: false, caseId: null };

    session.followAccount('ben');
    expect(session.messages, 'nothing said under the first account stays').toEqual([]);
    expect(session.history).toEqual([]);
    expect(session.draftLeft).toBe(true);
    expect(session.busy, 'nothing is asked while it waits to be taken off').toBe(true);
    expect(pendingDrafts.acceptedIn(tabId)).toEqual({ model: accepted, selfWeight: { on: false, caseId: null } });
    session.close();
  });

  it('a session that closes takes only its own watch of the tab with it', () => {
    const tabId = 'tab-twice';
    const first = new AiChatSession(async () => undefined, tabId);
    const second = new AiChatSession(async () => undefined, tabId);
    const accepted = { nodes: [], elements: [] } as unknown as NonNullable<AiChatSession['accepted']>;
    second.pendingDraft = {};
    second.accepted = accepted;
    first.close();
    expect(pendingDrafts.acceptedIn(tabId)?.model).toBe(accepted);
    second.close();
    expect(pendingDrafts.acceptedIn(tabId)).toBeNull();
  });

  it('signing in takes up the conversation in course; leaving the account keeps it for its owner and starts another with nothing remembered', async () => {
    const kept: SavedChat[] = [];
    let account: string | null = null;
    const session = new AiChatSession(async (c) => { kept.push(c); }, 'tab-7', undefined, () => ({ owner: account, projectName: 'Shed' }));
    session.messages.push({ role: 'user', text: 'a shed' });
    session.history = [{ role: 'user', content: 'a shed' }, { role: 'assistant', content: 'done' }];
    const first = session.id;
    account = 'ana';
    session.followAccount('ana');
    expect(session.id).toBe(first);
    expect(session.owner).toBe('ana');
    expect(session.history).toHaveLength(2);

    account = null;
    session.followAccount(null);
    await Promise.resolve();
    expect(kept.at(-1)).toMatchObject({ id: first, owner: 'ana' });
    expect(session.id).not.toBe(first);
    expect(session.owner).toBeNull();
    expect(session.messages).toEqual([]);
    expect(session.history).toEqual([]);

    session.history = [{ role: 'user', content: 'signed out' }];
    session.messages.push({ role: 'user', text: 'signed out' });
    account = 'ben';
    session.followAccount('ben');
    expect(session.history, 'what nobody signed in said is taken up by who signs in').toHaveLength(1);
    account = 'ana';
    session.followAccount('ana');
    expect(session.history, 'and does not pass from one account to another').toEqual([]);
  });
});
