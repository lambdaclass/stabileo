import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { preparePlatesForAnalysis } from '../../store/physical-plates';
import { ensurePhysicalModel } from '../../store/plates-from-shells';
import { syncDefinedLoadsForAnalysis } from '../../store/defined-loads';
import { publishCombinations3D } from '../../store/active-results';
import { buildSheetRows } from '../../store/rc-sheets.svelte';
import { openingChecks, saveEntry, specialElements } from '../../store/special-elements';
import { slabPasses as readSlabs } from '../../store/service-passes';
import { slabOutlines } from '../../model/building/slab-outlines';
import { addWall } from '../edit-architecture';
import { addBeam, addColumn, addSlab, makeBearing } from '../edit-structure';
import { commitNetwork, currentNetwork, network, newSystem, saveSystem } from '../network/current';
import { beamPasses, bringPassesUpToDate, leftOver, ownThePasses, slabPasses, toOpen, wallPasses } from '../network/passes';
import { passStates } from '../network/pass-state';
import { pen } from '../network/pen.svelte';
import { moveRuns } from '../network/route';
import type { Section, Service } from '../network/types';
import { currentBuilding, startBuilding } from '../project';
import { bimUi } from '../ui.svelte';

const level = (i: number) => currentBuilding().levels[i]!;
function run(service: Service, size: Section, h: number, ...points: Array<{ x: number; y: number }>) {
  const s = { ...newSystem(service, service), size, insulation: undefined, fall: undefined };
  saveSystem(s); pen.from = null; bimUi.run = { systemId: s.id, h, size: null };
  for (const p of points) pen.tap(p);
  return s;
}
function riser(size: Section, at: { x: number; y: number }, service: Service = 'exhaust') { const s = run(service, size, 1, at); pen.storey(1); pen.stop(); bimUi.levelId = level(0).id; return s; }
const solve = () => { preparePlatesForAnalysis(ensurePhysicalModel); syncDefinedLoadsForAnalysis(); const r = modelStore.solve3D(false, false, true); if (!r || typeof r === 'string') throw new Error(String(r)); resultsStore.setResults3D(r); publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never); };
const states = () => [...passStates().values()].sort();

beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; pen.from = null; ownThePasses();
  modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  startBuilding({ storeys: 2, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
  bimUi.levelId = level(0).id;
  for (const x of [0, 6]) for (const y of [0, 5]) addColumn({ x, y }, level(0).id, 0.3, 0.3);
  addBeam({ x: 0, y: 0 }, { x: 6, y: 0 }, level(1).id, 0.2, 0.5);
});

describe('a run through a beam', () => {
  it('is an opening of that beam, where it is, as long and as high as it takes', () => {
    run('supply', { w: 0.3, h: 0.1 }, 2.75, { x: 2, y: -1 }, { x: 2, y: 1 });
    const [p] = beamPasses();
    expect(beamPasses()).toHaveLength(1);
    const bar = modelStore.elements.get(p!.entry.elementId)!, i = modelStore.nodes.get(bar.nodeI)!;
    expect(Math.abs(2 - i.x)).toBeCloseTo(p!.entry.x, 3);
    expect(p!.entry).toMatchObject({ lo: expect.closeTo(0.35, 4), ho: expect.closeTo(0.15, 4), offset: expect.closeTo(0, 4) });
    expect(openingChecks().map((c) => c.entry.id)).toEqual([p!.entry.id]); expect(specialElements().openings ?? []).toEqual([]);
  });
  it('askew it takes more of the beam, and higher it is nearer the top', () => {
    run('supply', { w: 0.3, h: 0.1 }, 2.8, { x: 2, y: -1 }, { x: 4, y: 1 });
    const e = beamPasses()[0]!.entry;
    expect(e.lo).toBeCloseTo(0.35 * Math.SQRT2 + 0.2, 3); expect(e.ho).toBeCloseTo(0.15, 4); expect(e.offset).toBeCloseTo(0.05, 4);
  });
  it('is checked with the forces there, never told to be fine, and a deep one fails', () => {
    addSlab([{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level(1).id, 0.15);
    run('cold', { d: 0.03 }, 2.75, { x: 2, y: -1 }, { x: 2, y: 1 });
    expect(states()).toEqual(['notSolved']);
    solve(); expect(openingChecks()[0]!.mu).toBeGreaterThan(0); expect(states()).toEqual(['steel']);
    run('supply', { w: 0.4, h: 0.38 }, 2.72, { x: 4, y: -1 }, { x: 4, y: 1 });
    expect(states()).toEqual(['fails', 'steel']);
  });
  it('goes when the run is moved away, and the person\'s own openings stay', () => {
    const s = run('cold', { d: 0.05 }, 2.75, { x: 2, y: -1 }, { x: 2, y: 1 });
    saveEntry('openings', { id: 'mine', elementId: [...modelStore.elements.values()].at(-1)!.id, x: 1, lo: 0.3, ho: 0.1 });
    expect(openingChecks()).toHaveLength(2);
    commitNetwork(moveRuns(network(), new Set(network().runs.filter((r) => r.systemId === s.id).map((r) => r.id)), [0, 0, -1]));
    expect(openingChecks().map((c) => c.entry.id)).toEqual(['mine']);
  });
  it('down through a beam it cannot be', () => {
    riser({ d: 0.05 }, { x: 2, y: 0 }, 'cold');
    expect(currentNetwork().meetings.map((m) => m.kind)).toEqual(['clash']); expect(beamPasses()).toEqual([]);
  });
});

describe('a run through a slab', () => {
  const floor = () => slabOutlines().find((o) => Math.abs(o.z - level(1).z) < 1e-6)!;
  beforeEach(() => { addSlab([{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level(1).id, 0.15); });
  it('a small one is counted by punching and leaves the mesh alone', () => {
    riser({ d: 0.11 }, { x: 0.5, y: 4.5 });
    expect(states()).toEqual(['small']); expect(toOpen()).toEqual({ slabs: [], walls: [] });
    const [hole] = readSlabs(level(1).z);
    expect(hole).toHaveLength(24); expect(Math.max(...hole!.map((p) => p.x))).toBeCloseTo(0.58, 3); expect(readSlabs(level(0).z)).toEqual([]);
  });
  it('beside a column it takes its share of what resists punching, and far from it none', () => {
    addColumn({ x: 3, y: 2.5 }, level(0).id, 0.3, 0.3); solve();
    const middle = () => buildSheetRows().punching.find((r) => Math.hypot(r.demand.joint.at.x - 3, r.demand.joint.at.y - 2.5) < 0.05)!, whole = middle();
    expect(whole.utilization).toBeGreaterThan(0);
    const s = riser({ d: 0.11 }, { x: 3.4, y: 2.5 }), less = middle(), share = less.figure!.opening!.share;
    expect(share).toBeGreaterThan(0.02); expect(less.utilization).toBeCloseTo(whole.utilization / (1 - share), 6);
    commitNetwork(moveRuns(network(), new Set(network().runs.filter((r) => r.systemId === s.id).map((r) => r.id)), [2, 1.5, 0]));
    expect(middle().utilization).toBeCloseTo(whole.utilization, 9);
  });
  it('a large one is opened in the slab that is calculated, which holds less and weighs less', () => {
    solve(); const before = resultsStore.results3D!.reactions.reduce((n, r) => n + r.fz, 0);
    riser({ w: 0.95, h: 0.75 }, { x: 3, y: 2.5 });
    expect(states()).toEqual(['open']);
    expect(bringPassesUpToDate()).toEqual({ opened: 1, closed: 0, refused: [] });
    expect(floor().holes).toHaveLength(1); expect(currentNetwork().meetings).toEqual([]); expect(leftOver()).toEqual([]); expect(slabPasses()).toEqual([]);
    solve(); expect(before - resultsStore.results3D!.reactions.reduce((n, r) => n + r.fz, 0)).toBeCloseTo(1 * 0.8 * 0.15 * 25, 1);
  });
  it('is opened in one step that is undone in one', () => {
    riser({ w: 0.5, h: 0.5 }, { x: 2, y: 2 }); bringPassesUpToDate(); historyStore.undo();
    expect(floor().holes).toEqual([]); expect(network().opened).toBeUndefined(); expect(states()).toEqual(['open']);
  });
  it('moved, its opening is closed and made again where it goes', () => {
    const s = riser({ w: 0.5, h: 0.5 }, { x: 2, y: 2 }); bringPassesUpToDate();
    commitNetwork(moveRuns(network(), new Set(network().runs.filter((r) => r.systemId === s.id).map((r) => r.id)), [2, 0, 0]));
    expect(leftOver()).toHaveLength(1); expect(toOpen().slabs).toHaveLength(1);
    expect(bringPassesUpToDate()).toEqual({ opened: 1, closed: 1, refused: [] });
    expect(floor().holes).toHaveLength(1); expect(Math.min(...floor().holes[0]!.map((p) => p.x))).toBeCloseTo(3.725, 3);
    expect(network().opened).toHaveLength(1); expect(bringPassesUpToDate()).toEqual({ opened: 0, closed: 0, refused: [] });
  });
  it('two side by side are one opening, and the one that is left keeps it', () => {
    const s = riser({ w: 0.4, h: 0.4 }, { x: 2, y: 2 }); riser({ w: 0.4, h: 0.4 }, { x: 2.42, y: 2 });
    expect(bringPassesUpToDate().opened).toBe(2); expect(floor().holes).toHaveLength(1); expect(network().opened).toHaveLength(1);
    commitNetwork({ ...network(), runs: network().runs.filter((r) => r.systemId !== s.id) });
    expect(leftOver()).toEqual([]);
  });
});

describe('a run through a concrete wall', () => {
  it('is opened in its mesh, and closed when it goes', () => {
    const made = addWall({ levelId: level(0).id, a: { x: 10, y: 0 }, b: { x: 10, y: 4 }, constructionId: 'bim-w20' });
    expect(makeBearing(made)).toHaveProperty('uid');
    run('supply', { w: 0.5, h: 0.3 }, 2, { x: 9, y: 2 }, { x: 11, y: 2 });
    expect(wallPasses()[0]!.opening).toMatchObject({ width: expect.closeTo(0.55, 3), height: expect.closeTo(0.35, 3), sill: expect.closeTo(1.825, 3) });
    expect(states()).toEqual(['wallOpen']); expect(bringPassesUpToDate()).toEqual({ opened: 1, closed: 0, refused: [] });
    expect(currentNetwork().meetings).toEqual([]); expect(leftOver()).toEqual([]);
    commitNetwork({ ...network(), runs: [], joints: [] });
    expect(bringPassesUpToDate()).toEqual({ opened: 0, closed: 1, refused: [] }); expect(network().opened).toBeUndefined();
  });
});
