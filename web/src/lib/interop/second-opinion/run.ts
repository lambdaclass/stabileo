import { modelStore, uiStore } from '../../store';
import { readLinks, type InteropLink } from '../link';
import { evaluateDiagramAt } from '../../engine/diagrams-3d';
import { storyDrifts } from '../../engine/story-drift';
import { memberReferenceLine } from '../../engine/member-offsets';
import { meshedDynamicInput } from '../../store/dynamic-input';
import { solveModal3D } from '../../engine/wasm-solver';
import { onMembers } from '../../engine/eigen-mesh';
import type { AnalysisResults3D, ElementForces3D } from '../../engine/types-3d';
import { compareResults, type OurCase, type Ours, type SecondOpinion } from './compare';
import type { Six, XDrift, XMode, XResults } from './results';

export type RunOutcome =
  | { ok: true; opinion: SecondOpinion }
  | { ok: false; reason: 'noLink' | 'solveFailed' | 'modalFailed'; detail?: string };

/** The link of the program's document the model came from: the one named, else the program's latest. */
export function linkFor(program: string, document?: string): InteropLink | null {
  const links = readLinks(modelStore.model as never).map((l) => l.link).filter((l) => l.program === program);
  const named = document ? links.find((l) => l.document === document) : undefined;
  return named ?? links.sort((a, b) => (a.at < b.at ? 1 : -1))[0] ?? null;
}

/**
 * The model on screen solved as it stands and set beside the other program's results. The model
 * must have come from that program (a file or a live session), so its link names every node,
 * member and case as the program does.
 */
export function runSecondOpinion(theirs: XResults, program: string, document?: string): RunOutcome {
  const link = linkFor(program, document);
  if (!link) return { ok: false, reason: 'noLink' };
  const bundle = modelStore.solveCombinations3D(false, uiStore.axisConvention3D === 'leftHand', true);
  if (!bundle || typeof bundle === 'string') return { ok: false, reason: 'solveFailed', ...(bundle ? { detail: bundle } : {}) };
  const solved = (name: string): AnalysisResults3D | undefined => {
    const c = link.cases[name];
    if (c !== undefined && bundle.perCase.has(c)) return bundle.perCase.get(c);
    const k = link.combinations[name] ?? link.combinations[`case:${name}`];
    return k !== undefined ? bundle.perCombo.get(k) : undefined;
  };
  const extNode = new Map(Object.entries(link.nodes).map(([ext, id]) => [id, ext]));
  const pieces = memberPieces(link);
  const cases = new Map<string, OurCase>();
  const names = new Set([...theirs.cases.keys(), ...theirs.drifts.map((d) => d.case)]);
  for (const name of names) {
    const r = solved(name);
    if (r) cases.set(name, ourCase(r, extNode, pieces));
  }
  let modes: XMode[] = [];
  if (theirs.modes.length) {
    try {
      modes = ourModes(Math.min(Math.max(theirs.modes.length, 1), 40));
    } catch (e) {
      return { ok: false, reason: 'modalFailed', detail: e instanceof Error ? e.message : String(e) };
    }
  }
  const drifts = theirs.drifts.length ? ourDrifts(theirs, solved, pieces) : [];
  return { ok: true, opinion: compareResults(theirs, { cases, modes, drifts, extent: modelExtent() } satisfies Ours) };
}

function modelExtent(): number {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const n of modelStore.nodes.values()) {
    const p = [n.x, n.y, n.z ?? 0];
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, p[k]!); hi[k] = Math.max(hi[k]!, p[k]!); }
  }
  return Number.isFinite(lo[0]) ? Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) : 1;
}

/** A member as the program has it, and the pieces Stabileo holds it in: one, or the pieces a meshed floor cut it into. */
type Pieces = Map<string, Array<{ id: number; from: number; to: number }>>;

function memberPieces(link: InteropLink): Pieces {
  const groups = new Map<string, Array<{ id: number; k: number }>>();
  for (const [ext, id] of Object.entries(link.members)) {
    const m = ext.match(/^(.*)#(\d+)$/);
    const base = m && !(m[1]! in link.members) ? m[1]! : ext;
    groups.set(base, [...(groups.get(base) ?? []), { id, k: m && base !== ext ? Number(m[2]) : 0 }]);
  }
  const out: Pieces = new Map();
  for (const [base, list] of groups) {
    list.sort((a, b) => a.k - b.k);
    let at = 0;
    out.set(base, list.map(({ id }) => {
      const e = modelStore.elements.get(id)!;
      const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      const len = Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
      const piece = { id, from: at, to: at + len };
      at += len;
      return piece;
    }));
  }
  return out;
}

/** Stabileo's internal forces as SAP2000 and ETABS give them: P, V2, V3, T, M2, M3, with CSI's local 2 as Stabileo's z and 3 as −y. */
export function csiForces(ef: ElementForces3D, t: number, right: boolean): Six {
  const v = (k: Parameters<typeof evaluateDiagramAt>[1]) => evaluateDiagramAt(ef, k, t, right);
  return [v('axial'), -v('shearZ'), v('shearY'), -v('torsion'), -v('momentZ'), v('momentY')];
}

function ourCase(r: AnalysisResults3D, extNode: ReadonlyMap<number, string>, pieces: Pieces): OurCase {
  const displacements = new Map<string, Six>();
  for (const d of r.displacements) { const ext = extNode.get(d.nodeId); if (ext) displacements.set(ext, [d.ux, d.uy, d.uz, d.rx, d.ry, d.rz]); }
  const reactions = new Map<string, Six>();
  const base: Six = [0, 0, 0, 0, 0, 0];
  for (const q of r.reactions) {
    const v: Six = [q.fx, q.fy, q.fz, q.mx, q.my, q.mz];
    for (let d = 0; d < 6; d++) base[d] += v[d]!;
    const ext = extNode.get(q.nodeId);
    if (ext) reactions.set(ext, v);
  }
  const forces = new Map(r.elementForces.map((f) => [f.elementId, f]));
  return {
    displacements, reactions, base,
    baseAbout(at) {
      const m: [number, number, number] = [base[3], base[4], base[5]];
      for (const q of r.reactions) {
        const n = modelStore.nodes.get(q.nodeId);
        if (!n) continue;
        const rx = n.x - at[0], ry = n.y - at[1], rz = (n.z ?? 0) - at[2];
        m[0] += ry * q.fz - rz * q.fy;
        m[1] += rz * q.fx - rx * q.fz;
        m[2] += rx * q.fy - ry * q.fx;
      }
      return m;
    },
    forcesAt(member, x, right) {
      const list = pieces.get(member);
      if (!list) return undefined;
      const p = list.find((q, k) => (right ? x < q.to - 1e-9 : x <= q.to + 1e-9) || k === list.length - 1)!;
      const ef = forces.get(p.id);
      const e = modelStore.elements.get(p.id);
      if (!ef || !e || !(ef.length > 0)) return undefined;
      const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      const line = memberReferenceLine(e as never, a, b, modelStore.sections as never);
      const L = p.to - p.from;
      const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, uz = ((b.z ?? 0) - (a.z ?? 0)) / L;
      const offI = line.offsetI.x * ux + line.offsetI.y * uy + line.offsetI.z * uz;
      const t = (x - p.from - offI) / ef.length;
      if (t < -1e-6 || t > 1 + 1e-6) return null;
      return csiForces(ef, Math.min(1, Math.max(0, t)), right);
    },
  };
}

function ourModes(n: number): XMode[] {
  const d = meshedDynamicInput();
  const res = onMembers(solveModal3D(d.input, d.densities, n), d.sub) as unknown as string | { modes: Array<{ period: number; massRatioX?: number; massRatioY?: number; massRatioZ?: number }> };
  if (typeof res === 'string') throw new Error(res);
  const ratios = !(d.input.constraints?.length);
  return res.modes.map((m, k) => ({
    mode: k + 1, period: m.period,
    ...(ratios && m.massRatioX !== undefined ? { ux: m.massRatioX, uy: m.massRatioY, uz: m.massRatioZ } : {}),
  }));
}

/** Each story's worst column drift, for every case the other program gives drifts of, named by Stabileo's levels (the program's stories). */
function ourDrifts(theirs: XResults, solved: (name: string) => AnalysisResults3D | undefined, pieces: Pieces): XDrift[] {
  const members = [...pieces].map(([ext, list]) => {
    const first = modelStore.elements.get(list[0]!.id)!, last = modelStore.elements.get(list[list.length - 1]!.id)!;
    return { id: list[0]!.id, nodeI: first.nodeI, nodeJ: last.nodeJ, ext };
  });
  const out: XDrift[] = [];
  for (const name of new Set(theirs.drifts.map((d) => d.case))) {
    const r = solved(name);
    if (!r) continue;
    for (const s of storyDrifts(modelStore.nodes, members, r.displacements, { limit: 1, levels: modelStore.grid?.levels })) {
      if (!s.levelName) continue;
      out.push({ story: s.levelName, case: name, dir: 'X', drift: s.ratioX }, { story: s.levelName, case: name, dir: 'Y', drift: s.ratioY });
    }
  }
  return out;
}
