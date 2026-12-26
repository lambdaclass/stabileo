import { beforeAll, describe, expect, it } from 'vitest';
import { initSolver } from '../../../engine/wasm-solver';
import { TRUSS_KINDS } from '../../../engine/generators/truss-topology';
import type { ShedParams } from '../../../engine/generators/shed';
import { shedLoadPlan } from '../../shed-loads';
import { outcomeFromToolCall } from '../build-model';
import { buildGenerated, topologyOf, type GeneratedSpec } from '../parametric';
import { carriesRoof } from '../../../engine/generators/truss-topology';
import { loadCodesAt } from '../../site/project-codes';
import { regulationsStore } from '../../../store/regulations.svelte';

beforeAll(async () => { await initSolver(); });

const DEAD = 0.3, LIVE = 0.6;
/** A roof of trusses without purlins stands only once something is added between them, so it is refused to the assistant and made here from the one with them. */
function shed({ purlins = true, ...over }: { purlins?: boolean }): GeneratedSpec {
  const o = outcomeFromToolCall('create_shed', { span_m: 24, bay_m: 6, frames: 4, clear_height_m: 7, dead_load: DEAD, live_load: LIVE, interpretation: 'x', ...over } as never, undefined, true);
  if (o?.kind !== 'generated') throw new Error(`answered ${o?.kind}`);
  (o.spec.params as ShedParams).purlins = purlins;
  return o.spec;
}
/** The roof's surface along its slopes, by the outline of one span of its frames alone, as many times as there are spans. */
function roofArea(spec: GeneratedSpec): { slope: number; plan: number } {
  const spans = (spec.params as ShedParams).spans ?? 1;
  if (spans > 1) { const one = roofArea({ ...spec, params: { ...(spec.params as ShedParams), spans: 1 } }); return { slope: spans * one.slope, plan: spans * one.plan }; }
  const p = spec.params as ShedParams, t = topologyOf(spec), length = p.bayM * (p.frames - 1), top = new Map<string, { x: number; z: number }>();
  for (const m of t.members) if ((m.role === 'chord' || m.role === 'rafter') && Math.abs(t.nodes[m.a]!.x - t.nodes[m.b]!.x) > 1e-6) for (const n of [t.nodes[m.a]!, t.nodes[m.b]!]) {
    if (Math.abs(n.y) > 1e-6 || n.z < p.clearHeightM - 1e-6) continue;
    const k = n.x.toFixed(4), have = top.get(k);
    if (!have || n.z > have.z) top.set(k, n);
  }
  const line = [...top.values()].sort((a, b) => a.x - b.x);
  return { slope: length * line.slice(1).reduce((s, n, k) => s + Math.hypot(n.x - line[k]!.x, n.z - line[k]!.z), 0), plan: length * (line.at(-1)!.x - line[0]!.x) };
}
type Model = ReturnType<typeof buildGenerated>['json'];
function byCase(m: Model): Map<number, number> {
  const at = new Map(m.nodes.map((n) => [n.id, n])), els = new Map(m.elements.map((e) => [e.id, e])), out = new Map<number, number>();
  for (const { type, data } of m.loads as Array<{ type: string; data: Record<string, number> }>) {
    const e = els.get(data.elementId!), a = e && at.get(e.nodeI)!, b = e && at.get(e.nodeJ)!;
    const v = type === 'distributed3d' ? -((data.qZI! + data.qZJ!) / 2) * Math.hypot(a!.x - b!.x, a!.y - b!.y, a!.z - b!.z) : -data.fz!;
    out.set(data.caseId!, (out.get(data.caseId!) ?? 0) + v);
  }
  return out;
}

const cases = TRUSS_KINDS.flatMap((kind) => [
  { truss: { kind } },
  { truss: { kind }, eave_beams: false },
  { truss: { kind }, columns: { kind: 'solid' } },
  { truss: { kind }, columns: { kind: 'solid' }, spans: 2 },
  { truss: { kind, monopitch: true }, columns: { kind: 'solid' } },
  { truss: { kind, monopitch: true }, columns: { kind: 'solid' }, spans: 2 },
  { truss: { kind, monopitch: true }, spans: 3 },
  { truss: { kind, monopitch: true }, spans: 3, purlins: false },
  { truss: { kind, panels_per_half: 1 }, columns: { kind: 'solid' } },
  { truss: { kind }, purlins: false },
]);
describe('the whole roof is loaded, whatever carries it', () => {
  it.each(cases.map((c) => [JSON.stringify(c), c] as const))('%s', (_n, over) => {
    const spec = shed(over), area = roofArea(spec), topology = topologyOf(spec), { json } = buildGenerated(spec, topology, 'x'), sums = [...byCase(json).values()].sort((a, b) => a - b);
    expect(area.plan).toBeCloseTo(24 * 18 * ((over as { spans?: number }).spans ?? 1), 6);
    expect(sums).toHaveLength(2);
    expect(sums[0]).toBeCloseTo(DEAD * area.slope, 6);
    expect(sums[1]).toBeCloseTo(LIVE * area.plan, 6);
    if ((over as { purlins?: boolean }).purlins === false) return;

    const map = <T extends { id: number }>(rows: readonly T[]) => new Map(rows.map((r) => [r.id, r]));
    const plan = shedLoadPlan({
      model: { nodes: map(json.nodes), elements: map(json.elements), sections: map(json.sections), materials: map(json.materials) } as never,
      roleOf: (id) => (carriesRoof(topology.members[id - 1]) ? 'purlin' : topology.members[id - 1]?.role ?? 'bracing'),
      clearHeight: 7, dead: DEAD, live: LIVE, codes: loadCodesAt(regulationsStore.roles, undefined),
    });
    const at = map(json.nodes), els = map(json.elements);
    const total = (type: string) => plan.distributed.filter((d) => d.caseType === type).reduce((s, d) => { const e = els.get(d.elementId)!, a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!; return s - d.q * Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }, 0);
    expect(total('D')).toBeCloseTo(DEAD * area.slope, 6);
    expect(total('Lr')).toBeCloseTo(LIVE * area.plan, 6);
  });
});
