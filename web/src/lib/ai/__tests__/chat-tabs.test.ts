import { beforeEach, describe, expect, it, vi } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../store';
import { tabManager } from '../../store/tabs.svelte';
import { aiTabs } from '../chat-tabs.svelte';
import { quietDraftView, draftViewQuiet } from '../draft-view';
import { aiKeys } from '../keys.svelte';
import { planHandoff } from '../../plan-reading/handoff.svelte';
import * as archive from '../chat-archive';

const first = () => tabManager.tabs[0]!.id;

beforeEach(() => {
  vi.restoreAllMocks();
  uiStore.analysisMode = 'pro';
  modelStore.clear();
  historyStore.clear();
  tabManager.init();
  tabManager.syncCurrentTab();
  while (tabManager.tabs.length > 1) tabManager.discardTab(tabManager.tabs.at(-1)!.id);
  tabManager.restoreSession(JSON.parse(JSON.stringify([tabManager.tabs[0]])), first());
});

describe('a conversation with the AI for each tab', () => {
  it('a new tab starts with none, and each finds its own on coming back', () => {
    const a = aiTabs.current();
    a.messages.push({ role: 'user', text: 'Galpón de 24 m' });
    a.input = 'a medio escribir';
    a.pendingDraft = {};
    tabManager.createTab();
    const b = aiTabs.current();
    expect(b).not.toBe(a);
    expect([b.messages.length, b.input, b.pendingDraft, b.busy]).toEqual([0, '', null, false]);
    b.messages.push({ role: 'user', text: 'Una viga' });
    tabManager.switchTab(first());
    expect(aiTabs.current()).toBe(a);
    expect([a.messages.map((m) => m.text), a.input, a.busy]).toEqual([['Galpón de 24 m'], 'a medio escribir', true]);
    tabManager.switchTab(tabManager.tabs[1]!.id);
    expect(aiTabs.current().messages.map((m) => m.text)).toEqual(['Una viga']);
  });

  it('a copy of a tab opened beside it starts its own', () => {
    aiTabs.current().messages.push({ role: 'user', text: 'x' });
    tabManager.openCopy('copia', modelStore.snapshot(), 'pro');
    expect(aiTabs.current().messages).toEqual([]);
  });

  it('an answer that changes the model waits until its tab is on screen, whatever the other one loads or edits', async () => {
    modelStore.addNode(0, 0, 0);
    const a = aiTabs.current();
    const { mark } = a;
    let landed: boolean | null = null;
    tabManager.createTab();
    void a.whenShown().then((here) => { landed = here; });
    modelStore.addNode(1, 1, 1);
    modelStore.clear();
    await Promise.resolve();
    expect(landed).toBeNull();
    tabManager.switchTab(first());
    await Promise.resolve();
    expect(landed).toBe(true);
    expect(modelStore.nodes.size).toBe(1);
    expect(a.mark, 'the same model as when it was asked').toEqual(mark);
    modelStore.clear();
    expect(a.mark.epoch, 'another project opened in the tab itself').not.toBe(mark.epoch);
  });

  it('keeps the same mark over several visits', () => {
    const a = aiTabs.current();
    const { mark } = a;
    tabManager.createTab();
    for (let i = 0; i < 3; i++) {
      tabManager.switchTab(first());
      expect(a.mark).toEqual(mark);
      tabManager.switchTab(tabManager.tabs[1]!.id);
      modelStore.addNode(i, 0, 0);
      expect(a.mark).toEqual(mark);
    }
  });

  it('work that reads the model runs again when its tab was left in the middle, and never answers from another\'s', async () => {
    const a = aiTabs.current();
    modelStore.addNode(0, 0, 0);
    const gates: Array<() => void> = [];
    const read = a.onScreen(async () => {
      await new Promise<void>((go) => gates.push(go));
      return modelStore.nodes.size;
    });
    await vi.waitFor(() => expect(gates).toHaveLength(1));
    tabManager.createTab();
    gates[0]!();
    await new Promise((r) => setTimeout(r));
    expect(gates).toHaveLength(1);
    tabManager.switchTab(first());
    await vi.waitFor(() => expect(gates).toHaveLength(2));
    gates[1]!();
    expect(await read).toEqual({ value: 1 });
  });

  it('closing a tab cuts its request, keeps what was said and answers nobody', async () => {
    const stored = vi.spyOn(archive, 'storeChat');
    tabManager.createTab();
    const b = aiTabs.current();
    b.messages.push({ role: 'user', text: 'Una torre' });
    const ac = new AbortController();
    b.abortController = ac;
    const review = new AbortController();
    b.reviewAbort = review;
    planHandoff.send(b.tabId, 'x', 'x', {} as never);
    const id = b.tabId;
    tabManager.switchTab(first());
    const waiting = b.whenShown();
    const work = b.onScreen(async () => 1);
    tabManager.discardTab(id);
    expect(await waiting).toBe(false);
    expect(await work).toBeNull();
    expect([ac.signal.aborted, review.signal.aborted]).toEqual([true, true]);
    expect(planHandoff.pending, 'a drawing sent to it is not kept').toBeNull();
    expect(b.closed).toBe(true);
    expect(aiTabs.openIds()).not.toContain(b.id);
    stored.mockRestore();
  });

  it('a session opened over the tabs starts every conversation afresh, even in a tab of the same id', () => {
    const a = aiTabs.current();
    a.pendingDraft = {};
    const key = aiTabs.panelKey;
    tabManager.restoreSession(JSON.parse(JSON.stringify(tabManager.tabs)), first());
    expect(a.closed).toBe(true);
    expect(aiTabs.current()).not.toBe(a);
    expect(aiTabs.current().busy).toBe(false);
    expect(aiTabs.panelKey).not.toBe(key);
  });
});

describe('what a draft changes of the view', () => {
  it('stays with its tab: neither the next tab nor what is saved has its labels and loads hidden', () => {
    uiStore.showNodeLabels3D = true;
    uiStore.showLoads3D = true;
    aiTabs.current().pendingDraft = {};
    quietDraftView();
    expect(uiStore.showLoads3D).toBe(false);
    tabManager.syncCurrentTab();
    expect(tabManager.activeTab).toMatchObject({ showNodeLabels3D: true, showLoads3D: true });
    expect(draftViewQuiet()).toBe(true);
    tabManager.createTab();
    expect([uiStore.showNodeLabels3D, uiStore.showLoads3D, draftViewQuiet()]).toEqual([true, true, false]);
    uiStore.showLoads3D = false;
    tabManager.switchTab(first());
    expect([uiStore.showNodeLabels3D, uiStore.showLoads3D]).toEqual([true, true]);
  });

  it('the self-weight a draft turned on is not handed to a new tab', () => {
    uiStore.analysisMode = '3d';
    uiStore.includeSelfWeight = false;
    const a = aiTabs.current();
    a.pendingDraft = {};
    a.selfWeightBeforeDraft = { on: false, caseId: null };
    uiStore.includeSelfWeight = true;
    tabManager.createTab();
    expect(uiStore.includeSelfWeight).toBe(false);
    expect(tabManager.activeTab!.includeSelfWeight).toBe(false);
    tabManager.switchTab(first());
    expect(uiStore.includeSelfWeight).toBe(true);
  });
});

describe('the one request the service takes at a time', () => {
  it('is named to the other tabs while it runs and no longer once it ends, failed or not; a key of one\'s own has no such limit', async () => {
    const a = aiTabs.current();
    tabManager.renameTab(first(), 'Galpón');
    tabManager.createTab();
    const b = aiTabs.current();
    const service = vi.spyOn(aiKeys, 'active', 'get').mockReturnValue({ provider: 'openrouter', apiKey: '', service: true } as never);
    let fail!: (e: Error) => void;
    const running = aiTabs.ask(a, () => new Promise((_, no) => { fail = no; }));
    expect(aiTabs.askingElsewhere(b)).toBe('Galpón');
    expect(aiTabs.askingElsewhere(a)).toBeNull();
    tabManager.renameTab(b.tabId, 'Galpón');
    expect(aiTabs.askingElsewhere(b), 'told apart when both are called the same').toBe('Galpón (1)');
    service.mockReturnValue({ provider: 'anthropic', apiKey: 'x' } as never);
    expect(aiTabs.askingElsewhere(b)).toBeNull();
    service.mockReturnValue({ provider: 'openrouter', apiKey: '', service: true } as never);
    fail(new Error('x'));
    await expect(running).rejects.toThrow('x');
    expect(aiTabs.askingElsewhere(b)).toBeNull();
  });
});
