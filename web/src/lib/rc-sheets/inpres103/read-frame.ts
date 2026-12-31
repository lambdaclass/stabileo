import type { Edition103 } from '../../codes/inpres103/basis';
import type { AnalysisResults3D, ElementForces3D } from '../../engine/types-3d';
import { extractForcesAtStation, type StationForces } from '../../engine/station-forces';
import type { BeamDemand } from '../beam-row';
import type { ColumnDemand } from '../column-row';
import { bending, columnDemands, wallDemands, type DemandInput, type El } from '../demands';
import type { WallDemand } from '../wall-row';
import { wallsBelow } from './walls';
import type { AxisQuake, FrameCases103 } from './types';

export interface Case103 { id: number; type: string; result: AnalysisResults3D }
export interface Combination103 { factors: ReadonlyArray<{ caseId: number; factor: number }> }

/** Of the shear of the case that pushes most, what another must reach to count as one that sways the frame. */
const SWAY_SHARE = 0.05;
const SNOW_LEAST = 0.2;

type Forces = Map<number, ElementForces3D>;
type Plan = [number, number];

/** The gravity each edition adds the earthquake to, by case, with f1 and f2 at their upper bounds. */
function ownGravity(e: Edition103, cases: readonly Case103[], snow: number): Array<Map<number, number>> {
  const of = (dead: number, live: number, white: number) => new Map(cases.flatMap((c) => {
    const k = c.type === 'D' ? dead : c.type === 'L' ? live : c.type === 'S' ? white : 0;
    return k ? [[c.id, k] as const] : [];
  }));
  return e === '2021' ? [of(1, 1, snow)] : [of(1.2, 1, snow), of(0.9, 0, 0)];
}

const elementsOf = (m: DemandInput, keys: readonly string[] | undefined): El[] => (keys ?? []).map((k) => m.elements.get(Number(k.slice(1)))).filter((e): e is El => !!e);

/**
 * Leaves on each span and storey what the earthquake alone gives it, case by case and at the
 * factor its combinations take it with, and the gravity that comes with it. A case of type E that
 * pushes the frame nowhere, as the vertical earthquake, counts with the gravity. Where there are
 * walls, gives back what every case puts on them and on the columns standing in them.
 */
export function readFrame103(m: DemandInput, beams: readonly BeamDemand[], columns: readonly ColumnDemand[], cases: readonly Case103[], combinations: readonly Combination103[], edition: Edition103, walls: readonly WallDemand[] = []): FrameCases103 | undefined {
  const forces = new Map(cases.map((c) => [c.id, new Map(c.result.elementForces.map((f) => [f.elementId, f])) as Forces]));
  const quakes = cases.filter((c) => c.type === 'E');
  const seismic = combinations.filter((k) => k.factors.some((f) => f.factor !== 0 && quakes.some((q) => q.id === f.caseId)));
  const scale = (id: number) => Math.max(0, ...seismic.flatMap((k) => k.factors.filter((f) => f.caseId === id).map((f) => Math.abs(f.factor)))) || 1;

  const plans = columns.map((d) => {
    const run = elementsOf(m, d.memberKeys), low = run[0], high = run[run.length - 1];
    if (!low || !high || !d.nodes) return null;
    const up = (e: El, node: number, foot: boolean) => (foot ? e.nodeI === node : e.nodeJ === node);
    return { d, low, high, lowUp: up(low, d.nodes.bottom, true), highUp: up(high, d.nodes.top, false) };
  });
  type Placed = NonNullable<(typeof plans)[number]>;
  const foot = (p: Placed, by: Forces): StationForces | undefined => { const f = by.get(p.low.id); return f && extractForcesAtStation(f, p.lowUp ? 0 : 1); };
  const head = (p: Placed, by: Forces): StationForces | undefined => { const f = by.get(p.high.id); return f && extractForcesAtStation(f, p.highUp ? 1 : 0); };
  const pushOf = (p: Placed, by: Forces): Plan => {
    const f = foot(p, by), ax = p.d.plan;
    if (!f || !ax) return [0, 0];
    const s = p.lowUp ? 1 : -1;
    return [s * (f.vy * ax.ey[0] + f.vz * ax.ez[0]), s * (f.vy * ax.ey[1] + f.vz * ax.ez[1])];
  };
  const heads = new Set(columns.flatMap((d) => (d.nodes ? [d.nodes.top] : [])));
  const base = plans.filter((p): p is Placed => !!p && !heads.has(p.d.nodes!.bottom));
  const alone: DemandInput = { ...m, sets: cases.map((c) => ({ name: String(c.id), result: c.result })) };
  const byCase = walls.length ? { walls: wallDemands(alone), columns: columnDemands(alone) } : undefined;
  const lower = wallsBelow(walls), standing = new Set(walls.filter((w) => !lower.has(w.key) && !w.segment?.cut).map((w) => w.key));
  const wallsPush = (id: number): Plan => (byCase?.walls ?? []).filter((w) => standing.has(w.key)).reduce<Plan>((t, w) => { const g = w.combos.find((k) => k.combo === String(id))?.global; return g ? [t[0] + g.vx, t[1] + g.vy] : t; }, [0, 0]);
  const total = quakes.map((q) => base.reduce<Plan>((t, p) => { const v = pushOf(p, forces.get(q.id)!); return [t[0] + v[0], t[1] + v[1]]; }, wallsPush(q.id)));
  const strongest = Math.max(0, ...total.map((v) => Math.hypot(...v)));
  const sways = quakes.filter((_, i) => strongest > 0 && Math.hypot(...total[i]!) >= SWAY_SHARE * strongest);
  const swayIds = new Set(sways.map((q) => q.id));

  const snowCases = new Set(cases.filter((c) => c.type === 'S').map((c) => c.id));
  const snow = Math.max(SNOW_LEAST, ...seismic.flatMap((k) => k.factors.filter((f) => snowCases.has(f.caseId)).map((f) => Math.abs(f.factor))));
  const gravities = [...ownGravity(edition, cases, snow), ...seismic.map((k) => {
    const by = new Map<number, number>();
    for (const f of k.factors) if (!swayIds.has(f.caseId) && f.factor) by.set(f.caseId, (by.get(f.caseId) ?? 0) + f.factor);
    return by;
  })];
  /** What each gravity gives of a quantity read case by case. */
  const under = (read: (by: Forces) => number | undefined): number[] => gravities.map((g) => [...g].reduce((t, [id, k]) => { const by = forces.get(id), x = by && read(by); return t + (x === undefined ? NaN : k * x); }, 0));

  for (const d of beams) {
    const run = elementsOf(m, d.memberKeys), first = run[0], last = run[run.length - 1];
    if (!first || !last || !d.line) { delete d.inpres; continue; }
    const startUp = first.nodeI === d.line.startNode, endUp = last.nodeJ === d.line.endNode;
    const at = (by: Forces, end: 'start' | 'end') => { const e = end === 'start' ? first : last, f = by.get(e.id); return f && bending(m, e, extractForcesAtStation(f, end === 'start' ? (startUp ? 0 : 1) : endUp ? 1 : 0)); };
    const quake = { start: [] as number[], end: [] as number[], v: [] as number[] };
    for (const q of sways) {
      const by = forces.get(q.id)!, k = scale(q.id), a = at(by, 'start'), b = at(by, 'end');
      quake.start.push(k * (a?.my ?? NaN)); quake.end.push(k * (b?.my ?? NaN)); quake.v.push(k * Math.max(Math.abs(a?.vz ?? NaN), Math.abs(b?.vz ?? NaN)));
    }
    const shears = [...under((by) => at(by, 'start')?.vz), ...under((by) => at(by, 'end')?.vz)].map(Math.abs);
    d.inpres = { gravity: { max: Math.max(...shears), min: Math.min(...shears) }, quake };
  }

  const combos = m.sets.filter((x) => x.seismic).map((x) => x.name);
  plans.forEach((p, i) => {
    const d = columns[i]!;
    if (!p || !sways.length) { delete d.inpres; return; }
    const axis = (key: 'my' | 'mz', v: 'vz' | 'vy'): AxisQuake => ({
      top: sways.map((q) => scale(q.id) * (head(p, forces.get(q.id)!)?.[key] ?? NaN)),
      bottom: sways.map((q) => scale(q.id) * (foot(p, forces.get(q.id)!)?.[key] ?? NaN)),
      v: sways.map((q) => { const by = forces.get(q.id)!; return scale(q.id) * Math.max(Math.abs(foot(p, by)?.[v] ?? NaN), Math.abs(head(p, by)?.[v] ?? NaN)); }),
      gravity: {
        top: Math.max(...under((by) => head(p, by)?.[key]).map(Math.abs)), bottom: Math.max(...under((by) => foot(p, by)?.[key]).map(Math.abs)),
        v: Math.max(...under((by) => foot(p, by)?.[v]).map(Math.abs), ...under((by) => head(p, by)?.[v]).map(Math.abs)),
      },
    });
    const axial = [...under((by) => { const f = foot(p, by); return f && -f.n; }), ...under((by) => { const f = head(p, by); return f && -f.n; })];
    d.inpres = {
      x: axis('my', 'vz'), y: axis('mz', 'vy'),
      push: sways.map((q) => pushOf(p, forces.get(q.id)!).map((v) => scale(q.id) * v) as Plan),
      gravity: { min: Math.min(...axial), max: Math.max(...axial) }, combos, cases: sways.map((q) => String(q.id)),
    };
  });
  return byCase && {
    ...byCase,
    quakes: sways.map((q) => ({ name: String(q.id), factor: scale(q.id), push: total[quakes.indexOf(q)]! })),
    gravities: gravities.map((g) => [...g].map(([id, k]) => [String(id), k] as const)),
    dead: cases.filter((c) => c.type === 'D').map((c) => String(c.id)),
  };
}
