import type { Engine } from '../kit/engine.svelte';
import { STEEL, type CodeId, type Section } from '../kit/catalog';
import { basisOf, designForces, hangNode, loadingOn, pickSections, size, sizesAt, type Assessment, type Basis, type Loads } from './assess';
import { shapeGeometry, usesPanels, type Geometry, type ShapeId } from './shapes';

export type Candidate = { shape: ShapeId; height: number; panels: number; mass: number };
export type Task = { span: number; code: CodeId; loads: Loads; shapes: readonly ShapeId[] };
type Trial = { shape: ShapeId; depth: number; panels: number };

const DEPTHS = [6, 8, 10, 12, 15].map(d => 1 / d);
const PITCHES = [4, 5, 6, 8].map(d => 1 / d);
const pitched = (s: ShapeId) => s === 'gable' || s === 'fink' || s === 'cantilever';

export const GRAVITY_SHAPES: readonly ShapeId[] = ['pratt', 'howe', 'warren', 'gable', 'fink', 'bowstring'];
export const rivals = (shape: ShapeId): readonly ShapeId[] => (shape === 'cantilever' ? ['cantilever'] : GRAVITY_SHAPES);

/** Shapes, depths and panels a truss of this span is built with: panels from about 1.2 to 2.6 m, and at least four. */
export function trials({ span, shapes }: Pick<Task, 'span' | 'shapes'>): Trial[] {
  const counts = [...new Set([1.2, 1.8, 2.6].map(m => Math.min(20, Math.max(4, 2 * Math.round(span / m / 2)))))];
  return shapes.flatMap(shape => (pitched(shape) ? PITCHES : DEPTHS).flatMap(depth =>
    (usesPanels(shape) ? counts : counts.slice(0, 1)).map(panels => ({ shape, depth, panels }))));
}

type Unit = { geometry: Geometry; bases: Map<string, Basis> };
const units = new Map<string, Unit>();

/** Forces in a truss of unit span: those of any span follow, since only the proportions count. */
function unitBasis(engine: Engine, t: Trial, loads: Loads, any: Section, code: CodeId): { geometry: Geometry; basis: Basis } {
  const name = `${t.shape}${t.depth}${t.panels}`;
  let unit = units.get(name);
  if (!unit) units.set(name, unit = { geometry: shapeGeometry(t.shape, 1, t.depth, t.panels), bases: new Map() });
  const node = loads.hang > 0 ? hangNode(unit.geometry, loads.hangAt) : -1;
  const key = `${loads.deck}${node}`;
  let basis = unit.bases.get(key);
  if (!basis) unit.bases.set(key, basis = basisOf(engine, unit.geometry, { top: any, bottom: any, web: any }, STEEL[code][any.form], loadingOn(unit.geometry, loads)));
  return { geometry: unit.geometry, basis };
}

/** The mass a trial needs for strength, with its own weight taken along the chord as the loads are. */
function screen(engine: Engine, sections: readonly Section[], task: Task, t: Trial): number {
  const { geometry: g, basis } = unitBasis(engine, t, task.loads, sections[0], task.code);
  const lengths = g.bars.map(b => task.span * Math.hypot(g.nodes[b.b].x - g.nodes[b.a].x, g.nodes[b.b].z - g.nodes[b.a].z));
  const live = basis.deck.map((n, k) => n * task.span * task.loads.live + basis.hang[k] * task.loads.hang);
  let own = 0, mass = 0, pick = { top: 0, bottom: 0, web: 0 };
  for (let round = 0; round < 3; round++) {
    const dead = basis.deck.map(n => n * task.span * (task.loads.dead + own));
    pick = pickSections(engine, g, task.code, sections, lengths, designForces(task.code, dead, live), pick);
    const sizes = sizesAt(sections, pick);
    mass = g.bars.reduce((s, b, k) => s + sizes[b.group].mass * lengths[k], 0);
    own = mass * 9.80665 / 1000 / task.span;
  }
  return mass;
}

const sound = (a: Assessment) => a.utilisation <= 1 && a.sag <= a.sagLimit;

export type Found = { best: Candidate | null; byShape: Partial<Record<ShapeId, Candidate>> };

/** Screens every trial for strength, then sizes the lightest in full until none left could be lighter, and the lightest of each shape. */
export function* search(engine: Engine, sections: readonly Section[], task: Task): Generator<void, Found> {
  const screened: (Trial & { mass: number })[] = [];
  for (const trial of trials(task)) {
    screened.push({ ...trial, mass: screen(engine, sections, task, trial) });
    yield;
  }
  screened.sort((a, b) => a.mass - b.mass);
  const found: Found = { best: null, byShape: {} };
  const done = new Set<Trial>();
  const full = (t: Trial) => {
    done.add(t);
    const height = t.depth * task.span, g = shapeGeometry(t.shape, task.span, height, t.panels);
    const a = size(engine, g, task.code, sections, loadingOn(g, task.loads));
    if (!sound(a)) return;
    const candidate: Candidate = { shape: t.shape, height, panels: t.panels, mass: a.mass };
    if (!found.best || a.mass < found.best.mass) found.best = candidate;
    const own = found.byShape[t.shape];
    if (!own || a.mass < own.mass) found.byShape[t.shape] = candidate;
  };
  for (const t of screened.slice(0, 8)) {
    if (found.best && t.mass >= found.best.mass) break;
    full(t);
    yield;
  }
  for (const shape of task.shapes) for (const t of screened.filter(s => s.shape === shape).slice(0, 2)) {
    if (done.has(t)) continue;
    full(t);
    yield;
  }
  return found;
}
