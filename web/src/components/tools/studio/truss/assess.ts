import type { SolverInput } from '../../../../lib/engine/types';
import type { Engine } from '../kit/engine.svelte';
import { FACTORS, STEEL, type CodeId, type Section, type Steel } from '../kit/catalog';
import { checkAxial, wallHolds, type AxialResult } from '../kit/axial-check';
import { GROUPS, type Geometry, type Group } from './shapes';

export const GRAVITY = 9.80665;
/** The deflection a truss is accepted with, as a share of its span (twice that for a cantilever's tip). */
export const DEFLECTION = 1 / 300;
const SLENDER_COMPRESSION = 200, SLENDER_TENSION = 300;

/** What the truss carries: loads per metre on a chord, and one hung from the joint nearest to a share of the span. */
export type Loads = { deck: 'top' | 'bottom'; dead: number; live: number; hang: number; hangAt: number };
/** The same, with the hung load on a node of one geometry. */
export type Loading = { deck: 'top' | 'bottom'; dead: number; live: number; hang: number; hangAt: number };
export type Sizes = Record<Group, Section>;

export type BarResult = { length: number; n: number; service: number; ratio: number; mode: AxialResult['mode']; slenderness: number };
export type NodeResult = { ux: number; uz: number };

export type Assessment = {
  geometry: Geometry; sizes: Sizes; steel: Steel; code: CodeId;
  bars: BarResult[]; nodes: NodeResult[]; reactions: { node: number; fx: number; fz: number }[];
  governing: number; utilisation: number;
  /** Largest service deflection, its node and the limit, m. */
  sag: number; sagNode: number; sagLimit: number;
  /** Steel, kg, and the service load it carries, kN. */
  mass: number; load: number;
  /** The [dead, live] factors behind the forces of the bars. */
  factors: readonly (readonly [number, number])[];
  /** Σ|N| (kN) and Σ|N|·L (kN·m) under the factored loads. */
  forceSum: number; forcePath: number;
  /** Σ|N|·L over what the same steel would carry at its yield strength. */
  steelUse: number;
};
export type Refusal = { mechanism: true; nodes: number[] } | { mechanism: false; invalid: 'loose' | 'overlap' };

/** The lower joint nearest to `share` of the span. */
export function hangNode(g: Geometry, share: number): number {
  const xs = g.nodes.map(n => n.x), left = Math.min(...xs), x = left + share * (Math.max(...xs) - left);
  return g.nodes.reduce((best, n, k) => {
    const d = Math.abs(n.x - x), b = Math.abs(g.nodes[best].x - x);
    return d < b - 1e-9 || (d <= b + 1e-9 && n.z < g.nodes[best].z) ? k : best;
  }, 0);
}

export const loadingOn = (g: Geometry, loads: Loads): Loading => ({ ...loads, hangAt: loads.hang > 0 ? hangNode(g, loads.hangAt) : 0 });

const lengthOf = (g: Geometry, k: number) => Math.hypot(g.nodes[g.bars[k].b].x - g.nodes[g.bars[k].a].x, g.nodes[g.bars[k].b].z - g.nodes[g.bars[k].a].z);

/** The span each node of the loaded chord holds, from halfway to its neighbours out to the ends. */
export function tributary(g: Geometry, deck: 'top' | 'bottom'): number[] {
  const share = g.nodes.map(() => 0);
  const loaded = new Set<number>();
  for (const b of g.bars) if (b.group === deck) { loaded.add(b.a); loaded.add(b.b); }
  if (!loaded.size) for (const [k, n] of g.nodes.entries()) if (n.chord === deck) loaded.add(k);
  const order = [...loaded].sort((p, q) => g.nodes[p].x - g.nodes[q].x);
  if (!order.length) return share;
  const xs = g.nodes.map(n => n.x), left = Math.min(...xs), right = Math.max(...xs);
  order.forEach((node, k) => {
    const x = g.nodes[node].x;
    const from = k === 0 ? left : (g.nodes[order[k - 1]].x + x) / 2, to = k === order.length - 1 ? right : (g.nodes[order[k + 1]].x + x) / 2;
    share[node] += to - from;
  });
  return share;
}

export function trussModel(g: Geometry, sizes: Sizes, steel: Steel, loads: SolverInput['loads'] = []): SolverInput {
  return {
    nodes: new Map(g.nodes.map((n, k) => [k + 1, { id: k + 1, x: n.x, z: n.z }])),
    materials: new Map([[1, { id: 1, e: steel.e, nu: 0.3 }]]),
    sections: new Map(GROUPS.map((group, k) => [k + 1, { id: k + 1, a: sizes[group].a, iz: sizes[group].i }])),
    elements: new Map(g.bars.map((b, k) => [k + 1, { id: k + 1, type: 'truss' as const, nodeI: b.a + 1, nodeJ: b.b + 1, materialId: 1, sectionId: GROUPS.indexOf(b.group) + 1, hingeStart: true, hingeEnd: true }])),
    supports: new Map(g.supports.map((s, k) => [k + 1, { id: k + 1, nodeId: s.node + 1, type: s.type }])),
    loads,
  };
}

/** Steel weight on each joint, kN: half of every bar that reaches it. */
export function selfWeight(g: Geometry, sizes: Sizes): number[] {
  const down = g.nodes.map(() => 0);
  g.bars.forEach((b, k) => { const half = sizes[b.group].mass * lengthOf(g, k) * GRAVITY / 2000; down[b.a] += half; down[b.b] += half; });
  return down;
}

const nodal = (down: number[]): SolverInput['loads'] => down.flatMap((p, k) => (p ? [{ type: 'nodal' as const, data: { nodeId: k + 1, fx: 0, fz: -p, my: 0 } }] : []));
const barForces = (engine: Engine, g: Geometry, sizes: Sizes, steel: Steel, down: number[]) => {
  const forces = new Map(engine.solve(trussModel(g, sizes, steel, nodal(down))).elementForces.map(f => [f.elementId, f.nStart]));
  return g.bars.map((_, k) => forces.get(k + 1) ?? 0);
};

/** Bar forces for 1 kN/m along the loaded chord and for 1 kN hung. */
export type Basis = { deck: number[]; hang: number[] };

/** Equilibrium alone gives the forces: they do not change with the tubes. */
export const determinate = (g: Geometry) => g.bars.length + g.supports.reduce((s, r) => s + (r.type === 'pinned' ? 2 : 1), 0) === 2 * g.nodes.length;

const bases = new WeakMap<Geometry, Map<string, Basis>>();
export function basisOf(engine: Engine, g: Geometry, sizes: Sizes, steel: Steel, loading: Pick<Loading, 'deck' | 'hang' | 'hangAt'>): Basis {
  const solve = (): Basis => ({
    deck: barForces(engine, g, sizes, steel, tributary(g, loading.deck)),
    hang: loading.hang > 0 ? barForces(engine, g, sizes, steel, g.nodes.map((_, k) => (k === loading.hangAt ? 1 : 0))) : g.bars.map(() => 0),
  });
  if (!determinate(g)) return solve();
  const key = `${loading.deck}${loading.hang > 0 ? loading.hangAt : ''}`;
  let known = bases.get(g);
  if (!known) bases.set(g, known = new Map());
  let basis = known.get(key);
  if (!basis) known.set(key, basis = solve());
  return basis;
}

/** The factored force of the combination that is largest in each bar; rounding noise is no force. */
export function designForces(code: CodeId, dead: readonly number[], live: readonly number[]): number[] {
  const all = dead.map((d, k) => FACTORS[code].map(([fd, fl]) => fd * d + fl * live[k]).reduce((best, v) => (Math.abs(v) > Math.abs(best) ? v : best)));
  const largest = Math.max(...all.map(Math.abs));
  return all.map(v => (Math.abs(v) <= 1e-9 * largest ? 0 : v));
}

/** The combinations of the code that give the force of some bar. */
export function governingFactors(code: CodeId, dead: readonly number[], live: readonly number[]) {
  const governs = new Set(designForces(code, dead, live).flatMap((n, k) => (n ? [FACTORS[code].findIndex(([fd, fl]) => fd * dead[k] + fl * live[k] === n)] : [])));
  return FACTORS[code].filter((_, c) => governs.has(c));
}

const liveForces = (basis: Basis, loading: Loading) => basis.deck.map((n, k) => n * loading.live + basis.hang[k] * loading.hang);

export function refuse(engine: Engine, g: Geometry, sizes: Sizes, steel: Steel): Refusal | null {
  const used = new Set(g.bars.flatMap(b => [b.a, b.b]));
  if (g.nodes.some((_, k) => !used.has(k))) return { mechanism: false, invalid: 'loose' };
  if (g.bars.some((_, k) => lengthOf(g, k) < 0.05)) return { mechanism: false, invalid: 'overlap' };
  const kinematics = engine.analyzeKinematics(trussModel(g, sizes, steel));
  if (!(kinematics.mechanismModes > 0) && kinematics.isSolvable !== false) return null;
  return { mechanism: true, nodes: (kinematics.mechanismNodes as number[] ?? []).map(id => id - 1) };
}

export function assess(engine: Engine, g: Geometry, code: CodeId, sizes: Sizes, loading: Loading): Assessment {
  const steel = STEEL[code][sizes.top.form];
  const share = tributary(g, loading.deck);
  const down = selfWeight(g, sizes).map((w, k) => w + share[k] * (loading.dead + loading.live) + (loading.hang > 0 && k === loading.hangAt ? loading.hang : 0));
  const answer = engine.solve(trussModel(g, sizes, steel, nodal(down)));
  const axial = new Map(answer.elementForces.map(f => [f.elementId, f.nStart]));
  const moved = new Map(answer.displacements.map(d => [d.nodeId, d]));
  const held = new Map(answer.reactions.map(r => [r.nodeId, r]));
  const service = g.bars.map((_, k) => axial.get(k + 1) ?? 0);
  const live = liveForces(basisOf(engine, g, sizes, steel, loading), loading);
  const dead = service.map((n, k) => n - live[k]), forces = designForces(code, dead, live);
  const lengths = g.bars.map((_, k) => lengthOf(g, k));
  const checks = checkAxial(engine, code, g.bars.map((b, k) => ({ section: sizes[b.group], steel, length: lengths[k], n: forces[k] })));
  const bars = g.bars.map((b, k): BarResult => ({
    length: lengths[k], n: forces[k], service: service[k],
    ratio: checks[k].ratio, mode: checks[k].mode, slenderness: lengths[k] / sizes[b.group].r,
  }));
  const nodes = g.nodes.map((_, k): NodeResult => ({ ux: moved.get(k + 1)?.ux ?? 0, uz: moved.get(k + 1)?.uz ?? 0 }));
  const sagNode = nodes.reduce((best, n, k) => (Math.abs(n.uz) > Math.abs(nodes[best].uz) ? k : best), 0);
  const xs = g.nodes.map(n => n.x), span = Math.max(...xs) - Math.min(...xs);
  const heldAt = g.supports.map(s => g.nodes[s.node].x);
  const oneSided = heldAt.length > 0 && Math.max(...heldAt) - Math.min(...heldAt) < 0.05 * span;
  const mass = bars.reduce((s, b, k) => s + b.length * sizes[g.bars[k].group].mass, 0);
  const forcePath = bars.reduce((s, b) => s + Math.abs(b.n) * b.length, 0);
  const strength = bars.reduce((s, b, k) => s + sizes[g.bars[k].group].a * b.length, 0) * steel.fy * 1000;
  const governing = bars.reduce((best, b, k) => (b.ratio > bars[best].ratio ? k : best), 0);
  return {
    geometry: g, sizes, steel, code, bars, nodes, factors: governingFactors(code, dead, live),
    reactions: g.supports.map(s => ({ node: s.node, fx: held.get(s.node + 1)?.rx ?? 0, fz: held.get(s.node + 1)?.rz ?? 0 })),
    governing, utilisation: bars[governing].ratio,
    sag: Math.abs(nodes[sagNode].uz), sagNode, sagLimit: DEFLECTION * span * (oneSided ? 2 : 1),
    mass, load: share.reduce((s, v) => s + v, 0) * (loading.dead + loading.live) + loading.hang,
    forceSum: bars.reduce((s, b) => s + Math.abs(b.n), 0), forcePath, steelUse: strength > 0 ? forcePath / strength : 0,
  };
}

export function stock(code: CodeId, sections: readonly Section[]): Section[] {
  return sections.filter(s => wallHolds(code, s, STEEL[code][s.form])).sort((a, b) => a.mass - b.mass);
}

export type Choice = Record<Group, number>;
const START: Choice = { top: 0, bottom: 0, web: 0 };

/** The first section of the stock, from the ones already picked up, that passes the code in every bar of its group. */
export function pickSections(engine: Engine, g: { bars: Geometry['bars'] }, code: CodeId, sections: readonly Section[], lengths: readonly number[], forces: readonly number[], from: Choice = START): Choice {
  const last = sections.length - 1, pick = { ...from };
  for (const group of GROUPS) {
    const members = g.bars.flatMap((b, k) => (b.group === group ? [k] : []));
    if (!members.length) continue;
    const passes = (index: number) => {
      const section = sections[index], steel = STEEL[code][section.form];
      if (members.some(k => lengths[k] / section.r > (forces[k] < 0 ? SLENDER_COMPRESSION : SLENDER_TENSION) || Math.abs(forces[k]) > section.a * steel.fy * 1000)) return false;
      return checkAxial(engine, code, members.map(k => ({ section, steel, length: lengths[k], n: forces[k] }))).every(r => r.ratio <= 1);
    };
    while (pick[group] < last && !passes(pick[group])) pick[group]++;
  }
  return pick;
}

const same = (p: Choice, q: Choice) => GROUPS.every(group => p[group] === q[group]);
export const sizesAt = (sections: readonly Section[], pick: Choice): Sizes => ({ top: sections[pick.top], bottom: sections[pick.bottom], web: sections[pick.web] });

/**
 * The lightest tube for each chord and for the web that passes the code in every bar, then heavier
 * chords while the truss sags over the limit. The tubes only grow from one round to the next, so the
 * rounds end; when the stock does too, the heaviest tube is left and its check says it fails.
 */
export function size(engine: Engine, g: Geometry, code: CodeId, sections: readonly Section[], loading: Loading): Assessment {
  const last = sections.length - 1, steel = STEEL[code][sections[0].form];
  const lengths = g.bars.map((_, k) => lengthOf(g, k));
  const basis = basisOf(engine, g, sizesAt(sections, START), steel, loading);
  const live = liveForces(basis, loading);
  let pick = pickSections(engine, g, code, sections, lengths, designForces(code, basis.deck.map(n => n * loading.dead), live));
  let result = assess(engine, g, code, sizesAt(sections, pick), loading);
  for (let round = 0; round < 24; round++) {
    const next = pickSections(engine, g, code, sections, lengths, result.bars.map(b => b.n), pick);
    if (same(next, pick) && result.sag > result.sagLimit) {
      const wanted = Math.min(2, result.sag / result.sagLimit);
      for (const group of ['top', 'bottom'] as const) {
        const k = sections.findIndex((s, j) => j > pick[group] && s.a >= sections[pick[group]].a * wanted);
        next[group] = k < 0 ? last : k;
      }
    }
    if (same(next, pick)) break;
    pick = next;
    result = assess(engine, g, code, sizesAt(sections, pick), loading);
  }
  return result;
}
