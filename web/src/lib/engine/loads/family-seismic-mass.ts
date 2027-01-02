import { EngineMessageError, msg } from '../../codes/message';
import { seismicInventory } from '../../model/loads/seismic-inventory';
import { fromLoadPlan } from '../../model/loads/generation-owner';
import { G } from '../dynamics/requests';
import { memberReferenceLine } from '../member-offsets';
import { hasShellOffset } from '../shell-offsets';
import { selfWeightByLevel, snowWeightByLevel, type LevelMass, type LoadPlanInput, type PlanSink, type PlannedDistributed, type PlannedNodal } from './load-plan';
import type { WindModel } from './wind-cases';
import { levelLoads } from './wind-plan-forces';
import { ringArea } from './gravity-shell-partition';
import type { GravityLayout } from './plan-gravity';
import type { RoofLiveInputs, RoofLiveResult } from '../../codes/cirsoc101/roof-live';

type Point = { x: number; y: number };
type ElementOf = LoadPlanInput['model']['elements'] extends Map<number, infer E> ? E : never;
type Moment = { weight: number; x: number; y: number };
const empty = (): Moment => ({ weight: 0, x: 0, y: 0 });
function unresolved(): never { throw new EngineMessageError(msg('loadPlan.blocked.seismicMassLocation')); }

function add(m: Moment, w: number, point: Point) {
  if (!Number.isFinite(w) || w < 0 || !Number.isFinite(point.x) || !Number.isFinite(point.y)) unresolved();
  m.weight += w;
  m.x += w * point.x;
  m.y += w * point.y;
}

function interpolate(a: Point, b: Point, t: number): Point {
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
}

function centroid(points: readonly Point[]): Point {
  const origin = points[0] ?? unresolved();
  let area = 0, x = 0, y = 0;
  for (let i = 1; i + 1 < points.length; i++) {
    const a = points[i]!, b = points[i + 1]!;
    const ax = a.x - origin.x, ay = a.y - origin.y, bx = b.x - origin.x, by = b.y - origin.y;
    const cross = ax * by - ay * bx;
    area += cross;
    x += cross * (ax + bx);
    y += cross * (ay + by);
  }
  if (!area) unresolved();
  return { x: origin.x + x / (3 * area), y: origin.y + y / (3 * area) };
}

function panelCentre(panel: GravityLayout['panels'][number]): Point {
  const polygons = panel.massFootprint ?? unresolved();
  let area = 0, x = 0, y = 0;
  const [ox, oy] = panel.polygon[0] ?? unresolved();
  for (const polygon of polygons) for (const [i, ring] of polygon.entries()) {
    const w = (i ? -1 : 1) * ringArea(ring);
    if (!w) continue;
    const p = centroid(ring.map(([x, y]) => ({ x: x - ox, y: y - oy })));
    x += p.x * w;
    y += p.y * w;
    area += w;
  }
  if (!(area > 0)) unresolved();
  return { x: ox + x / area, y: oy + y / area };
}

function nodeCentre(nodes: WindModel['nodes'], ids: readonly number[]): Point {
  if (!ids.length) unresolved();
  const pts = ids.map(id => nodes.get(id) ?? unresolved());
  return { x: pts.reduce((sum, p) => sum + p.x, 0) / pts.length, y: pts.reduce((sum, p) => sum + p.y, 0) / pts.length };
}

export function seismicLevelLoads(nodes: WindModel['nodes'], level: LevelMass, fx: number, fy: number, accidental: number) {
  const cm = level.centreOfMass ?? unresolved(), reference = nodeCentre(nodes, level.nodeIds);
  return levelLoads(nodes, level.nodeIds, fx, fy, accidental + (cm.x - reference.x) * fy - (cm.y - reference.y) * fx);
}

/** The unreduced live load of a roof under maintenance, kN/m² of plan; 0 for a roof with an occupancy, which `roofFactor` weighs. */
export function maintenanceRoofLive(roof: LoadPlanInput['roof'], roofLive: (i: RoofLiveInputs) => RoofLiveResult): number {
  if (roof?.use !== 'maintenance') return 0;
  return roofLive({ weight: roof.weight ?? 'heavy', atM2: 0, slopePercent: Math.tan((roof.slopeDeg * Math.PI) / 180) * 100 }).lr;
}

export function familySeismicMass(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink,
  snowCase: number, distributed: readonly PlannedDistributed[] = sink.distributed, nodal: readonly PlannedNodal[] = sink.nodal) {
  const { layout, area, levelOfNode } = sink.massContext ?? unresolved();
  const { model } = input;
  const sources = levels.map(l => ({
    reference: nodeCentre(model.nodes, l.nodeIds), self: empty(), dead: empty(), equipment: empty(), floorLive: empty(), roofLive: empty(),
    area: empty(), roof: empty(), snow: empty(),
  }));
  const level = (id: number) => levelOfNode.get(id) ?? unresolved();
  const node = (id: number) => model.nodes.get(id) ?? unresolved();
  const axisOf = (e: ElementOf) => memberReferenceLine(e, node(e.nodeI), node(e.nodeJ), model.sections);
  const at = (k: number, source: keyof Omit<typeof sources[number], 'reference'>, w: number, p: Point) => {
    const m = sources[k] ?? unresolved();
    add(m[source], w, { x: p.x - m.reference.x, y: p.y - m.reference.y });
  };
  const nearest = (z: number) => levels.reduce((best, l, k) => Math.abs(l.elevation - z) < Math.abs(levels[best]!.elevation - z) ? k : best, 0);
  const sw = selfWeightByLevel(model, levelOfNode, levels.length, {
    member(id, w) {
      const e = model.elements.get(id)!;
      if (model.sections.get(e.sectionId)?.drawn || 'variableSection' in e && e.variableSection) unresolved();
      const axis = axisOf(e);
      at(level(e.nodeI), 'self', w / 2, interpolate(axis.i, axis.j, 0.25));
      at(level(e.nodeJ), 'self', w / 2, interpolate(axis.i, axis.j, 0.75));
    },
    shell(id, w) {
      const q = model.quads!.get(id)!;
      if (q.curved || hasShellOffset(q)) unresolved();
      const pts = q.nodes.map(node);
      if (pts.every(p => (p.z ?? 0) === (pts[0]!.z ?? 0))) {
        at(level(pts[0]!.id), 'self', w, centroid(pts));
        return;
      }
      const heights = [...new Set(pts.map(p => p.z ?? 0))].sort((a, b) => a - b);
      if (heights.length !== 2) unresolved();
      const edge = heights.map(z => pts.filter(p => (p.z ?? 0) === z));
      if (edge.some(side => side.length !== 2)) unresolved();
      const [lo, hi] = edge.map(side => [...side].sort((a, b) => a.x - b.x || a.y - b.y)) as [typeof pts, typeof pts];
      if (lo[1]!.x - lo[0]!.x !== hi[1]!.x - hi[0]!.x || lo[1]!.y - lo[0]!.y !== hi[1]!.y - hi[0]!.y) unresolved();
      const a = interpolate(lo[0]!, lo[1]!, 0.5), b = interpolate(hi[0]!, hi[1]!, 0.5);
      at(level(lo[0]!.id), 'self', w / 2, interpolate(a, b, 0.25));
      at(level(hi[0]!.id), 'self', w / 2, interpolate(a, b, 0.75));
    },
  });
  if (sw.skipped || sw.skippedShells || model.plates?.size) unresolved();

  function gravity(k: number, size: number, slope: number, pressure: { dead: number; live: number }, roof: boolean, centre: Point) {
    at(k, 'area', size, centre);
    if (roof) at(k, 'roof', size, centre);
    at(k, 'dead', size * slope * pressure.dead, centre);
    at(k, roof && input.roof?.use === 'occupancy' ? 'roofLive' : 'floorLive', size * pressure.live, centre);
  }
  for (const [j, panel] of layout.panels.entries()) {
    const centre = panelCentre(panel);
    for (const [id, size] of layout.panelAreas[j] ?? []) {
      const k = nearest(layout.zOf.get(id) ?? unresolved());
      if (k !== nearest(panel.z)) unresolved();
      gravity(k, size, 1, panel.roof ? area.roofMass : area.floorMass, panel.roof, centre);
    }
  }
  for (const m of layout.widthMembers) {
    const e = model.elements.get(m.elementId)!, { i, j } = axisOf(e);
    const roof = layout.roof.has(e.id), k = nearest(layout.zOf.get(e.id) ?? unresolved());
    if (m.spans) unresolved();
    gravity(k, input.tributaryWidth * m.horizontalLength, m.length / m.horizontalLength, roof ? area.roofMass : area.floorMass, roof, interpolate(i, j, 0.5));
  }
  for (const shell of layout.shellQuads) {
    const q = model.quads?.get(shell.quadId) ?? unresolved();
    gravity(nearest(shell.z), shell.area, 1 / shell.cos, area.massOfQuad(shell.quadId), layout.roofQuads.has(q.id), centroid(q.nodes.map(node)));
  }

  const massSource = model.massSource;
  if (massSource?.weights?.length || massSource?.kind === 'preset' || massSource?.kind === 'custom' && massSource.factors.length) unresolved();
  for (const p of massSource?.points ?? []) at(level(p.nodeId), 'equipment', p.m * G, node(p.nodeId));
  if (model.floorMassDefinitions?.some(d => !fromLoadPlan(d.generatedBy))) unresolved();
  const generated = new Set(seismicInventory(model).generated);
  let unresolvedLive = false, unresolvedSnow = false;
  const cases = new Map(model.loadCases.map(c => [c.id, c]));
  for (const load of model.loads ?? []) {
    if (generated.has(load.data.id)) continue;
    const c = cases.get(load.data.caseId ?? 1) ?? unresolved();
    const type = c.type;
    if (!['D', 'L', 'Lr', 'S'].includes(type)) continue;
    if (type === 'L' || type === 'Lr') { unresolvedLive = true; continue; }
    if (type === 'S') { unresolvedSnow = true; continue; }
    if (c.alternatives || c.pattern || load.type !== 'nodal3d' || load.data.fromDef !== undefined || load.data.carrier !== undefined || load.data.mx || load.data.my) unresolved();
    at(level(load.data.nodeId), 'equipment', -load.data.fz, node(load.data.nodeId));
  }

  snowWeightByLevel(model, distributed, nodal, snowCase, levels.map(l => l.elevation), undefined,
    (k, w, x, y) => at(k, 'snow', w, { x, y }));
  return (k: number, floorFactor: number, roofFactor: number, partition: number, snowFactor: number, maintenance = 0) => {
    if (unresolvedLive && (floorFactor > 0 || roofFactor > 0) || unresolvedSnow && snowFactor > 0) unresolved();
    const l = levels[k]!, m = sources[k]!;
    const sourcesAtLevel: Array<[Moment, number]> = [[m.self, 1], [m.dead, 1], [m.equipment, 1], [m.floorLive, floorFactor], [m.roofLive, roofFactor], [m.area, partition], [m.roof, maintenance]];
    const snow = snowFactor * m.snow.weight;
    if (snow > 0 && layout.panels.length) {
      if (input.snow?.roof || !m.roof.weight || [...layout.roof].some(id => {
        const e = model.elements.get(id)!;
        return node(e.nodeI).z !== node(e.nodeJ).z;
      })) unresolved();
      sourcesAtLevel.push([m.roof, snow / m.roof.weight]);
    } else sourcesAtLevel.push([m.snow, snowFactor]);
    l.superimposedKN = m.dead.weight + m.equipment.weight;
    l.liveParticipatingKN = floorFactor * m.floorLive.weight + roofFactor * m.roofLive.weight + maintenance * m.roof.weight;
    const weight = sourcesAtLevel.reduce((sum, [m, factor]) => sum + m.weight * factor, 0);
    if (!Number.isFinite(weight) || weight < 0) unresolved();
    l.weightKN = weight;
    l.centreOfMass = weight ? {
      x: m.reference.x + sourcesAtLevel.reduce((sum, [m, factor]) => sum + m.x * factor, 0) / weight,
      y: m.reference.y + sourcesAtLevel.reduce((sum, [m, factor]) => sum + m.y * factor, 0) / weight,
    } : m.reference;
    if (!Number.isFinite(l.centreOfMass.x) || !Number.isFinite(l.centreOfMass.y)) unresolved();
    return m.snow.weight;
  };
}
