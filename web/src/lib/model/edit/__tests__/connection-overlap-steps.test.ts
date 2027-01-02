/**
 * The overlap question and the undo steps around it.
 *
 * "Delete" on a member just drawn over another undoes the drawing: one step, with the nodes and
 * splits the drawing made. Anything else is not the drawing's to take back:
 *  - a question asked when a file is opened or a model imported is its own step, so Ctrl+Z after
 *    "Delete" goes back to the file as it was, duplicate and all, not to before the open;
 *  - an edit in between that takes an undo step without changing the analysed model (a named
 *    view, a footing, reinforcement) leaves the version alone, and "Delete" must not undo it;
 *  - a member edited in the table onto another: the one offered for deletion is the one edited,
 *    not the other, which was there first and carries its loads.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { uiStore } from '../../../store/ui.svelte';
import { connectionPrompt } from '../../../store/connection-prompt.svelte';
import { buildProjectFile, deserializeProject } from '../../../store/file';
import { askAboutNewMember, askAboutOverlaps, askAboutOverlapsInModel, askToConnectMember } from '../connection-questions';
import { t, setLocale, ensureLocale } from '../../../i18n';
import { compactLoses } from '../../../utils/url-sharing';
import { overlappingMemberPairs } from '../../../engine/model-diagnostics';
import { overlapCsvText } from '../../../export/overlap-csv';

beforeAll(async () => { await new Promise((r) => setTimeout(r, 0)); });
beforeEach(() => {
  uiStore.analysisMode = '2d';
  uiStore.clearSelection();
  modelStore.clear(); historyStore.clear(); connectionPrompt.clear();
});
afterEach(() => vi.unstubAllGlobals());

/** A beam 0→4 with its two nodes. */
function beam() {
  const a = modelStore.addNode(0, 0), b = modelStore.addNode(4, 0);
  return { a, b, beam: modelStore.addElement(a, b) };
}

describe('a model opened with a member doubled', () => {
  it('"Delete" is a step of its own: undo goes back to the file, not to before it was opened', () => {
    const { a, b } = beam();
    modelStore.addElement(b, a);
    const text = JSON.stringify(buildProjectFile());
    modelStore.clear(); historyStore.clear();

    expect(deserializeProject(text)).toBe(true);
    askAboutOverlapsInModel();
    expect(connectionPrompt.count).toBe(1);
    connectionPrompt.accept();
    expect(modelStore.elements.size).toBe(1);

    historyStore.undo();
    // The file as opened: both members.
    expect(modelStore.elements.size).toBe(2);
    historyStore.undo();
    expect(modelStore.elements.size).toBe(0);
  });
});

describe('a member drawn over another', () => {
  it('"Delete" right away undoes the drawing', () => {
    const { a, b } = beam();
    const drawn = modelStore.addElement(b, a);
    const steps = historyStore.undoCount;
    askAboutNewMember(drawn);
    connectionPrompt.accept();
    expect(modelStore.elements.has(drawn)).toBe(false);
    expect(modelStore.elements.size).toBe(1);
    // It took the drawing's step back rather than adding one.
    expect(historyStore.undoCount).toBe(steps - 1);
  });

  it('after an edit that takes a step without changing the model, "Delete" removes the member and keeps that edit', () => {
    const { a, b } = beam();
    const drawn = modelStore.addElement(b, a);
    askAboutNewMember(drawn);
    // A named view: undoable, and the analysed model (its version) does not change.
    const version = modelStore.modelVersion;
    modelStore.saveView('Front', { x: 0, y: -10, z: 0 }, { x: 0, y: 0, z: 0 });
    expect(modelStore.modelVersion).toBe(version);

    connectionPrompt.accept();
    expect(modelStore.elements.has(drawn)).toBe(false);
    expect(modelStore.model.views?.map((v) => v.name)).toEqual(['Front']);
  });
});

describe('a member edited in the table onto another', () => {
  /** What ElementsTable's node cell does. */
  function editInTable(id: number, end: 'i' | 'j', nodeId: number) {
    historyStore.pushState({ notifyMutation: false });
    modelStore.updateElement(id, end === 'i' ? { nodeI: nodeId } : { nodeJ: nodeId });
    askAboutOverlaps([id]);
  }

  it('offers to delete the member edited, not the one that was there', () => {
    // Member 1 edited onto member 2, which carries the load: member 1 is the one offered.
    const a = modelStore.addNode(0, 0), b = modelStore.addNode(4, 0), c = modelStore.addNode(0, 3);
    const first = modelStore.addElement(c, b);
    const second = modelStore.addElement(a, b);
    modelStore.addDistributedLoad(second, -10, -10);
    editInTable(first, 'i', a);
    expect(connectionPrompt.current?.accept).toBe(t('overlap.removeOne').replace('{b}', String(first)));
    connectionPrompt.accept();
    expect(modelStore.elements.has(first)).toBe(false);
    expect(modelStore.elements.has(second)).toBe(true);
    expect(modelStore.loads).toHaveLength(1);
  });

  it('the newer member edited onto the older: still the edited one', () => {
    const { b, beam: first } = beam();
    const c = modelStore.addNode(0, 3);
    const second = modelStore.addElement(c, b);
    editInTable(second, 'i', modelStore.elements.get(first)!.nodeI);
    expect(connectionPrompt.current?.accept).toBe(t('overlap.removeOne').replace('{b}', String(second)));
  });
});

describe('"Keep both"', () => {
  it('a member drawn over part of another and kept is then asked about its connections', () => {
    // A beam 0→6 and a member drawn 3→9 along it: its start lies on the beam, the beam's end on it.
    const a = modelStore.addNode(0, 0), b = modelStore.addNode(6, 0);
    modelStore.addElement(a, b);
    const c = modelStore.addNode(3, 0), d = modelStore.addNode(9, 0);
    const drawn = modelStore.addElement(c, d);
    askAboutNewMember(drawn);
    expect(connectionPrompt.current?.decline).toBe(t('overlap.keepBoth'));
    connectionPrompt.decline();
    // Not left floating: the connection question the overlap had held back.
    expect(connectionPrompt.current?.accept).toBe(t('connect.connect'));
    connectionPrompt.accept();
    expect(modelStore.elements.size).toBeGreaterThan(2);
  });

  it('is remembered with the model: opening it again does not ask again', () => {
    const { a, b } = beam();
    modelStore.addElement(b, a);
    let text = JSON.stringify(buildProjectFile());
    modelStore.clear(); historyStore.clear();

    deserializeProject(text);
    askAboutOverlapsInModel();
    expect(connectionPrompt.count).toBe(1);
    const steps = historyStore.undoCount, version = modelStore.modelVersion;
    connectionPrompt.decline();
    // Not an edit: no step, and the solve is not retired.
    expect(historyStore.undoCount).toBe(steps);
    expect(modelStore.modelVersion).toBe(version);

    text = JSON.stringify(buildProjectFile());
    connectionPrompt.clear();
    deserializeProject(text);
    askAboutOverlapsInModel();
    expect(connectionPrompt.count).toBe(0);
    // Another pair is still asked about.
    const c = modelStore.addNode(0, 3);
    const e1 = modelStore.addElement(a, c);
    modelStore.addElement(c, a);
    askAboutOverlapsInModel();
    expect(connectionPrompt.count).toBe(1);
    expect(connectionPrompt.current?.message).toContain(String(e1));
  });

  it('travels in a share link too', () => {
    const { a, b } = beam();
    modelStore.addElement(b, a);
    askAboutOverlapsInModel();
    connectionPrompt.decline();
    expect([...modelStore.elements.values()].some((e) => e.keptOver?.length)).toBe(true);
    // The compact link carries it, so it is not turned into a code link to keep it.
    expect(compactLoses(modelStore.snapshot())).toBe(false);
  });
});

function duplicatePairs(count: number, x0 = 0) {
  const pairs: Array<{ a: number; b: number }> = [];
  for (let i = 0; i < count; i++) {
    const x = x0 + i * 10;
    const n1 = modelStore.addNode(x, 0);
    const n2 = modelStore.addNode(x + 4, 0);
    const a = modelStore.addElement(n1, n2);
    const b = modelStore.addElement(n2, n1);
    pairs.push({ a, b });
  }
  return pairs;
}

function openDuplicated(count: number) {
  const pairs = duplicatePairs(count);
  const text = JSON.stringify(buildProjectFile());
  modelStore.clear(); historyStore.clear();
  deserializeProject(text);
  askAboutOverlapsInModel();
  return pairs;
}

describe('mass overlap actions', () => {
  it('"Delete all" removes every duplicate in one undo step and undo returns the opened file', () => {
    const pairs = openDuplicated(13);
    expect(connectionPrompt.count).toBe(13);
    expect(connectionPrompt.overlapCount()).toBe(13);
    connectionPrompt.acceptAllOverlaps();
    expect(modelStore.elements.size).toBe(13);
    for (const p of pairs) expect(modelStore.elements.has(p.b)).toBe(false);
    expect(connectionPrompt.count).toBe(0);
    expect(connectionPrompt.overlapCount()).toBe(0);
    expect(connectionPrompt.current).toBeNull();
    historyStore.undo();
    expect(modelStore.elements.size).toBe(26);
    historyStore.undo();
    expect(modelStore.elements.size).toBe(0);
  });

  it('"Keep all" marks every pair, keeps the undo stack and model version, and survives reopening', () => {
    const pairs = openDuplicated(13);
    const steps = historyStore.undoCount, version = modelStore.modelVersion;
    connectionPrompt.declineAllOverlaps();
    expect(historyStore.undoCount).toBe(steps);
    expect(modelStore.modelVersion).toBe(version);
    expect(connectionPrompt.count).toBe(0);
    expect(connectionPrompt.overlapCount()).toBe(0);
    for (const p of pairs) expect(modelStore.elements.get(p.b)?.keptOver).toContain(p.a);
    const saved = JSON.stringify(buildProjectFile());
    connectionPrompt.clear();
    modelStore.clear(); historyStore.clear();
    deserializeProject(saved);
    askAboutOverlapsInModel();
    expect(connectionPrompt.count).toBe(0);
    expect(compactLoses(modelStore.snapshot())).toBe(false);
  });

  it('single answers shrink the count and "Delete all" clears what remains', () => {
    openDuplicated(13);
    connectionPrompt.accept();
    connectionPrompt.accept();
    expect(connectionPrompt.count).toBe(11);
    expect(connectionPrompt.overlapCount()).toBe(11);
    connectionPrompt.acceptAllOverlaps();
    expect(connectionPrompt.count).toBe(0);
    expect(modelStore.elements.size).toBe(13);
  });

  it('mass actions touch only overlaps and leave connection questions in the queue', () => {
    const first = duplicatePairs(1, 0)[0]!;
    const second = duplicatePairs(1, 20)[0]!;
    const c = modelStore.addNode(2, -2), d = modelStore.addNode(2, 2);
    const post = modelStore.addElement(c, d);
    askToConnectMember(post);
    askAboutOverlapsInModel();
    expect(connectionPrompt.count).toBe(3);
    expect(connectionPrompt.overlapCount()).toBe(2);
    connectionPrompt.acceptAllOverlaps();
    expect(modelStore.elements.has(first.b)).toBe(false);
    expect(modelStore.elements.has(second.b)).toBe(false);
    expect(modelStore.elements.has(first.a)).toBe(true);
    expect(modelStore.elements.has(second.a)).toBe(true);
    expect(modelStore.elements.has(post)).toBe(true);
    expect(connectionPrompt.count).toBe(1);
    expect(connectionPrompt.overlapCount()).toBe(0);
    expect(connectionPrompt.current?.accept).toBe(t('connect.connect'));
  });

  it('"Keep all" in a mixed queue keeps connections and changes no undo step or version', () => {
    const pair = duplicatePairs(1, 0)[0]!;
    const c = modelStore.addNode(2, -2), d = modelStore.addNode(2, 2);
    const post = modelStore.addElement(c, d);
    askToConnectMember(post);
    askAboutOverlapsInModel();
    const steps = historyStore.undoCount, version = modelStore.modelVersion;
    connectionPrompt.declineAllOverlaps();
    expect(modelStore.elements.get(pair.b)?.keptOver).toContain(pair.a);
    expect(historyStore.undoCount).toBe(steps);
    expect(modelStore.modelVersion).toBe(version);
    expect(connectionPrompt.count).toBe(1);
    expect(connectionPrompt.overlapCount()).toBe(0);
    expect(connectionPrompt.current?.accept).toBe(t('connect.connect'));
  });

  it('one member in several pairs is removed once and its related questions all clear', () => {
    const n0 = modelStore.addNode(0, 0), n1 = modelStore.addNode(4, 0);
    const n2 = modelStore.addNode(6, 0), n3 = modelStore.addNode(8, 0);
    const keep = modelStore.addElement(n0, n1);
    modelStore.addElement(n0, n2);
    modelStore.addElement(n0, n3);
    askAboutOverlapsInModel();
    expect(connectionPrompt.overlapCount()).toBe(3);
    const remove = vi.spyOn(modelStore, 'removeElement');
    connectionPrompt.acceptAllOverlaps();
    expect(remove).toHaveBeenCalledTimes(2);
    remove.mockRestore();
    expect(modelStore.elements.size).toBe(1);
    expect(modelStore.elements.has(keep)).toBe(true);
    expect(connectionPrompt.count).toBe(0);
    historyStore.undo();
    expect(modelStore.elements.size).toBe(3);
  });

  it('skips stale questions and a second press with nothing left changes nothing', () => {
    const pairs = openDuplicated(3);
    const gone = pairs[1]!.b;
    modelStore.removeElement(gone);
    expect(connectionPrompt.count).toBe(2);
    expect(connectionPrompt.overlapCount()).toBe(2);
    connectionPrompt.acceptAllOverlaps();
    expect(connectionPrompt.count).toBe(0);
    expect(modelStore.elements.size).toBe(3);
    const steps = historyStore.undoCount, version = modelStore.modelVersion;
    connectionPrompt.acceptAllOverlaps();
    expect(historyStore.undoCount).toBe(steps);
    expect(modelStore.modelVersion).toBe(version);
    expect(modelStore.elements.size).toBe(3);
  });

  it('"Keep all" on a drawn member asks the connection question the overlap held back', () => {
    const a = modelStore.addNode(0, 0), b = modelStore.addNode(6, 0);
    modelStore.addElement(a, b);
    const c = modelStore.addNode(3, 0), d = modelStore.addNode(9, 0);
    const drawn = modelStore.addElement(c, d);
    askAboutNewMember(drawn);
    expect(connectionPrompt.overlapCount()).toBe(1);
    expect(connectionPrompt.current?.kind).toBe('overlap');
    expect(connectionPrompt.current?.focus?.elements).toContain(drawn);
    connectionPrompt.declineAllOverlaps();
    expect(connectionPrompt.overlapCount()).toBe(0);
    expect(connectionPrompt.current?.accept).toBe(t('connect.connect'));
    expect(modelStore.elements.get(drawn)?.keptOver?.length).toBe(1);
    connectionPrompt.accept();
    expect(modelStore.elements.size).toBeGreaterThan(2);
  });

  it('"Delete all" right after drawing takes the drawing back in one step', () => {
    const { b, beam: first } = beam();
    const drawn = modelStore.addElement(b, modelStore.elements.get(first)!.nodeI);
    const steps = historyStore.undoCount;
    askAboutNewMember(drawn);
    connectionPrompt.acceptAllOverlaps();
    expect(modelStore.elements.has(drawn)).toBe(false);
    expect(modelStore.elements.size).toBe(1);
    expect(historyStore.undoCount).toBe(steps - 1);
  });

  it('focus selects both members and fires zoom without touching the queue or model', () => {
    const pair = openDuplicated(1)[0]!;
    const win = new EventTarget();
    vi.stubGlobal('window', win);
    const framed = vi.fn();
    win.addEventListener('stabileo-zoom-to-selection', framed);
    const steps = historyStore.undoCount, version = modelStore.modelVersion;
    const count = connectionPrompt.count, at = connectionPrompt.index, current = connectionPrompt.current;
    connectionPrompt.focusCurrent();
    expect([...uiStore.selectedElements].sort((x, y) => x - y)).toEqual([pair.a, pair.b].sort((x, y) => x - y));
    expect(framed).toHaveBeenCalledOnce();
    expect(connectionPrompt.current).toBe(current);
    expect(connectionPrompt.count).toBe(count);
    expect(connectionPrompt.index).toBe(at);
    expect(historyStore.undoCount).toBe(steps);
    expect(modelStore.modelVersion).toBe(version);
    expect(modelStore.elements.size).toBe(2);
  });

  it('focus does nothing when the pair is gone', () => {
    const pair = openDuplicated(1)[0]!;
    const win = new EventTarget();
    vi.stubGlobal('window', win);
    const framed = vi.fn();
    win.addEventListener('stabileo-zoom-to-selection', framed);
    uiStore.clearSelection();
    modelStore.removeElement(pair.b);
    connectionPrompt.focusCurrent();
    expect(framed).not.toHaveBeenCalled();
    expect(uiStore.selectedElements.size).toBe(0);
  });

  it('the alternative answer deletes the other member instead', () => {
    const pair = openDuplicated(1)[0]!;
    expect(connectionPrompt.current?.alternative?.label).toBe(t('overlap.removeOne').replace('{b}', String(pair.a)));
    const steps = historyStore.undoCount;
    connectionPrompt.acceptAlternative();
    expect(modelStore.elements.has(pair.a)).toBe(false);
    expect(modelStore.elements.has(pair.b)).toBe(true);
    expect(connectionPrompt.count).toBe(0);
    expect(historyStore.undoCount).toBe(steps + 1);
    historyStore.undo();
    expect(modelStore.elements.size).toBe(2);
  });

  it('the alternative keeps an edited member and removes the one that was there', () => {
    const a = modelStore.addNode(0, 0), b = modelStore.addNode(4, 0), c = modelStore.addNode(0, 3);
    const first = modelStore.addElement(c, b);
    const second = modelStore.addElement(a, b);
    historyStore.pushState({ notifyMutation: false });
    modelStore.updateElement(first, { nodeI: a });
    askAboutOverlaps([first]);
    expect(connectionPrompt.current?.accept).toBe(t('overlap.removeOne').replace('{b}', String(first)));
    connectionPrompt.acceptAlternative();
    expect(modelStore.elements.has(first)).toBe(true);
    expect(modelStore.elements.has(second)).toBe(false);
    expect(connectionPrompt.count).toBe(0);
  });

  it('an open overlap question follows a language switch in its message and answers', async () => {
    await ensureLocale('ru');
    setLocale('ru');
    try {
      const pair = openDuplicated(1)[0]!;
      const q = connectionPrompt.current!;
      expect(q.message).toBe(t('overlap.duplicate').replace('{b}', String(pair.b)).replace('{a}', String(pair.a)));
      expect(q.accept).toBe(t('overlap.removeOne').replace('{b}', String(pair.b)));
      expect(q.decline).toBe(t('overlap.keepBoth'));
      expect(q.alternative?.label).toBe(t('overlap.removeOne').replace('{b}', String(pair.a)));

      setLocale('en');
      expect(q.message).toBe(`Member ${pair.b} repeats member ${pair.a}: it joins the same two nodes.`);
      expect(q.accept).toBe(`Delete member ${pair.b}`);
      expect(q.decline).toBe('Keep both');
      expect(q.alternative?.label).toBe(`Delete member ${pair.a}`);
      expect(connectionPrompt.current).toBe(q);
    } finally {
      setLocale('en');
    }
  });

  it('the CSV lists every overlap with both members, nodes, type, length and status', () => {
    const n0 = modelStore.addNode(0, 0), n1 = modelStore.addNode(4, 0);
    const first = modelStore.addElement(n0, n1);
    const n2 = modelStore.addNode(2, 0), n3 = modelStore.addNode(6, 0);
    const partial = modelStore.addElement(n2, n3);
    const duplicate = modelStore.addElement(n1, n0);
    modelStore.elements.get(partial)!.keptOver = [first];
    const pairs = overlappingMemberPairs(modelStore.elements, modelStore.nodes);
    const lines = overlapCsvText(pairs).split('\n');
    expect(pairs).toHaveLength(3);
    expect(lines).toHaveLength(pairs.length + 1);
    expect(lines[0]).toContain(t('overlap.csv.memberA'));
    expect(lines[0]).toContain(t('overlap.csv.memberB'));
    expect(lines[0]).toContain(t('overlap.csv.kept'));
    const duplicateRow = lines.find((l) => l.startsWith(`${first},${duplicate},`));
    expect(duplicateRow).toBeDefined();
    expect(duplicateRow).toContain(t('overlap.csv.duplicate'));
    expect(duplicateRow).toContain(`${n0}-${n1}`);
    expect(duplicateRow).toContain(`${n1}-${n0}`);
    expect(duplicateRow).toContain(t('overlap.csv.keptNo'));
    const partialRow = lines.find((l) => l.startsWith(`${first},${partial},`));
    expect(partialRow).toBeDefined();
    expect(partialRow).toContain(t('overlap.csv.partial'));
    expect(partialRow).toContain(t('overlap.csv.keptYes'));
    expect(partialRow).toContain(t('overlap.overlaps').replace('{b}', String(partial)).replace('{a}', String(first)).replace('{len}', '2 m'));
  });

  it('questions without a kind stay connection questions and are not counted as overlaps', () => {
    connectionPrompt.ask({
      message: 'Connect?', accept: 'Yes', decline: 'No', run: () => {},
    });
    expect(connectionPrompt.count).toBe(1);
    expect(connectionPrompt.overlapCount()).toBe(0);
    connectionPrompt.declineAllOverlaps();
    connectionPrompt.acceptAllOverlaps();
    expect(connectionPrompt.count).toBe(1);
  });
});
