import { constructionProps, type ArchitectureData, type Construction } from '../engine/architecture/architecture';
import { planIntersection, polygonArea, type PlanPolygon } from '../engine/physical/physical-frame';
import { beamSpansUnder } from '../model/building/circulation-on-plan';
import { placePlanLoad } from '../model/building/load-on-plan';
import { slabOutlines, type SlabOutline } from '../model/building/slab-outlines';
import { independentLoadMark } from '../model/loads/generation-owner';
import { architecture, ownWallLoads } from '../store/architecture';
import { removeFloorLoadDef, removeLoadZone, syncDefinedLoadsOnce } from '../store/defined-loads';
import { planSelfWeight } from '../engine/analysis-settings';
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { onBeforePlateAnalysis } from '../store/physical-plates';
import { deadCaseId } from '../store/use-zones';
import { planPolygon, type Building, type BuildingElement } from './building';
import { currentBuilding, keepBuilding, levelAbove, putArchitecture } from './project';
import { ring, underRoof } from './roof-weight';
import { directionOf, type P2 } from './wall-bodies';

/**
 * The one owner of the weight the architecture puts on the structure. BIM keeps it up to date and
 * PRO's button asks for it here, so whoever asks, and however often, it is there once.
 */

const MARK = 'bimWeight';
const ON_BEAMS = independentLoadMark('arch', 'walls');
const isOnBeams = (l: { data: object }) => (l.data as { generatedBy?: string }).generatedBy === ON_BEAMS;
const marked = (g: { data?: unknown }) => !!(g.data as { [MARK]?: string } | undefined)?.[MARK];

/** Under this share of its plan over something that carries it, an element is listed and not loaded: what it stands on is missing. */
const LEAST_SHARE = 0.5;

export type WeightProblem = 'noWeight' | 'noSupport';
export interface SentWeight { uid: string; mark: string; weight: number; on: 'beam' | 'slab' | 'both' | 'ground' }
export interface WeightReport { sent: SentWeight[]; left: Array<{ uid: string; mark: string; why: WeightProblem }>; /** kN put on the structure. */ total: number }

interface Piece { beams: Array<{ id: number; a: number; b: number; q: number }>; areas: Array<{ outline: P2[]; q: number }> }
interface Wanted { e: BuildingElement; weight: number; z: number; piece: Piece | null }

const unitWeight = (c: Construction | undefined): number => { const p = c ? constructionProps(c) : null; return p && p.thickness > 0 ? p.weight / p.thickness : 0; };
const toPolygon = (o: SlabOutline): PlanPolygon => planPolygon(o.pts, o.holes ?? []);

/** What carries a wall: the beams under its line, each stretch once, and the slabs under the rest. Its whole weight goes on what there is. */
function underWall(e: BuildingElement, weight: number, z: number, slabs: readonly PlanPolygon[]): Piece | null {
  const line = e.line!, { u, n, length } = directionOf(line), h = line.thickness / 2, spans = beamSpansUnder(line, z).sort((p, q) => p.s0 - q.s0);
  const at = (s: number, k: number): P2 => ({ x: line.a.x + u.x * s + n.x * k, y: line.a.y + u.y * s + n.y * k });
  const areas: PlanPolygon[] = [];
  let from = 0;
  for (const s of [...spans, { s0: length, s1: length }]) {
    if (s.s0 - from > 0.02) areas.push(...planIntersection([planPolygon([at(from, -h), at(s.s0, -h), at(s.s0, h), at(from, h)])], slabs as PlanPolygon[]));
    from = Math.max(from, s.s1);
  }
  const onBeams = spans.reduce((t, s) => t + s.s1 - s.s0, 0), onSlabs = areas.reduce((t, p) => t + polygonArea(p), 0) / line.thickness, held = onBeams + onSlabs;
  if (held < length * LEAST_SHARE) return null;
  return { beams: spans.map((s) => ({ id: s.id, a: s.a, b: s.b, q: weight / held })), areas: areas.map((p) => ({ outline: ring(p), q: weight / held / line.thickness })) };
}

function underFloor(e: BuildingElement, weight: number, slabs: readonly PlanPolygon[]): Piece | null {
  const own = planPolygon(e.floor!.outline, e.floor!.holes ?? []), areas = planIntersection([own], slabs as PlanPolygon[]), held = areas.reduce((t, p) => t + polygonArea(p), 0);
  return held < polygonArea(own) * LEAST_SHARE ? null : { beams: [], areas: areas.map((p) => ({ outline: ring(p), q: weight / held })) };
}

const WEIGHED = ['wall', 'floor', 'ceiling', 'roof'];
const weighed = (b: Building) => b.elements.filter((e) => e.source === 'architecture' && WEIGHED.includes(e.kind));
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** Everything the loads come from, as text: what weighs and what carries it, not how the bars and the plates are cut. */
function signature(b: Building, a: ArchitectureData): string {
  const out: unknown[] = [deadCaseId()];
  for (const e of weighed(b)) out.push([e.uid, r4(unitWeight(a.constructions.find((c) => c.id === (e.wall ?? e.floor ?? e.roof)!.constructionId)) * e.volume), e.levelId, e.line ? [e.line.a, e.line.b, e.line.thickness] : e.floor ? [e.floor.outline, e.floor.holes] : e.roof ? [e.roof.outline, e.roof.slopes, e.roof.offset] : 0]);
  for (const e of b.elements) if (e.source === 'structure' && e.kind === 'beam' && e.piece) out.push([e.piece.axis, e.box && r4(e.box[5])]);
  for (const s of slabOutlines()) out.push([s.z, s.pts, s.holes]);
  for (const l of b.levels) out.push([l.id, l.z]);
  const text = JSON.stringify(out);
  let x = 0x811c9dc5, y = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); x = Math.imul(x ^ c, 0x01000193); y = Math.imul(y ^ c, 0x85ebca6b) ^ (y >>> 13); }
  return `${text.length}-${(x >>> 0).toString(36)}${(y >>> 0).toString(36)}`;
}

/** kN the marked loads put now on beams, and how many are on slabs: cutting a bar or a plate changes neither. */
function present(): { force: number; defs: number } {
  let force = 0;
  for (const l of modelStore.loads) if (isOnBeams(l) && l.type === 'distributed3d') {
    const d = l.data, e = modelStore.elements.get(d.elementId), p = e && modelStore.nodes.get(e.nodeI), q = e && modelStore.nodes.get(e.nodeJ);
    if (p && q) force -= ((d.qZI + d.qZJ) / 2) * ((d.b ?? Math.hypot(q.x - p.x, (q.y ?? 0) - (p.y ?? 0), (q.z ?? 0) - (p.z ?? 0))) - (d.a ?? 0));
  }
  return { force: Math.round(force * 100) / 100, defs: [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad' && marked(g)).length };
}

export const weightsOn = (): boolean => architecture().weights?.on === true;
/** Whether what is on the structure is the weight of what is drawn now. */
export function weightsCurrent(): boolean {
  const w = architecture().weights;
  if (!w?.sign || w.sign !== signature(currentBuilding(), architecture())) return false;
  const now = present();
  return now.defs === w.defs && Math.abs(now.force - (w.force ?? 0)) <= 0.02 + Math.abs(w.force ?? 0) * 1e-3;
}

function wanted(b: Building, a: ArchitectureData): { list: Wanted[]; left: WeightReport['left']; ground: SentWeight[] } {
  const ground = Math.min(...b.levels.map((l) => l.z)), list: Wanted[] = [], left: WeightReport['left'] = [], onGround: SentWeight[] = [];
  const at = new Map<number, PlanPolygon[]>(), outlines = slabOutlines();
  const slabsAt = (z: number) => { const k = Math.round(z * 1e4), had = at.get(k); if (had) return had; const now = outlines.filter((s) => Math.abs(s.z - z) < 1e-3).map(toPolygon); at.set(k, now); return now; };
  for (const e of weighed(b)) {
    const weight = unitWeight(a.constructions.find((c) => c.id === (e.wall ?? e.floor ?? e.roof)!.constructionId)) * e.volume;
    if (!(weight > 0)) { left.push({ uid: e.uid, mark: e.mark, why: 'noWeight' }); continue; }
    const own = b.levels.find((l) => l.id === e.levelId)!.z, z = e.kind === 'ceiling' ? levelAbove(e.levelId, b.levels)?.z ?? own : own;
    if (Math.abs(z - ground) < 1e-6) { onGround.push({ uid: e.uid, mark: e.mark, weight, on: 'ground' }); continue; }
    const piece = e.line ? underWall(e, weight, z, slabsAt(z)) : e.roof ? underRoof(e.roof.outline, e.solids, weight / e.volume, z, slabsAt(z), LEAST_SHARE) : underFloor(e, weight, slabsAt(z));
    if (piece) list.push({ e, weight, z, piece }); else left.push({ uid: e.uid, mark: e.mark, why: 'noSupport' });
  }
  return { list, left, ground: onGround };
}

/** What the weight would be, without touching anything. */
export function weightReport(): WeightReport {
  const w = wanted(currentBuilding(), architecture()), lost = new Set(architecture().weights?.lost ?? []), list = w.list.filter((x) => !lost.has(x.e.uid));
  const left = [...w.left, ...w.list.filter((x) => lost.has(x.e.uid)).map(({ e }) => ({ uid: e.uid, mark: e.mark, why: 'noSupport' as const }))];
  return { sent: [...w.ground, ...list.map(({ e, weight, piece }): SentWeight => ({ uid: e.uid, mark: e.mark, weight, on: piece!.beams.length && piece!.areas.length ? 'both' : piece!.beams.length ? 'beam' : 'slab' }))], left, total: list.reduce((s, x) => s + x.weight, 0) };
}

export type CaseName = (mark: string) => string;
let caseName: CaseName = (mark) => mark;
/** How the loads are named in the project's language. */
export const nameWeights = (f: CaseName): void => { caseName = f; };

/** Puts the weight on the dead case in place of what was there. What finds nothing to stand on is told, never dropped in silence. */
export function applyWeights(): WeightReport | { problem: 'noDeadCase' } {
  return putWeights() ? weightReport() : { problem: 'noDeadCase' };
}

function putWeights(): boolean {
  const caseId = deadCaseId();
  if (caseId === null) return false;
  const b = currentBuilding(), { list } = wanted(b, architecture()), lost = new Set<string>();
  modelStore.batch(() => {
    syncDefinedLoadsOnce(() => {
      removeLoads();
      const ids = new Set<number>();
      for (const { e, z, piece } of list) {
        for (const r of piece!.beams) ids.add(modelStore.addDistributedLoad3D(r.id, 0, 0, -r.q, -r.q, r.a, r.b, caseId, { frame: 'global', generatedBy: ON_BEAMS }));
        for (const r of piece!.areas) {
          const placed = placePlanLoad({ kind: 'area', points: r.outline, value: r.q, caseId, z, width: 0, size: 0 }, caseName(e.mark));
          if (placed.refused) lost.add(e.uid);
          for (const id of [placed.zoneId, placed.defId]) { const g = id === undefined ? undefined : modelStore.model.groups.get(id); if (g) modelStore.setGroupData(g.id, { ...(g.data ?? {}), [MARK]: e.uid }); }
        }
      }
    });
    putArchitecture({ ...architecture(), register: b.register, weights: { on: weightsOn(), sign: signature(b, architecture()), ...present(), ...(lost.size ? { lost: [...lost] } : {}) } });
  });
  keepBuilding(b);
  return true;
}

function removeLoads(): number {
  const defs = [...modelStore.model.groups.values()].filter(marked), loads = modelStore.loads.filter(isOnBeams);
  for (const g of defs) if (g.kind === 'floorLoad') removeFloorLoadDef(g.id);
  for (const g of defs) if (g.kind === 'loadZone') removeLoadZone(g.id);
  if (loads.length) modelStore.replaceLoads(modelStore.loads.filter((l) => !isOnBeams(l)));
  return defs.length + loads.length;
}

export function clearWeights(): number {
  let n = 0;
  modelStore.batch(() => { syncDefinedLoadsOnce(() => { n = removeLoads(); }); const { weights: _w, ...a } = architecture(); putArchitecture({ ...a, weights: { on: false } }); });
  return n;
}

/** Turns on the weight that follows the drawing, or takes it off the structure. One undo step. */
export function setWeightsOn(on: boolean): void {
  if (!on) { clearWeights(); return; }
  modelStore.batch(() => { putArchitecture({ ...architecture(), weights: { ...architecture().weights, on: true } }); applyWeights(); });
}

/**
 * Brings the weight up to date when it follows the drawing and something it comes from has changed.
 * It belongs to the edit that changed it, so it leaves no undo step of its own.
 */
export function syncWeights(): boolean {
  if (!weightsOn() || weightsCurrent()) return false;
  modelStore.withoutUndo(putWeights);
  return true;
}

/** Every calculation starts with the weight of what is drawn, and PRO's own button puts this one. */
export function ownTheWeights(): void {
  onBeforePlateAnalysis(() => { syncWeights(); });
  ownWallLoads(() => { const r = applyWeights(); return 'problem' in r ? 0 : r.sent.filter((s) => s.on !== 'ground').length; });
}

/** Whether the calculation counts the weight of the structure itself. */
export const ownWeightOn = (): boolean => modelStore.analysis?.selfWeight === undefined ? uiStore.includeSelfWeight : modelStore.analysis.selfWeight.length > 0;
/** The structure's own weight in the dead case. A project drawn from nothing in PRO starts with none, until somebody adds it among its loads. */
export function countOwnWeight(): void {
  const rule = planSelfWeight(modelStore.model.loadCases, true);
  if (rule.selfWeight.length) modelStore.adoptAnalysis({ selfWeight: rule.selfWeight });
}
