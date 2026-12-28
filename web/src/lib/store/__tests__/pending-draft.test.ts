import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../index';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import { tabManager } from '../tabs.svelte';
import { historyStore, type ModelSnapshot } from '../history.svelte';
import { buildProjectFile, serializeProject } from '../file';
import { pendingDrafts, storedDraftTab } from '../pending-draft';
import { AiChatSession } from '../../ai/chat-session.svelte';
import { beginView, markViewLanded } from '../view-base.svelte';
import { resetSwitchBackup } from '../switch-2d';

const tab = () => tabManager.activeTabId ?? '';

function beam(span: number): void {
  const a = modelStore.addNode(0, 0), b = modelStore.addNode(span, 0);
  modelStore.addElement(a, b);
  modelStore.addSupport(a, 'pinned');
  modelStore.addSupport(b, 'rollerX');
}
const span = (snapshot: { nodes: Array<[number, { x: number }]> }) => Math.max(...snapshot.nodes.map(([, n]) => n.x));

let accepted: ModelSnapshot;

beforeEach(() => {
  uiStore.analysisMode = '2d';
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  historyStore.clear();
  beam(6);
  accepted = structuredClone(modelStore.snapshot());
});
afterEach(() => pendingDrafts.unwatch(tab()));

/** A 9 m beam put on the canvas over the accepted 6 m one, as a draft is. */
function draft(): void {
  historyStore.pushState();
  modelStore.clear();
  beam(9);
}

describe('what is saved while a draft waits on the canvas', () => {
  it('is the canvas when no draft waits', () => {
    expect(span(buildProjectFile().snapshot)).toBe(6);
    expect(pendingDrafts.acceptedIn(tab())).toBeNull();
  });

  it('is the model the tab had accepted, in the project file, its text and the saved tab', () => {
    draft();
    pendingDrafts.watch(tab(), () => ({ model: accepted, selfWeight: null }));
    expect(span(modelStore.snapshot())).toBe(9);
    expect(span(buildProjectFile().snapshot)).toBe(6);
    expect(span((JSON.parse(serializeProject()) as { snapshot: ModelSnapshot }).snapshot)).toBe(6);
    expect(span(buildProjectFile('canvas').snapshot), 'the canvas itself, when it is asked for by name').toBe(9);
    const kept = storedDraftTab({ id: tab(), modelSnapshot: modelStore.snapshot() });
    expect(span(kept.modelSnapshot)).toBe(6);
  });

  it('is the canvas again once the draft is applied or left', () => {
    draft();
    let waits = true;
    pendingDrafts.watch(tab(), () => (waits ? { model: accepted, selfWeight: null } : null));
    expect(span(buildProjectFile().snapshot)).toBe(6);
    waits = false;
    expect(span(buildProjectFile().snapshot)).toBe(9);
  });

  it('keeps the self-weight setting the tab had before a draft turned it on', () => {
    draft();
    uiStore.includeSelfWeight = true;
    pendingDrafts.watch(tab(), () => ({ model: accepted, selfWeight: { on: false, caseId: null } }));
    expect(buildProjectFile().includeSelfWeight).toBe(false);
    expect(storedDraftTab({ id: tab(), modelSnapshot: modelStore.snapshot(), includeSelfWeight: true })).toMatchObject({ includeSelfWeight: false });
  });

  it('with a view of a space model on screen, is the whole model the view came from, as it is with no draft', () => {
    modelStore.clear();
    historyStore.clear();
    uiStore.analysisMode = '3d';
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3), c = modelStore.addNode(4, 0, 3), d = modelStore.addNode(4, 5, 3);
    modelStore.addElement(a, b);
    modelStore.addElement(b, c);
    modelStore.addElement(c, d);
    beginView();
    modelStore.replaceModelData(new Map([...modelStore.nodes].filter(([id]) => id <= 3)), new Map([...modelStore.elements].filter(([, e]) => e.nodeI <= 3 && e.nodeJ <= 3)), new Map(modelStore.supports), [...modelStore.loads]);
    uiStore.analysisMode = '2d';
    markViewLanded();
    const view = structuredClone(modelStore.snapshot());
    expect(buildProjectFile().snapshot.nodes).toHaveLength(4);

    historyStore.pushState();
    modelStore.addNode(9, 0, 0);
    pendingDrafts.watch(tab(), () => ({ model: view, selfWeight: null }));
    const file = buildProjectFile();
    expect(file.snapshot.nodes, 'the draft on the view does not make the view the project').toHaveLength(4);
    expect(file.analysisMode).toBe('3d');
    expect(buildProjectFile('canvas').snapshot.nodes).toHaveLength(4);
    resetSwitchBackup();
  });

  it('leaves another tab as it is', () => {
    pendingDrafts.watch(tab(), () => ({ model: accepted, selfWeight: null }));
    const other = { id: 'another-tab', modelSnapshot: modelStore.snapshot() };
    expect(storedDraftTab(other)).toBe(other);
  });
});

describe('a conversation says which model its tab had accepted', () => {
  const keep = () => Promise.resolve();

  it('only while its draft waits, and no longer once the tab is closed', () => {
    const chat = new AiChatSession(keep, 'tab-under-test');
    expect(pendingDrafts.acceptedIn('tab-under-test')).toBeNull();
    chat.accepted = accepted;
    expect(pendingDrafts.acceptedIn('tab-under-test'), 'held but no draft yet').toBeNull();
    chat.pendingDraft = { nodes: [] };
    expect(pendingDrafts.acceptedIn('tab-under-test')?.model).toBe(accepted);
    chat.selfWeightBeforeDraft = { on: false, caseId: 2 };
    expect(pendingDrafts.acceptedIn('tab-under-test')?.selfWeight).toEqual({ on: false, caseId: 2 });
    chat.pendingDraft = null;
    expect(pendingDrafts.acceptedIn('tab-under-test')).toBeNull();
    chat.pendingDraft = { nodes: [] };
    chat.close();
    expect(pendingDrafts.acceptedIn('tab-under-test')).toBeNull();
  });
});
