/**
 * What each steel member does in the structure, read from the model's geometry and topology alone,
 * so it holds for a drawn model as for a generated one. A truss is a pair of runs (its chords) joined
 * by at least three lighter runs in their plane (its web), one of them oblique, and no deeper than a
 * third of its longer chord: a braced bay of a frame is as deep as it is wide, and its columns stay
 * columns. The rest is told by direction and by what holds each end.
 */
import type { Element, Node, Section } from '../store/model.svelte';
import { steelRuns, type RunModel, type SteelRun } from '../engine/steel/flange-bracing';
import { steelRole } from './groups';

export type SteelFunction = 'column' | 'beam' | 'secondary' | 'chordTop' | 'chordBottom' | 'chord' | 'post' | 'diagonal' | 'bracing';

export const FUNCTION_ORDER: readonly SteelFunction[] = ['column', 'beam', 'secondary', 'chordTop', 'chordBottom', 'chord', 'post', 'diagonal', 'bracing'];

export interface FunctionModel extends RunModel {
  elements: ReadonlyMap<number, Element>;
  nodes: ReadonlyMap<number, Node>;
  sections: ReadonlyMap<number, Section>;
}

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V): V => { const n = norm(a); return n > 0 ? [a[0] / n, a[1] / n, a[2] / n] : [0, 0, 0]; };

/** Truss depth over its longer chord beyond which a pair of runs joined by members is a frame, not a truss. */
const MAX_DEPTH_RATIO = 1 / 3;
const UPRIGHT = 0.95;
/** A truss stands in a vertical plane: a roof's wind girder, in its slope, is bracing and its purlins stay purlins. */
const PLANE_TILT = 0.3;

/** The function of each of the given steel members. */
export function steelFunctions(model: FunctionModel, ids: readonly number[]): Map<number, SteelFunction> {
  const want = new Set(ids);
  const runs = [...new Set(steelRuns(model, { line: true, ids }).values())];
  const pt = (n: number): V => { const p = model.nodes.get(n)!; return [p.x, p.y, p.z ?? 0]; };
  const dirOf = (r: SteelRun): V => unit(sub(pt(r.nodes[r.nodes.length - 1]!), pt(r.nodes[0]!)));
  const area = (r: SteelRun) => model.sections.get(model.elements.get(r.ids[0]!)!.sectionId)?.a ?? 0;
  const onRun = new Map<number, SteelRun[]>();
  for (const r of runs) for (const n of r.nodes) onRun.set(n, [...(onRun.get(n) ?? []), r]);

  /** Runs joined in a plane by lighter runs: each pair with its web. */
  const pairs = new Map<string, { a: SteelRun; b: SteelRun; web: SteelRun[] }>();
  for (const w of runs) {
    const ends = [w.nodes[0]!, w.nodes[w.nodes.length - 1]!];
    const uw = dirOf(w);
    for (const a of onRun.get(ends[0]!) ?? []) {
      for (const b of onRun.get(ends[1]!) ?? []) {
        if (a === w || b === w || a === b || !(area(w) < area(a) && area(w) < area(b))) continue;
        const n = cross(dirOf(a), uw);
        if (norm(n) < 1e-3) continue;
        const nu = unit(n);
        if (Math.abs(nu[2]) > PLANE_TILT) continue;
        if (Math.abs(dot(nu, dirOf(b))) > 0.05 || Math.abs(dot(nu, sub(pt(b.nodes[0]!), pt(a.nodes[0]!)))) > 0.05 * Math.max(a.total, b.total)) continue;
        const key = a.ids[0]! < b.ids[0]! ? `${a.ids[0]}|${b.ids[0]}` : `${b.ids[0]}|${a.ids[0]}`;
        const p = pairs.get(key) ?? { a: a.ids[0]! < b.ids[0]! ? a : b, b: a.ids[0]! < b.ids[0]! ? b : a, web: [] };
        if (!p.web.includes(w)) p.web.push(w);
        pairs.set(key, p);
      }
    }
  }

  const fn = new Map<SteelRun, SteelFunction>();
  const isPost = (w: SteelRun, chords: SteelRun[]) => {
    const u = dirOf(w);
    return chords.some((c) => Math.abs(dot(u, dirOf(c))) < 0.1) || (chords.every((c) => Math.abs(dirOf(c)[2]) < UPRIGHT) && Math.abs(u[2]) > UPRIGHT);
  };
  const trusses = [...pairs.values()].filter(({ a, b, web }) => {
    if (web.length < 3 || !web.some((w) => !isPost(w, [a, b]))) return false;
    const ua = dirOf(a);
    const depth = Math.max(...web.map((w) => norm(cross(sub(pt(w.nodes[w.nodes.length - 1]!), pt(w.nodes[0]!)), ua))));
    return depth <= MAX_DEPTH_RATIO * Math.max(a.total, b.total);
  });
  for (const { a, b, web } of trusses) {
    const level = Math.abs(dirOf(a)[2]) < UPRIGHT && Math.abs(dirOf(b)[2]) < UPRIGHT;
    const zAt = (r: SteelRun) => web.reduce((s, w) => s + Math.max(...[w.nodes[0]!, w.nodes[w.nodes.length - 1]!].filter((n) => r.nodes.includes(n)).map((n) => pt(n)[2]), -Infinity), 0) / web.length;
    const [top, bottom] = zAt(a) >= zAt(b) ? [a, b] : [b, a];
    for (const [c, f] of level ? [[top, 'chordTop'], [bottom, 'chordBottom']] as const : [[a, 'chord'], [b, 'chord']] as const) {
      const had = fn.get(c);
      fn.set(c, had && had !== f ? 'chord' : f);
    }
  }
  for (const { a, b, web } of trusses) for (const w of web) if (!fn.has(w)) fn.set(w, isPost(w, [a, b]) ? 'post' : 'diagonal');

  const held = new Set([...model.supports.values()].map((s) => s.nodeId));
  const columnAt = new Set<number>();
  for (const r of runs) {
    if (fn.has(r) || steelRole(model.elements.get(r.ids[0]!)!, model.nodes) !== 'column') continue;
    fn.set(r, 'column');
    for (const n of r.nodes) columnAt.add(n);
  }
  for (const r of runs) {
    if (fn.has(r)) continue;
    const role = steelRole(model.elements.get(r.ids[0]!)!, model.nodes);
    if (role === 'brace') { fn.set(r, 'bracing'); continue; }
    const ends = [r.nodes[0]!, r.nodes[r.nodes.length - 1]!];
    const onBeams = ends.every((n) => !held.has(n) && !columnAt.has(n) && (onRun.get(n) ?? []).some((o) => o !== r && fn.get(o) !== 'column' && steelRole(model.elements.get(o.ids[0]!)!, model.nodes) !== 'brace'));
    fn.set(r, onBeams ? 'secondary' : 'beam');
  }

  const out = new Map<number, SteelFunction>();
  for (const [r, f] of fn) for (const id of r.ids) if (want.has(id)) out.set(id, f);
  return out;
}
