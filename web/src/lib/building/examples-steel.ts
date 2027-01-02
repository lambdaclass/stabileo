import { initSolver } from '../engine/wasm-solver';
import { expandCombinations, modelCombinationCases, presentSymbols } from '../engine/loads/combination-cases';
import { FrameBuilder } from '../pro/library/frame-builder';
import type { RecipeModel } from '../pro/library/recipes';
import { shedRecipe } from '../pro/library/sheds';
import { translation } from '../model/edit/affine';
import { insertFragment } from '../model/edit/transformed-copy';
import { historyStore, modelStore, tabManager, uiStore } from '../store';
import { addGeneratedCombinations, templateCombinationSpecs } from '../store/generated-combinations';
import { architecture } from '../store/architecture';
import { addLevelDiaphragms } from '../model/building/diaphragms';
import { NO_RELEASE } from '../store/model.svelte';
import type { Tr } from './examples';
import { startBuilding } from './project';
import { countOwnWeight } from './weights';
import { works } from './works/records';

type P = [number, number, number];
const put = (pieces: RecipeModel) => { for (const p of pieces) insertFragment(p.fragment, p.at, { withSupports: true, withLoads: true }); modelStore.refreshCanonicalSections(); };

/** An empty project for the example: this one while nothing is in it, else a tab of its own. Its combinations are the ones the states it brings call for. */
async function open(name: string, tr: Tr, build: () => void, storeys: number, height: number): Promise<void> {
  await initSolver();
  if (modelStore.nodes.size + modelStore.elements.size > 0 || architecture().walls.length > 0 || works().records.length > 0) tabManager.createTab();
  uiStore.analysisMode = 'pro';
  build();
  const loaded = new Set(modelStore.loads.map((l) => (l.data as { caseId?: number }).caseId ?? 1));
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  for (const c of [...modelStore.model.loadCases]) if (!loaded.has(c.id)) modelStore.removeLoadCase(c.id);
  const cases = modelCombinationCases(modelStore.model);
  addGeneratedCombinations(expandCombinations(templateCombinationSpecs('lrfd', presentSymbols(cases), []), cases));
  modelStore.model.name = name;
  startBuilding({ storeys, height, baseName: tr('bim.groundFloor'), storeyName: (n) => tr('bim.storeyN', { n }) }, tr);
  countOwnWeight();
  historyStore.clear();
}
/** A rafter that varies is deepest where the portal bends it most: at the column, and not at the ridge. */
function deepAtKnee(pieces: RecipeModel): RecipeModel {
  for (const { fragment: f } of pieces) {
    const at = new Map(f.nodes.map((n) => [n.id, n])), sections = new Map(f.sections.map((q) => [q.id, q])), slopes = f.elements.filter((e) => e.variableSection && Math.abs(at.get(e.nodeI)!.x - at.get(e.nodeJ)!.x) > 0.01);
    const used = [...new Set(slopes.flatMap((e) => [e.sectionId, e.variableSection!.sectionJ]))], deep = used.map((id) => sections.get(id)!.h!), turned = Math.min(...deep) + Math.max(...deep), other = (id: number): number => used.find((o) => Math.abs(sections.get(o)!.h! + sections.get(id)!.h! - turned) < 1e-4) ?? id;
    for (const e of slopes) { const j = other(e.variableSection!.sectionJ); e.sectionId = other(e.sectionId); e.variableSection = { ...e.variableSection!, sectionJ: j }; }
  }
  return pieces;
}
/** A base plate holds the column in the plane of its web, and turns freely across it. */
function webOnlyAtTheBase(): void {
  const held = new Set([...modelStore.supports.values()].map((q) => q.nodeId)), loose = { ...NO_RELEASE, mz: true };
  for (const e of [...modelStore.elements.values()]) if (e.type === 'frame') {
    if (held.has(e.nodeI)) modelStore.updateElement(e.id, { releaseI: { ...loose } });
    if (held.has(e.nodeJ)) modelStore.updateElement(e.id, { releaseJ: { ...loose } });
  }
}

/** The ends where a run of bars meets another stop its weak axis, and no end inside the run: a base plate and an end plate hold the web's plane. */
function webOnly(): void {
  const at = (id: number): [number, number, number] => { const n = modelStore.nodes.get(id)!; return [n.x, n.y, n.z ?? 0]; }, bars = [...modelStore.elements.values()].filter((e) => e.type === 'frame');
  const away = (e: (typeof bars)[number], n: number): number[] => { const p = at(n), q = at(e.nodeI === n ? e.nodeJ : e.nodeI), d = p.map((v, i) => q[i]! - v), l = Math.hypot(...d); return d.map((v) => v / l); };
  for (const e of bars) {
    const ends = [e.nodeI, e.nodeJ].map((n) => !bars.some((o) => o !== e && (o.nodeI === n || o.nodeJ === n) && away(o, n).reduce((s, v, i) => s + v * away(e, n)[i]!, 0) < -0.9999));
    modelStore.updateElement(e.id, { ...(ends[0] ? { releaseI: { ...NO_RELEASE, ...e.releaseI, mz: true } } : {}), ...(ends[1] ? { releaseJ: { ...NO_RELEASE, ...e.releaseJ, mz: true } } : {}) });
  }
}

/** A portal shed with its purlins, its bracing and its bases. */
export async function exampleShed(tr: Tr): Promise<void> {
  await open(tr('bim.steel.shed'), tr, () => { put(deepAtKnee(shedRecipe({
    params: { spanM: 24, bayM: 6, frames: 7, clearHeightM: 6.5, columnKind: 'solid', variableColumns: true, truss: { kind: 'rolledPortal', riseM: 1.8, variableSection: true, rafterPanels: 8 } },
    profiles: { column: 'IPE 400', rafter: 'IPE 400', purlin: 'Pentaka C 200x80x30x2', bracing: 'L 64x64x6.4' }, wind: { speed: 45, exposure: 'C' }, cladding: 0.1,
  }, { dead: tr('selfWeight.caseName'), roofLive: tr('library.case.roofLive'), windX: tr('library.case.windX'), windXSuction: tr('library.case.windXSuction'), windY: tr('library.case.windY') })!)); for (const q of [...modelStore.supports.values()]) modelStore.updateSupport(q.id, { type: 'pinned3d' }); webOnly(); }, 1, 6.5);
}

/** A steel building of four storeys: frames one way, pinned beams and bracing the other. */
export async function exampleSteel(tr: Tr): Promise<void> {
  await open(tr('bim.steel.frame'), tr, () => {
    const b = new FrameBuilder(), D = b.loadCase('D', tr('selfWeight.caseName')), L = b.loadCase('L', tr('library.case.live')), xs = [0, 7, 14, 21], ys = [0, 6, 12], zs = [0, 3.8, 7.4, 11, 14.6], pinned: number[] = [];
    for (const x of xs) for (const y of ys) { b.support([x, y, 0], 'fixed'); b.run(zs.map((z): P => [x, y, z]), 'column'); }
    for (const z of zs.slice(1)) {
      for (const y of ys) for (const m of b.run([0, 3.5, 7, 10.5, 14, 17.5, 21].map((x): P => [x, y, z]), 'beam')) { b.line(m, D, { z: -3 }); b.line(m, L, { z: -2 }); }
      for (let i = 0; i < 7; i++) for (const k of [0, 1]) { const m = b.member([i * 3.5, ys[k]!, z], [i * 3.5, ys[k + 1]!, z], 'purlin'); pinned.push(m); b.line(m, D, { z: -12 }); b.line(m, L, { z: -8 }); }
    }
    for (let s = 1; s < zs.length; s++) for (const x of [0, 21]) { b.member([x, 0, zs[s - 1]!], [x, 6, zs[s]!], 'bracing', true); b.member([x, 6, zs[s - 1]!], [x, 0, zs[s]!], 'bracing', true); }
    const before = new Set(modelStore.elements.keys());
    put([{ fragment: b.fragment({ column: 'HEB 340', beam: 'IPE 400', purlin: 'IPE 300', bracing: 'L 102x102x9.5' }), at: [translation([0, 0, 0])] }]);
    const made = [...modelStore.elements.keys()].filter((id) => !before.has(id)), free = { ...NO_RELEASE, my: true };
    for (const m of pinned) modelStore.updateElement(made[m]!, { releaseI: { ...free }, releaseJ: { ...free } });
    webOnlyAtTheBase();
    addLevelDiaphragms(zs.slice(1));
  }, 4, 3.6);
}
