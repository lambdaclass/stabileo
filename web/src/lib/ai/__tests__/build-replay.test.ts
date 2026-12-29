import { describe, it, expect, beforeEach, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import '../../store/index';
import { viewVisibility } from '../../store/view-state.svelte';
import { draftBuilding } from '../../pro/ai-building/draft';
import { parseBuildingSpec } from '../../pro/ai-building/spec';
import { buildReplay, finishReplay, playReplay, replayDuration, replaySteps } from '../build-replay.svelte';
import { countDraft, countedTotal } from '../stream-progress';
import { physicalPlates } from '../../store/physical-plates';

const all = (nx: number, ny: number) => {
  const cells: Array<[number, number]> = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) cells.push([i, j]);
  return cells;
};
const lines = (nx: number, ny: number) => [
  ...Array.from({ length: ny }, (_, j) => ({ from: [0, j], to: [nx - 1, j] })),
  ...Array.from({ length: nx }, (_, i) => ({ from: [i, 0], to: [i, ny - 1] })),
];
const twoStoreys = {
  axes_x: [0, 4, 8], axes_y: [0, 5],
  levels: [
    { name: 'PB', elevation: 0 },
    { name: 'P1', elevation: 3, columns: all(3, 2), beams: lines(3, 2), slabs: [[0, 0], [1, 0]] },
    { name: 'P2', elevation: 6, columns: all(3, 2), beams: lines(3, 2), slabs: [[0, 0]] },
  ],
  column_section: { b: 0.3, h: 0.3 }, beam_section: { b: 0.2, h: 0.45 }, slab_thickness: 0.12,
  dead_load: 2, live_load: 3,
};

type Kind = 'column' | 'beam' | 'slab';
const outlinedPlates = () => physicalPlates().filter((p) => (p.group.members.quads?.length ?? 0) + (p.group.members.plates?.length ?? 0) === 0).length;
function kindsInOrder(): Array<[number, Kind]> {
  const out: Array<[number, Kind]> = [];
  for (const step of replaySteps(1000)) {
    for (const id of step.elements) {
      const e = modelStore.elements.get(id)!;
      const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      out.push([Math.max(a.z ?? 0, b.z ?? 0), Math.abs((a.z ?? 0) - (b.z ?? 0)) > 0.05 ? 'column' : 'beam']);
    }
    for (const key of step.shells) {
      const id = Number(key.slice(1));
      const nodes = key[0] === 'P' ? modelStore.model.groups.get(id)!.members.nodes! : key[0] === 'p' ? modelStore.plates.get(id)!.nodes : modelStore.quads.get(id)!.nodes;
      out.push([Math.max(...nodes.map((n) => modelStore.nodes.get(n)!.z ?? 0)), 'slab']);
    }
  }
  return out;
}

describe('the order an AI draft is revealed in', () => {
  beforeEach(() => { finishReplay(); viewVisibility.showAll(); modelStore.clear(); historyStore.clear(); });

  it('goes up storey by storey: columns, then beams, then slabs, with every piece once', () => {
    draftBuilding(parseBuildingSpec(twoStoreys));
    const seq = kindsInOrder();
    expect(seq).toHaveLength(modelStore.elements.size + modelStore.quads.size + modelStore.plates.size + outlinedPlates());
    const rank = { column: 0, beam: 1, slab: 2 } as const;
    for (let i = 1; i < seq.length; i++) {
      const [z0, k0] = seq[i - 1]!, [z1, k1] = seq[i]!;
      expect(z1 > z0 || (z1 === z0 && rank[k1] >= rank[k0])).toBe(true);
    }
    expect(seq[0]).toEqual([3, 'column']);
    expect(seq.at(-1)).toEqual([6, 'slab']);
  });

  it('groups the pieces into at most the steps asked for', () => {
    draftBuilding(parseBuildingSpec(twoStoreys));
    const n = modelStore.elements.size + modelStore.quads.size + modelStore.plates.size + outlinedPlates();
    const steps = replaySteps(4);
    expect(steps.length).toBeLessThanOrEqual(4);
    expect(steps.reduce((k, s) => k + s.elements.length + s.shells.length, 0)).toBe(n);
  });

  it('a plane model rises along y', () => {
    const a = modelStore.addNode(0, 0), b = modelStore.addNode(0, 3), c = modelStore.addNode(4, 3), d = modelStore.addNode(4, 0);
    const beam = modelStore.addElement(b, c);
    const left = modelStore.addElement(a, b);
    const right = modelStore.addElement(d, c);
    expect(replaySteps(10).flatMap((s) => s.elements)).toEqual([left, right, beam]);
  });

  it('hides the draft and shows it back step by step, leaving nothing hidden and the model untouched', async () => {
    draftBuilding(parseBuildingSpec(twoStoreys));
    const before = JSON.stringify(modelStore.snapshot());
    const queue: Array<() => void> = [];
    const done = playReplay({ schedule: (fn) => queue.push(fn) });
    expect(buildReplay.playing).toBe(true);
    expect(buildReplay.shown).toBe(0);
    expect(viewVisibility.hidden?.elements.size).toBe(modelStore.elements.size);
    let last = 0, ticks = 0;
    while (queue.length) {
      queue.shift()!();
      ticks++;
      expect(buildReplay.shown).toBeGreaterThanOrEqual(last);
      last = buildReplay.shown;
    }
    await done;
    expect(ticks).toBeGreaterThan(1);
    expect(buildReplay.playing).toBe(false);
    expect(buildReplay.shown).toBe(buildReplay.total);
    expect(viewVisibility.active).toBe(false);
    expect(JSON.stringify(modelStore.snapshot())).toBe(before);
  });

  it('with a part, hides and shows only that, and counts it alone', async () => {
    draftBuilding(parseBuildingSpec(twoStoreys));
    const [a, b] = [...modelStore.elements.keys()], slab = [...modelStore.quads.keys()].map((id) => `q${id}`).concat([...modelStore.plates.keys()].map((id) => `p${id}`))[0];
    const only = { elements: new Set([a!, b!]), shells: new Set(slab ? [slab] : []) }, n = only.elements.size + only.shells.size;
    const queue: Array<() => void> = [];
    const done = playReplay({ schedule: (fn) => queue.push(fn), only });
    expect(buildReplay.total).toBe(n);
    expect([...viewVisibility.hidden!.elements].sort()).toEqual([a, b].sort());
    while (queue.length) {
      queue.shift()!();
      for (const id of viewVisibility.hidden?.elements ?? []) expect(only.elements.has(id)).toBe(true);
    }
    await done;
    expect(buildReplay.shown).toBe(n);
    expect(viewVisibility.active).toBe(false);
  });

  it('one piece alone is shown going up, and nothing new plays nothing', async () => {
    draftBuilding(parseBuildingSpec(twoStoreys));
    const [a] = [...modelStore.elements.keys()];
    void playReplay({ schedule: () => undefined, only: { elements: new Set([a!]), shells: new Set() } });
    expect([...viewVisibility.hidden!.elements]).toEqual([a]);
    finishReplay();
    await playReplay({ schedule: () => undefined, only: { elements: new Set(), shells: new Set() } });
    expect(buildReplay.playing).toBe(false);
    expect(viewVisibility.active).toBe(false);
  });

  it('finishReplay shows everything at once', async () => {
    draftBuilding(parseBuildingSpec(twoStoreys));
    const done = playReplay({ schedule: () => undefined });
    expect(viewVisibility.active).toBe(true);
    finishReplay();
    await done;
    expect(viewVisibility.active).toBe(false);
    expect(buildReplay.playing).toBe(false);
  });

  it('lasts between 0.9 and 3.2 s whatever the size', () => {
    expect(replayDuration(10)).toBe(900);
    expect(replayDuration(300)).toBe(1800);
    expect(replayDuration(50_000)).toBe(3200);
  });

  it('the setting is kept for the next visit', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
    buildReplay.live = false;
    expect(localStorage.getItem('stabileo-ai-live-build')).toBe('off');
    buildReplay.live = true;
    expect(localStorage.getItem('stabileo-ai-live-build')).toBe('on');
    vi.unstubAllGlobals();
  });
});

describe('the counts of a tool input written so far', () => {
  it('reads a grid building with its levels nesting the lists', () => {
    expect(countDraft(twoStoreys)).toMatchObject({ levels: 3, columns: 12, beams: 10, slabs: 3, walls: 0 });
  });

  it('reads a half-written input and a plan building and a snapshot', () => {
    expect(countDraft({ axes_x: [0, 4], levels: [{ name: 'P1', columns: [[0, 0], [1, 0]] }] })).toMatchObject({ levels: 1, columns: 2 });
    expect(countDraft({ columns: [{}, {}], walls: [{}], beams: [{}, {}, {}], slabs: [{}], stairs: [{}] })).toMatchObject({ columns: 2, walls: 1, beams: 3, slabs: 1, stairs: 1 });
    expect(countDraft({ levels: [{ name: 'PB' }, { name: 'P1' }], beams: [{ levels: ['P1', 'P2'] }, { levels: ['P1'] }] }), 'a beam\'s level names are not levels').toMatchObject({ levels: 2, beams: 2 });
    const snap = countDraft({ snapshot: { nodes: [{}, {}, {}], elements: [{}, {}] } });
    expect(snap).toMatchObject({ nodes: 3, elements: 2 });
    expect(countedTotal(snap)).toBe(5);
    expect(countDraft(null)).toMatchObject({ columns: 0 });
  });
});
