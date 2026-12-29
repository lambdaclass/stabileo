import { modelStore } from '../store/model.svelte';
import { tabManager } from '../store/tabs.svelte';
import { uiStore } from '../store/ui.svelte';
import { tp } from '../i18n';
import { aiKeys } from './keys.svelte';
import { finishReplay } from './build-replay.svelte';
import { clearLivePreview } from './live-preview.svelte';
import { restoreDraftView } from './draft-view';
import { AiChatSession } from './chat-session.svelte';
import { planHandoff } from '../plan-reading/handoff.svelte';
import { authStore } from '../store/auth.svelte';
import { projectKey } from '../store/project-key';

const sessions = new Map<string, AiChatSession>();
let replaced = $state(0);
/** The tabs with a request on its way. */
let asking = $state<string[]>([]);

const mark = () => ({ epoch: modelStore.loadEpoch, version: modelStore.modelVersion });
const shown = () => sessions.get(tabManager.activeTabId ?? '');
/** The tab's name, with its place in the list when another has the same. */
function nameOf(tabId: string): string {
  const at = tabManager.tabs.findIndex((tab) => tab.id === tabId);
  const name = tabManager.tabs[at]?.name ?? '';
  return tabManager.tabs.some((tab, i) => i !== at && tab.name === name) ? `${name} (${at + 1})` : name;
}

/** The project a tab holds: the one on screen says its own, any other the one it was left with. */
const projectOf = (tabId: string): string => (tabId === tabManager.activeTabId ? projectKey.current : tabManager.tabs.find((tab) => tab.id === tabId)?.projectKey ?? tabId);

/** The conversation of each tab. The account and its tokens are one for all of them. */
export const aiTabs = {
  /** Changes with the tab on screen, and when a session is opened over the tabs: the panel is mounted again. */
  get panelKey(): string { return `${tabManager.activeTabId}|${replaced}`; },

  current(): AiChatSession {
    const id = tabManager.activeTabId ?? '';
    let chat = sessions.get(id);
    if (!chat) {
      chat = new AiChatSession(undefined, id, mark, () => ({ owner: authStore.account?.id ?? null, project: projectOf(id), projectName: nameOf(id) }));
      sessions.set(id, chat);
    }
    return chat;
  },

  /** The account in use changed: every conversation follows it. */
  followAccount(owner: string | null): void {
    for (const chat of sessions.values()) chat.followAccount(owner);
  },

  /** The conversations open in some tab: another one never takes them up. */
  openIds(): string[] { return [...sessions.values()].map((s) => s.id); },

  /** Runs a request to the AI for a tab, counted while it is on its way. */
  async ask<T>(chat: AiChatSession, run: () => Promise<T>): Promise<T> {
    asking = [...asking, chat.tabId];
    try {
      return await run();
    } finally {
      const at = asking.indexOf(chat.tabId);
      asking = asking.filter((_, i) => i !== at);
    }
  },

  /** The name of another tab whose request holds the account's one place in Stabileo's service; a key of one's own has no such limit. */
  askingElsewhere(chat: AiChatSession): string | null {
    const other = aiKeys.active?.service ? asking.find((id) => id !== chat.tabId) : undefined;
    return other === undefined ? null : nameOf(other);
  },

  /** Says, on whatever tab is on screen, that this one has its answer. */
  announce(chat: AiChatSession): void {
    if (!chat.shown && !chat.closed) uiStore.toast(tp('ai.tabs.answered', { name: nameOf(chat.tabId) }), 'info');
  },
};

function close(id: string): void {
  if (planHandoff.pending?.tab === id) planHandoff.take();
  sessions.get(id)?.close();
  sessions.delete(id);
}

tabManager.listen({
  leave() {
    finishReplay();
    clearLivePreview();
    restoreDraftView();
    shown()?.leave();
  },
  inherit() {
    const before = shown()?.selfWeightBeforeDraft;
    if (!before) return;
    uiStore.includeSelfWeight = before.on;
    uiStore.selfWeightCaseId = before.caseId;
  },
  arrive() { shown()?.arrive(); },
  close,
  replace() {
    for (const id of [...sessions.keys()]) close(id);
    replaced++;
  },
});
