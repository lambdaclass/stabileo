import { cranePatterns, craneSelfWeightKn, craneStations, type CraneInput, type CranePlan, type Runway } from '../crane-loads';
import { TOL, Z, type RoleOf, type ShedLoadModel } from './geometry';

export interface CraneLayout {
  crane: CraneInput;
  roleOf: RoleOf;
  craneSpans?: readonly number[];
  craneLayout?: { spanM: number; railHeightM: number };
}

/**
 * The crane's runways read off the model (each line's span from its x, as the building numbers them),
 * its patterns, whether they are their own mirror image across and along, and its own weight at the
 * middle station for the seismic mass.
 */
export function planCranes(m: ShedLoadModel, input: CraneLayout) {
  const runways: Runway[] = [];
  const beams = [...m.elements.values()].filter((e) => input.roleOf(e.id) === 'craneBeam');
  const xs = [...new Set(beams.map((e) => m.nodes.get(e.nodeI)!.x.toFixed(3)))].sort((a, b) => +a - +b);
  for (const e of beams) {
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    const [lo, hi] = a.y <= b.y ? [a, b] : [b, a];
    const layout = input.craneLayout;
    const k = xs.indexOf(a.x.toFixed(3));
    const span = layout ? Math.floor(a.x / layout.spanM + 1e-9) + 1 : Math.floor(k / 2) + 1;
    const side = layout ? (a.x - (span - 1) * layout.spanM < layout.spanM / 2 ? 'low' : 'high') : k % 2 === 0 ? 'low' : 'high';
    runways.push({ elementId: e.id, y0: lo.y, y1: hi.y, x: a.x, nodeAtY0: lo.id, nodeAtY1: hi.id, span, side, railAboveM: layout ? Math.max(layout.railHeightM - Z(a), 0) : 0 });
  }
  const frames = [...new Set(runways.flatMap((r) => [+r.y0.toFixed(3), +r.y1.toFixed(3)]))].sort((p, q) => p - q);
  const stations = craneStations(frames);
  const plan: CranePlan = cranePatterns(input.crane, runways, stations, input.craneSpans);
  const cov = plan.coverage;
  const allSpans = input.craneLayout ? Math.round((Math.max(...[...m.nodes.values()].map((n) => n.x)) - Math.min(...[...m.nodes.values()].map((n) => n.x))) / input.craneLayout.spanM) : Math.max(0, ...runways.map((r) => r.span));
  const spansMirror = !cov || cov.cranes.every((s) => cov.cranes.includes(allSpans + 1 - s));
  const ends = frames.length ? frames[0]! + frames.at(-1)! : 0;
  const stationsMirror = !cov || cov.stations.every((y) => cov.stations.some((z) => Math.abs(ends - y - z) < TOL));
  const middle = frames[Math.floor((frames.length - 1) / 2)] ?? 0;
  const selfWeight = craneSelfWeightKn(input.crane);
  const mass: Array<{ nodeId: number; kn: number }> = [];
  for (const span of cov?.cranes ?? []) {
    for (const side of ['low', 'high'] as const) {
      const r = runways.find((x) => x.span === span && x.side === side && (Math.abs(x.y0 - middle) < TOL || Math.abs(x.y1 - middle) < TOL));
      if (r) mass.push({ nodeId: Math.abs(r.y0 - middle) < TOL ? r.nodeAtY0 : r.nodeAtY1, kn: selfWeight.kn / 2 });
    }
  }
  const bay = (at: number) => { const r = runways.find((x) => Math.abs(x.y0 - at) < TOL); return r ? r.y1 - r.y0 : 0; };
  return { plan, runways, closed: { x: spansMirror, y: stationsMirror }, mass, selfWeight, middle, bay };
}
