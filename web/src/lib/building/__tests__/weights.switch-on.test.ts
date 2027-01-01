import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { applyWallLoads, architecture } from '../../store/architecture';
import { preparePlatesForAnalysis } from '../../store/physical-plates';
import { ensurePhysicalModel } from '../../store/plates-from-shells';
import { syncDefinedLoadsForAnalysis } from '../../store/defined-loads';
import { commitArchitecture, currentBuilding, putArchitecture, startBuilding } from '../project';
import { addFloor, addOpening, addRoof, addWall, moveWalls, removeArchitecture, saveConstruction } from '../edit-architecture';
import { addBeam, addColumn, addSlab, moveStructure, removeStructure } from '../edit-structure';
import { applyWeights, clearWeights, ownTheWeights, setWeightsOn, syncWeights, weightReport, weightsCurrent, weightsOn } from '../weights';

const g = 9.81 / 1000, W20 = (1900 * 0.015 + 900 * 0.18 + 1000 * 0.015) * g, W10 = (1000 * 0.01 + 900 * 0.08 + 1000 * 0.01) * g, FINISH = (1900 * 0.05 + 2000 * 0.01) * g;
const levels = () => currentBuilding().levels;
const CORNERS = [[0, 0], [6, 0], [6, 4], [0, 4]] as const;
/** The vertical reaction of the model with no weight of its own, through the steps of the app's calculation (`engine/live-calc.ts`). */
function reaction(): number {
  preparePlatesForAnalysis(ensurePhysicalModel);
  syncDefinedLoadsForAnalysis();
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  return r.reactions.reduce((s, x) => s + x.fz, 0);
}
function frame(slab = true): void {
  for (const [x, y] of CORNERS) addColumn({ x, y }, levels()[0]!.id, 0.3, 0.3);
  CORNERS.forEach(([x, y], i) => { const [u, v] = CORNERS[(i + 1) % 4]!; addBeam({ x, y }, { x: u, y: v }, levels()[1]!.id, 0.2, 0.5); });
  if (slab) expect(addSlab(CORNERS.map(([x, y]) => ({ x, y })), levels()[1]!.id, 0.15)).toHaveProperty('groupId');
}
const wall = (ax: number, ay: number, bx: number, by: number, type = 'bim-w20', level = 1) => addWall({ a: { x: ax, y: ay }, b: { x: bx, y: by }, levelId: levels()[level]!.id, topLevelId: levels()[level + 1]!.id, constructionId: type });
const around = () => CORNERS.map(([x, y], i) => { const [u, v] = CORNERS[(i + 1) % 4]!; return wall(x, y, u, v); });

beforeAll(ownTheWeights);
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  startBuilding({ storeys: 2, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
});

describe('the weight of the architecture', () => {
  it('is by hand that of its layers, on the beams and the slab under it', () => {
    frame(); around(); wall(3, 1, 3, 3, 'bim-w10');
    addFloor({ levelId: levels()[1]!.id, outline: [{ x: 1, y: 1 }, { x: 2.5, y: 1 }, { x: 2.5, y: 3 }, { x: 1, y: 3 }], role: 'floor', constructionId: 'bim-f1', offset: 0.06 });
    const r = weightReport();
    expect(r.left).toEqual([]); expect(r.sent.map((s) => s.on).sort()).toEqual(['beam', 'beam', 'beam', 'beam', 'slab', 'slab']);
    expect(r.total).toBeCloseTo(W20 * 20 * 3 + W10 * 2 * 3 + FINISH * 3, 4);
  });

  const sites = { 'on beams': () => { frame(); around(); }, 'on the slab': () => { frame(); wall(1, 2, 5, 2, 'bim-w10'); }, 'partly on a beam and partly on the slab': () => { frame(); addBeam({ x: 3, y: 0 }, { x: 3, y: 4 }, levels()[1]!.id, 0.2, 0.5); wall(1, 2, 5, 2, 'bim-w10'); wall(3, 0.5, 3, 3.5, 'bim-w10'); } };
  const bim = () => { applyWeights(); }, pro = () => { applyWallLoads(); };
  const orders = { 'BIM then PRO': [bim, pro], 'PRO then BIM': [pro, bim], 'BIM twice': [bim, bim], 'PRO twice': [pro, pro], 'each twice': [bim, pro, bim, pro] };
  for (const [site, build] of Object.entries(sites)) for (const [name, steps] of Object.entries(orders)) it(`${site}, asked by ${name}: the reactions are the weight, once`, () => {
    build(); setWeightsOn(false);
    const w = weightReport();
    expect(w.left).toEqual([]);
    for (const s of steps) s();
    expect(reaction()).toBeCloseTo(w.total, 1);
  });

  it('follows the drawing into every calculation: walls drawn, moved, opened, made of something else and taken out', () => {
    expect(weightsOn()).toBe(true);
    frame(); const [a] = around(), inner = wall(1, 2, 5, 2, 'bim-w10');
    const agrees = () => { const r = reaction(); expect(r).toBeCloseTo(weightReport().total, 1); return r; };
    const first = agrees();
    expect(first).toBeCloseTo(W20 * 20 * 3 + W10 * 4 * 3, 1);
    addOpening(a!, 'bim-v180', 3); const opened = agrees(); expect(first - opened).toBeCloseTo(W20 * 1.8 * 1.1, 1);
    moveWalls([inner], { x: 0, y: 0.7 }); expect(agrees()).toBeCloseTo(opened, 1);
    const c = architecture().constructions.find((x) => x.id === 'bim-w10')!; saveConstruction({ ...c, layers: c.layers.map((l) => ({ ...l, density: l.density * 2 })) }); expect(agrees() - opened).toBeCloseTo(W10 * 4 * 3, 1);
    removeArchitecture([inner]); expect(agrees()).toBeCloseTo(opened - W10 * 4 * 3, 1);
  });
  it('follows the structure too: a beam moved from under a wall leaves it on the slab', () => {
    frame(); addBeam({ x: 3, y: 0 }, { x: 3, y: 4 }, levels()[1]!.id, 0.2, 0.5); wall(3, 0.5, 3, 3.5, 'bim-w10');
    reaction(); expect(weightReport().sent[0]!.on).toBe('beam');
    moveStructure([currentBuilding().elements.filter((e) => e.kind === 'beam').at(-1)!], { x: 1.5, y: 0 });
    expect(reaction()).toBeCloseTo(W10 * 3 * 3, 1); expect(weightReport().sent[0]!.on).toBe('slab');
  });
  it('leaves no undo step of its own, and undoing the wall takes its weight away', () => {
    frame(); around(); syncWeights();
    const before = historyStore.getStacks().undo.length;
    const id = wall(1, 2, 5, 2, 'bim-w10'); expect(syncWeights()).toBe(true);
    expect(historyStore.getStacks().undo.length).toBe(before + 1);
    expect(weightsCurrent()).toBe(true); expect(syncWeights()).toBe(false);
    historyStore.undo(); syncWeights();
    expect(architecture().walls.some((w) => w.id === id)).toBe(false); expect(reaction()).toBeCloseTo(W20 * 20 * 3, 1);
  });
  it('meshing and solving do not make it change, and a load deleted by hand comes back', () => {
    frame(); around(); wall(1, 2, 5, 2, 'bim-w10');
    reaction(); const v = modelStore.modelVersion;
    expect(syncWeights()).toBe(false); expect(modelStore.modelVersion).toBe(v);
    modelStore.replaceLoads(modelStore.loads.slice(1)); expect(weightsCurrent()).toBe(false);
    expect(reaction()).toBeCloseTo(weightReport().total, 1);
  });
  it('turned off it goes away and stays away; a project that had walls before is not touched', () => {
    frame(); around(); reaction(); setWeightsOn(false);
    expect(reaction()).toBeCloseTo(0, 6); expect(weightsOn()).toBe(false);
    historyStore.undo(); expect(weightsOn()).toBe(true); expect(reaction()).toBeCloseTo(W20 * 20 * 3, 1);
    clearWeights(); const { weights: _w, ...old } = architecture(); putArchitecture(old);
    startBuilding({ storeys: 2, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
    expect(weightsOn()).toBe(false); expect(reaction()).toBeCloseTo(0, 6);
  });
  it('tells what it cannot load: a wall over nothing, a type with no weight, a roof', () => {
    frame(false); wall(1, 2, 5, 2); commitArchitecture({ constructions: [...architecture().constructions, { id: 'void', name: '-', kind: 'wall', layers: [], rsi: 0, rse: 0 }] }); wall(0, 0, 6, 0, 'void');
    addRoof({ levelId: levels()[2]!.id, outline: CORNERS.map(([x, y]) => ({ x, y })), slopes: [20, 0, 20, 0], offset: 0, constructionId: 'bim-r1' });
    const r = weightReport();
    expect(r).toMatchObject({ sent: [], total: 0 }); expect(r.left.map((l) => l.why).sort()).toEqual(['noSupport', 'noWeight', 'roof']);
  });
  it('a wall that runs past the slab puts its whole weight on what there is under it, and one mostly outside is told', () => {
    frame(); const id = wall(4, 2, 7, 2, 'bim-w10');
    expect(weightReport()).toMatchObject({ left: [], total: expect.closeTo(W10 * 3 * 3, 4) }); expect(reaction()).toBeCloseTo(W10 * 3 * 3, 1);
    removeArchitecture([id]); wall(5, 2, 9, 2, 'bim-w10');
    expect(weightReport().left.map((l) => l.why)).toEqual(['noSupport']);
  });
  it('ignores nothing when the structure is gone', () => { frame(); around(); reaction(); removeStructure(currentBuilding().elements.filter((e) => e.kind === 'beam' || e.kind === 'slab')); syncWeights(); expect(weightReport().left).toHaveLength(4); expect(modelStore.loads).toHaveLength(0); });
});
