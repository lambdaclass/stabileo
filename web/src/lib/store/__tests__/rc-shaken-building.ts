import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { publishCombinations3D } from '../active-results';
import { placeWallOnPlan } from '../../model/building/wall-on-plan';
import type { Level } from '../../model/grid';
import { solveExample } from './rc-proposals-verify';

/** The building's floors: elevations where at least two level bars run, m. */
export function floorsOf(): number[] {
  const count = new Map<number, number>(), zOf = (id: number) => Math.round((modelStore.nodes.get(id)?.z ?? 0) * 100) / 100;
  for (const e of modelStore.elements.values()) if (zOf(e.nodeI) === zOf(e.nodeJ)) count.set(zOf(e.nodeI), (count.get(zOf(e.nodeI)) ?? 0) + 1);
  return [...count].filter(([, k]) => k >= 2).map(([z]) => z).sort((a, b) => a - b);
}

/** A building of the gallery solved with a static earthquake each way in plan in place of its wind, `base` kN at its foot, growing with the height. */
export async function solveShaken(id: string, base: number): Promise<void> {
  await solveExample(id, () => {
    const caseOf = (type: string) => modelStore.model.loadCases.find((c) => c.type === type)?.id;
    const dead = caseOf('D')!, live = caseOf('L') ?? caseOf('Lr'), levels = floorsOf(), total = levels.reduce((t, z) => t + z, 0);
    const ways = (['x', 'y'] as const).map((way) => {
      const at = modelStore.addLoadCase(`E${way}`, 'E');
      for (const z of levels) {
        const nodes = [...modelStore.nodes.values()].filter((n) => Math.abs((n.z ?? 0) - z) < 0.02), f = (base * z) / total / nodes.length;
        for (const n of nodes) modelStore.addNodalLoad3D(n.id, way === 'x' ? f : 0, way === 'y' ? f : 0, 0, 0, 0, 0, at);
      }
      return at;
    });
    modelStore.model.combinations = [];
    const add = (name: string, d: number, l: number, e?: { at: number; k: number }) =>
      modelStore.addCombination(name, [{ caseId: dead, factor: d }, ...(live !== undefined && l ? [{ caseId: live, factor: l }] : []), ...(e ? [{ caseId: e.at, factor: e.k }] : [])]);
    add('1.4D', 1.4, 0); add('1.2D+1.6L', 1.2, 1.6);
    for (const at of ways) for (const k of [1, -1]) { add(`1.2D+0.5L${k > 0 ? '+' : '-'}E${at}`, 1.2, 0.5, { at, k }); add(`0.9D${k > 0 ? '+' : '-'}E${at}`, 0.9, 0, { at, k }); }
  });
}

export interface DoorWall { storeys: number; piers: [number, number]; door: { width: number; height: number }; thickness: number; dead: number; base: number; fc?: number }

/** One wall split by a door on every storey, `dead` kN a floor and the earthquake along it `base` kN at its foot, solved. */
export function solveDoorWall(o: DoorWall): void {
  uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear();
  const levels: Level[] = Array.from({ length: o.storeys + 1 }, (_, i) => ({ id: `N${i}`, name: `N${i}`, z: 3 * i })), L = o.piers[0] + o.door.width + o.piers[1];
  modelStore.setGrid({ axes: [], levels });
  const fc = o.fc ?? 25, mat = modelStore.addMaterial({ name: `H-${fc}`, e: 4700 * Math.sqrt(fc), nu: 0.2, rho: 25, fy: fc, fc });
  placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: L, y: 0 }, thickness: o.thickness, levels, levelFrom: 'N0', levelTo: `N${o.storeys}`, materialId: mat, meshSize: 0.3, fixBase: true, openings: [{ offset: o.piers[0], width: o.door.width, sill: 0, height: o.door.height }] });
  const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!.id, quake = modelStore.addLoadCase('Ex', 'E'), total = levels.reduce((t, l) => t + l.z, 0);
  for (const l of levels.slice(1)) {
    const nodes = [...modelStore.nodes.values()].filter((n) => Math.abs((n.z ?? 0) - l.z) < 1e-6);
    for (const n of nodes) { modelStore.addNodalLoad3D(n.id, 0, 0, -o.dead / nodes.length, 0, 0, 0, dead); modelStore.addNodalLoad3D(n.id, (o.base * l.z) / total / nodes.length, 0, 0, 0, 0, 0, quake); }
  }
  modelStore.model.combinations = [];
  modelStore.addCombination('1.4D', [{ caseId: dead, factor: 1.4 }]);
  for (const [d, k] of [[1.2, 1], [1.2, -1], [0.9, 1], [0.9, -1]] as const) modelStore.addCombination(`${d}D${k > 0 ? '+' : '-'}E`, [{ caseId: dead, factor: d }, { caseId: quake, factor: k }]);
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
}
