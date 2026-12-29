import { beforeEach, describe, expect, it } from 'vitest';
import '../index';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import { tabManager } from '../tabs.svelte';
import { historyStore } from '../history.svelte';
import { projectKey } from '../project-key';
import { buildProjectFile, loadProject } from '../file';
import { aiTabs } from '../../ai/chat-tabs.svelte';

function beam(span: number): void {
  const a = modelStore.addNode(0, 0), b = modelStore.addNode(span, 0);
  modelStore.addElement(a, b);
  modelStore.addSupport(a, 'pinned');
  modelStore.addSupport(b, 'rollerX');
}

beforeEach(() => {
  uiStore.analysisMode = '2d';
  tabManager.init();
  modelStore.clear();
  historyStore.clear();
  beam(6);
});

describe('which project a tab holds', () => {
  it('is the same through edits and undo', () => {
    const key = projectKey.current;
    historyStore.pushState();
    modelStore.addNode(3, 2);
    expect(projectKey.current).toBe(key);
    historyStore.undo();
    expect(projectKey.current).toBe(key);
  });

  it('is another once the tab is emptied for a new project, and once a file is opened in it', async () => {
    const first = projectKey.current;
    const file = JSON.stringify(buildProjectFile());
    modelStore.clear();
    const second = projectKey.current;
    expect(second).not.toBe(first);
    await loadProject(new File([file], 'beam.ded', { type: 'application/json' }));
    expect(modelStore.nodes.size).toBe(2);
    expect(projectKey.current).not.toBe(second);
    expect(projectKey.current).not.toBe(first);
  });

  it('stays with its tab through a visit to another one', () => {
    const first = projectKey.current, firstTab = tabManager.activeTabId!;
    tabManager.createTab();
    const second = projectKey.current;
    expect(second).not.toBe(first);
    tabManager.switchTab(firstTab);
    expect(projectKey.current).toBe(first);
    expect(tabManager.tabs.find((tab) => tab.id !== firstTab)?.projectKey).toBe(second);
  });

  it('a tab kept before keys were is known by its id', () => {
    projectKey.adopt(undefined, 'tab-old');
    expect(projectKey.current).toBe('tab-old');
  });

  it('is what the conversation of the tab is kept with', () => {
    const chat = aiTabs.current();
    expect(chat.project).toBe(projectKey.current);
    const before = chat.project;
    modelStore.clear();
    expect(chat.project).not.toBe(before);
    expect(chat.project).toBe(projectKey.current);
  });
});
