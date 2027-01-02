import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { architecture } from '../../store/architecture';
import { copyStorey } from '../copy-storey';
import { addWall, removeArchitecture } from '../edit-architecture';
import { addBeam, addColumn } from '../edit-structure';
import { currentNetwork, network, newSystem, saveSystem, updateRuns, removeSystem, storeyAt } from '../network/current';
import { pen } from '../network/pen.svelte';
import { networkTally } from '../network/tally';
import { currentBuilding, startBuilding } from '../project';
import { setStoreyHeight } from '../storey-height';
import { bimUi } from '../ui.svelte';

const level = (i: number) => currentBuilding().levels[i]!;
function draw(service: Parameters<typeof newSystem>[0]) {
  const s = newSystem(service, service);
  saveSystem(s); pen.from = null;
  bimUi.run = { systemId: s.id, h: 2.4, size: null };
  return s;
}
const lengths = () => currentNetwork().placed.runs.map((r) => Math.round(r.length * 1000) / 1000).sort((a, b) => a - b);

beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; pen.from = null;
  modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  startBuilding({ storeys: 3, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
  bimUi.levelId = level(0).id;
});

describe('the pen', () => {
  it('draws from tap to tap, each one undo step, and leaves no loose point', () => {
    draw('cold');
    pen.tap({ x: 0, y: 0 }); expect(network().joints).toEqual([]);
    pen.tap({ x: 4, y: 0 }); pen.tap({ x: 4, y: 2 });
    expect(lengths()).toEqual([2, 4]); expect(network().joints).toHaveLength(3);
    historyStore.undo();
    expect(lengths()).toEqual([4]); expect(pen.check()).toBe(false); expect(pen.from).toBeNull();
    historyStore.redo(); expect(lengths()).toEqual([2, 4]);
  });
  it('another height goes straight up, and a storey up carries on there', () => {
    draw('cold');
    pen.tap({ x: 0, y: 0 }); pen.tap({ x: 1, y: 0 }); pen.height(0.5);
    expect(lengths()).toEqual([1, 1.9]);
    expect(pen.storey(1)).toBe(true); expect(bimUi.levelId).toBe(level(1).id); expect(bimUi.run.h).toBe(0.5);
    pen.tap({ x: 1, y: 2 });
    expect(lengths()).toEqual([1, 1.9, 2, 3]);
    expect(currentNetwork().placed.runs.at(-1)!.b).toEqual([1, 2, level(1).z + 0.5]);
  });
  it('reaches a riser at the height it arrives with, and not at one of its ends', () => {
    draw('cold'); bimUi.run.h = 0.2;
    pen.tap({ x: 0, y: 0 }); pen.storey(1); pen.stop();
    bimUi.levelId = level(0).id; bimUi.run.h = 1.1;
    pen.tap({ x: 2, y: 0 }); pen.tap({ x: 0, y: 0 });
    expect(lengths()).toEqual([0.9, 2, 2.1]);
    bimUi.run.h = 2;
    pen.tap({ x: 0, y: 0 }); pen.tap({ x: 0, y: 1 });
    expect(currentNetwork().placed.runs.at(-1)!.b).toEqual([0, 1, 2]);
  });
  it('ends on a run already drawn, which it parts, and starts from one', () => {
    draw('gas');
    pen.tap({ x: 0, y: 0 }); pen.tap({ x: 6, y: 0 }); pen.stop(); bimUi.run.h = 2.4;
    pen.tap({ x: 2, y: 3 }); pen.tap({ x: 2, y: 0 });
    expect(pen.from).toBeNull(); expect(lengths()).toEqual([2, 3, 4]);
    pen.tap({ x: 5, y: 0 }); pen.tap({ x: 5, y: 1 });
    expect(lengths()).toEqual([1, 1, 2, 3, 3]);
    expect(currentNetwork().placed.fittings.filter((f) => f.kind === 'tee')).toHaveLength(2);
  });
});

describe('a network in the project', () => {
  it('a typical floor is copied with its branches, which join the riser on each storey', () => {
    draw('waste'); bimUi.run.h = -0.3;
    bimUi.levelId = level(1).id;
    pen.tap({ x: 1, y: 1 }); pen.storey(1); pen.storey(1); pen.stop();
    bimUi.levelId = level(1).id; bimUi.run.h = -0.3 + 0.02 * 2;
    pen.tap({ x: 3, y: 1 }); pen.tap({ x: 1, y: 1 });
    expect(lengths()).toEqual([2, 3, 3]);
    addWall({ a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, levelId: level(1).id, constructionId: 'bim-w10', topLevelId: level(2).id });
    const r = copyStorey(level(1).id, [level(2).id, level(3).id]);
    expect(r.architecture).toBe(4);
    expect(lengths()).toEqual([2, 2, 2, 3, 3]);
    expect(currentNetwork().placed.fittings.map((f) => f.kind).sort()).toEqual(['elbow', 'elbow', 'end', 'end', 'end', 'tee']);
    expect(currentNetwork().faults).toEqual([]);
    copyStorey(level(1).id, [level(2).id, level(3).id]);
    expect(lengths()).toEqual([2, 2, 2, 3, 3]);
  });
  it('a storey made higher takes its runs along and its riser grows', () => {
    draw('cold'); pen.tap({ x: 0, y: 0 }); pen.storey(1); pen.tap({ x: 2, y: 0 });
    expect(lengths()).toEqual([2, 3]);
    setStoreyHeight(level(0).id, 3.6);
    expect(lengths()).toEqual([2, 3.6]);
  });
  it('a beam in the way asks for a pass and a column cannot be crossed; taken down a little, the run clears the beam', () => {
    addColumn({ x: 0, y: 0 }, level(0).id, 0.3, 0.3); addColumn({ x: 6, y: 0 }, level(0).id, 0.3, 0.3); addBeam({ x: 0, y: 0 }, { x: 6, y: 0 }, level(1).id, 0.2, 0.5);
    draw('cold'); bimUi.run.h = 2.7;
    pen.tap({ x: 3, y: -1 }); pen.tap({ x: 3, y: 1 }); pen.stop(); bimUi.run.h = 1;
    pen.tap({ x: 0, y: -1 }); pen.tap({ x: 0, y: 1 });
    expect(currentNetwork().meetings.map((m) => [m.kind, m.what]).sort()).toEqual([['clash', 'column'], ['pass', 'beam']]);
    updateRuns(new Set([currentNetwork().meetings.find((m) => m.kind === 'pass')!.run]), { raise: -0.25 });
    expect(currentNetwork().meetings.map((m) => m.what)).toEqual(['column']);
  });
  it('is measured by size and by fitting, and a system in use is not deleted', () => {
    const s = draw('fire');
    pen.tap({ x: 0, y: 0 }); pen.tap({ x: 4, y: 0 }); bimUi.run.size = { d: 0.05 }; pen.tap({ x: 4, y: 3 }); pen.tap({ x: 7, y: 3 });
    const t = networkTally(currentNetwork().placed);
    expect(t.runs.map((r) => [r.size, r.length])).toEqual([['Ø 50 mm', 6], ['Ø 63 mm', 4]]);
    expect(t.fittings.map((f) => [f.kind, f.turn, f.size, f.count])).toEqual([['elbow', 90, 'Ø 50 mm', 1], ['elbow', 90, 'Ø 63 mm', 1]]);
    expect(removeSystem(s.id)).toBe(false);
    expect(removeArchitecture(network().runs.map((r) => r.id))).toBe(3);
    expect(network().joints).toEqual([]); expect(removeSystem(s.id)).toBe(true);
  });
  it('is kept with the project, and each height belongs to the storey it is over', () => {
    draw('cold'); pen.tap({ x: 0, y: 0 }); pen.tap({ x: 2, y: 0 });
    const s = modelStore.snapshot(), was = structuredClone(JSON.parse(JSON.stringify(architecture().network)));
    modelStore.clear(); modelStore.restore(s);
    expect(JSON.parse(JSON.stringify(architecture().network))).toEqual(was);
    expect(storeyAt(currentBuilding().levels, 2.99)).toBe(level(0).id); expect(storeyAt(currentBuilding().levels, 3)).toBe(level(1).id); expect(storeyAt(currentBuilding().levels, -1)).toBe(level(0).id);
  });
});
