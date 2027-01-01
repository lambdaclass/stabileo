/**
 * The floors a regular concrete building can take, each built out to a whole starting structure:
 * the same grid, storeys and loads, so their depth, concrete and weight compare. Everything here is
 * predimensioning; nothing is solved, and what a system leaves to decide goes with it.
 */
import { msg, type EngineMessage } from '../../../codes/message';
import { BUILDING_LIMITS } from '../../../pro/ai-building/spec';
import type { PlanBeam, PlanBuildingSpec, PlanSlab, XY } from '../../../pro/ai-building/plan-spec';
import { isSeismic } from '../building-sizes';
import { rcColumn } from '../predimension';
import { beamLineSizes, type LineSpan } from '../rc-sizing';
import { param, RULES, type KnowledgeCode } from '../rules';
import type { FloorBrief, FloorObjective } from './brief';
import { FLOOR_SYSTEMS, paramsOf, type BuiltSystem, type ConceptualSystem, type FloorSystem } from './catalogue';
import { beamlessDepths, concreteFc, GAMMA, isEurocode, joistDepth, plankDepth, punchingRatio, solidDepth, type FloorDepth, type Position } from './sizes';

export interface FloorOption {
  id: string;
  system: BuiltSystem;
  /** The way its joists or planks run. */
  along?: 'x' | 'y';
  /** The longest they run, m. */
  runM?: number;
  spec: PlanBuildingSpec;
  slabM: number;
  beams: { x: Size; y: Size } | null;
  columnsM: Record<Position, number>;
  /** From the top of the floor to the underside of its deepest member, m. */
  floorM: number;
  /** All the concrete over the floor area of every storey, m³/m². */
  concreteM: number;
  /** All it weighs itself over the same area, kN/m². */
  ownKnM2: number;
  /** Demand over capacity in shear about the worst column, for a floor with no beams. */
  punching?: number;
  rules: string[];
}
interface Size { b: number; h: number }
export interface FloorAnswer {
  options: FloorOption[];
  refused: Array<{ system: FloorSystem; along?: 'x' | 'y'; reason: EngineMessage }>;
  conceptual: Array<{ system: ConceptualSystem; depthM: [number, number] | null }>;
}

const sum = (v: readonly number[]) => v.reduce((a, b) => a + b, 0);
const COLUMN_STEP = 0.05;
const floorTo = (v: number, step: number) => round(Math.floor(v / step + 1e-9) * step, 3);
const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
const lineOf = (spans: readonly number[]): LineSpan[] => spans.map((spanM, i) => ({ spanM, ends: (Number(i > 0) + Number(i < spans.length - 1)) as 0 | 1 | 2 }));
const axesOf = (spans: readonly number[]) => spans.reduce<number[]>((a, s) => [...a, round(a.at(-1)! + s, 4)], [0]);
const tributary = (spans: readonly number[], i: number) => ((spans[i - 1] ?? 0) + (spans[i] ?? 0)) / 2;

/** Why a system is not for this building at all, before any of it is sized. */
function outside(s: FloorSystem, b: FloorBrief, code: KnowledgeCode): EngineMessage | null {
  if (s.excludes.includes('seismic') && isSeismic(b, code)) return msg('floors.out.seismic');
  if (!s.codes.includes('any') && !s.codes.includes(code)) return msg('floors.out.code');
  const all = [...b.spansX, ...b.spansY], [least, most] = s.spanM, { maxAspect, maxNeighbourRatio } = s.params;
  const spanning = s.modality === 'generates' && (s.slab === 'joist' || s.slab === 'hollowCore');
  const long = Math.max(...all);
  if (long > most + 1e-9 || (!spanning && long < least - 1e-9)) return msg('floors.out.span', { v: long, min: least, max: most });
  if (maxAspect && b.spansX.some((x) => b.spansY.some((y) => Math.max(x, y) / Math.min(x, y) > maxAspect + 1e-9))) return msg('floors.out.aspect', { max: maxAspect });
  if (maxNeighbourRatio && [b.spansX, b.spansY].some((v) => v.some((x, i) => i > 0 && Math.max(x, v[i - 1]!) / Math.min(x, v[i - 1]!) > maxNeighbourRatio + 1e-9))) return msg('floors.out.uneven', { max: maxNeighbourRatio });
  return null;
}

function columnSides(b: FloorBrief, floorKnM2: number, clearM: number, code: KnowledgeCode): { sides: Record<Position, number>; at: (i: number, j: number) => Position; rules: string[] } {
  const at = (i: number, j: number): Position => { const ends = Number(i === 0 || i === b.spansX.length) + Number(j === 0 || j === b.spansY.length); return ends === 2 ? 'corner' : ends ? 'edge' : 'interior'; };
  const sides: Record<Position, number> = { interior: 0, edge: 0, corner: 0 }, rules = new Set<string>(), seismic = isSeismic(b, code);
  for (let i = 0; i <= b.spansX.length; i++) for (let j = 0; j <= b.spansY.length; j++) {
    const position = at(i, j), area = tributary(b.spansX, i) * tributary(b.spansY, j);
    const size = (extraKn: number) => rcColumn(area, b.storeys, { code, corner: position === 'corner', position, clearHeightM: clearM, seismic, floorLoadKnM2: floorKnM2, extraKn });
    let sized = size(0);
    for (let pass = 0; pass < 2; pass++) sized = size(GAMMA * sized.value ** 2 * b.storeyM * b.storeys);
    sides[position] = Math.max(sides[position], sized.value);
    sized.rules.forEach((r) => rules.add(r));
  }
  return { sides, at, rules: [...rules] };
}

/** Widens each kind of column until the slab holds about it in shear, no further than `most`; returns the worst that is left. */
function widenColumns(b: FloorBrief, columns: ReturnType<typeof columnSides>, depthM: number, load: { dead: number; live: number }, most: number, code: KnowledgeCode): number {
  const worst = { interior: 0, edge: 0, corner: 0 };
  for (let i = 0; i <= b.spansX.length; i++) for (let j = 0; j <= b.spansY.length; j++) { const p = columns.at(i, j); worst[p] = Math.max(worst[p], tributary(b.spansX, i) * tributary(b.spansY, j)); }
  return Math.max(...(Object.keys(worst) as Position[]).filter((p) => worst[p] > 0).map((position) => {
    const ratio = () => punchingRatio({ position, sideM: columns.sides[position], tributaryM2: worst[position] }, depthM, load, concreteFc(code), code);
    while (ratio() > 1 && columns.sides[position] + COLUMN_STEP <= most + 1e-9) columns.sides[position] = round(columns.sides[position] + COLUMN_STEP, 3);
    return ratio();
  }));
}

function build(s: BuiltSystem, b: FloorBrief, code: KnowledgeCode, along?: 'x' | 'y'): FloorOption | EngineMessage {
  const x = lineOf(b.spansX), y = lineOf(b.spansY), rc = { code, seismic: isSeismic(b, code) }, rules = new Set<string>();
  const line = (spans: LineSpan[]): Size => { const z = beamLineSizes(spans, rc); return { b: z.width, h: Math.max(...z.depths) }; };
  const beams = s.beams ? { x: line(x), y: line(y) } : null;
  if (beams) for (const r of [RULES.rcBeamDepth, RULES.rcBeamWidth, ...(rc.seismic ? [RULES.rcBeamSeismic] : [])]) rules.add(r.id);
  const lx = sum(b.spansX), ly = sum(b.spansY), area = lx * ly, topping = s.slab === 'hollowCore' ? s.params.toppingM! : 0;
  const deadKnM2 = round(b.deadKnM2 + topping * GAMMA, 3);

  const whole = (floor: FloorDepth) => {
    const slabM = floor.depthM + topping, length = { x: (b.spansY.length + 1) * lx, y: (b.spansX.length + 1) * ly };
    const under = beams ? length.x * beams.x.b + length.y * beams.y.b : 0;
    // A beam is solid to its top: the slab counts only over what is left between beams.
    const beamM3 = beams ? length.x * beams.x.b * beams.x.h + length.y * beams.y.b * beams.y.h : 0;
    const floorKnM2 = ((floor.ownKnM2 + topping * GAMMA) * (area - under) + GAMMA * beamM3) / area;
    const floorM = Math.max(slabM, beams?.x.h ?? 0, beams?.y.h ?? 0);
    return { slabM, floorKnM2, floorM, columns: columnSides(b, floorKnM2 + b.deadKnM2 + b.liveKnM2, b.storeyM - floorM, code) };
  };
  const ownOf = (w: ReturnType<typeof whole>) => w.floorKnM2 + (GAMMA * b.storeyM * sum(b.spansX.concat(0).flatMap((_, i) => b.spansY.concat(0).map((__, j) => w.columns.sides[w.columns.at(i, j)] ** 2)))) / area;
  let found: { floor: FloorDepth; w: ReturnType<typeof whole>; punching?: number } | null = null;
  if (beams) {
    const span = along === 'y' ? y : x;
    const floor = s.slab === 'solid' ? solidDepth(s, x, y, code) : s.slab === 'joist' ? joistDepth(s, span, code) : plankDepth(s, span);
    if (!floor) return msg('floors.out.deep');
    if (s.slab === 'solid' && !isEurocode(code)) rules.add(RULES.rcSlabThickness.id);
    found = { floor, w: whole(floor) };
  } else {
    const p = paramsOf(s, code), most = floorTo(Math.max(...b.spansX, ...b.spansY) / p.maxColumnDivisor!, COLUMN_STEP);
    const depths = beamlessDepths(s, x, y, param(RULES.rcColumnSimplified, 'minSideM', code), code);
    if (!depths.length) return msg('floors.out.deep');
    for (const floor of depths) {
      const w = whole(floor), punching = widenColumns(b, w.columns, floor.depthM, { dead: w.floorKnM2 + b.deadKnM2, live: b.liveKnM2 }, most, code);
      if (punching <= 1) { found = { floor, w, punching }; break; }
    }
    if (!found) return msg('floors.out.punching', { depth: p.maxDepthM!, side: most });
  }
  const { floor, w } = found;
  if (b.maxDepthM !== undefined && w.floorM > b.maxDepthM + 1e-9) return msg('floors.out.depth', { v: round(w.floorM, 2), max: b.maxDepthM });
  w.columns.rules.forEach((r) => rules.add(r));

  const ownKnM2 = ownOf(w);
  return {
    id: `${s.id}${along ? `.${along}` : ''}`, system: s, ...(along ? { along, runM: Math.max(...(along === 'x' ? b.spansX : b.spansY)) } : {}),
    spec: specOf(b, deadKnM2, { s, along, slabM: floor.depthM, beams, sideAt: (i, j) => w.columns.sides[w.columns.at(i, j)] }),
    slabM: round(floor.depthM, 3), beams, columnsM: w.columns.sides, floorM: round(w.floorM, 3),
    concreteM: round(ownKnM2 / GAMMA, 4), ownKnM2: round(ownKnM2, 3),
    ...(found.punching !== undefined ? { punching: round(found.punching, 3) } : {}), rules: [...rules],
  };
}

function specOf(b: FloorBrief, deadLoad: number, o: { s: BuiltSystem; along: 'x' | 'y' | undefined; slabM: number; beams: { x: Size; y: Size } | null; sideAt: (i: number, j: number) => number }): PlanBuildingSpec {
  const ax = axesOf(b.spansX), ay = axesOf(b.spansY), names = Array.from({ length: b.storeys + 1 }, (_, k) => (k ? `N${k}` : 'Base'));
  const levels = names.map((name, k) => ({ name, z: round(k * b.storeyM, 4) })), floors = names.slice(1);
  const beamsOf = (level: string): PlanBeam[] => (o.beams ? [
    ...ay.flatMap((v) => b.spansX.map((_, i): PlanBeam => ({ level, from: [ax[i]!, v], to: [ax[i + 1]!, v], ...o.beams!.x, flat: false }))),
    ...ax.flatMap((u) => b.spansY.map((_, j): PlanBeam => ({ level, from: [u, ay[j]!], to: [u, ay[j + 1]!], ...o.beams!.y, flat: false }))),
  ] : []);
  const slab = (level: string, outline: XY[]): PlanSlab => ({ level, outline, thickness: o.slabM, type: o.s.slab, ...(o.along ? { direction: o.along === 'x' ? 0 : 90 } : {}) });
  const slabsOf = (level: string): PlanSlab[] => (o.beams
    ? b.spansX.flatMap((_, i) => b.spansY.map((__, j) => slab(level, [[ax[i]!, ay[j]!], [ax[i + 1]!, ay[j]!], [ax[i + 1]!, ay[j + 1]!], [ax[i]!, ay[j + 1]!]])))
    : [slab(level, [[0, 0], [ax.at(-1)!, 0], [ax.at(-1)!, ay.at(-1)!], [0, ay.at(-1)!]])]);
  return {
    kind: 'plan', levels,
    columns: ax.flatMap((u, i) => ay.map((v, j) => ({ at: [u, v] as XY, b: o.sideAt(i, j), h: o.sideAt(i, j), angle: 0, from: 'Base', to: names.at(-1)! }))),
    walls: [], beams: floors.flatMap(beamsOf), slabs: floors.flatMap(slabsOf), stairs: [],
    deadLoad, liveLoad: b.liveKnM2,
    ...(b.seismicZone !== undefined ? { seismicZone: b.seismicZone } : {}), ...(b.seismicDesign ? { seismicDesign: true } : {}),
  };
}

/** The bars it would be built with, a column on each storey, as the building tools count them against their limit. */
const membersOf = (b: FloorBrief, s: BuiltSystem): number => {
  const [nx, ny] = [b.spansX.length, b.spansY.length];
  return b.storeys * ((nx + 1) * (ny + 1) + (s.beams ? nx * (ny + 1) + ny * (nx + 1) : 0));
};

export function floorOptions(b: FloorBrief, code: KnowledgeCode, systems: readonly FloorSystem[] = FLOOR_SYSTEMS): FloorAnswer {
  const out: FloorAnswer = { options: [], refused: [], conceptual: [] };
  const most = RULES.rcColumnArea.range.storeys![1];
  for (const system of systems) {
    const reason = b.storeys > most ? msg('floors.out.storeys', { max: most }) : outside(system, b, code);
    if (reason) { if (system.modality === 'generates' || reason.key === 'floors.out.seismic') out.refused.push({ system, reason }); continue; }
    if (system.modality === 'conceptual') {
      const long = Math.max(...b.spansX, ...b.spansY), { minDivisor, maxDivisor } = system.params;
      out.conceptual.push({ system, depthM: minDivisor && maxDivisor ? [round(long / maxDivisor, 2), round(long / minDivisor, 2)] : null });
      continue;
    }
    const members = membersOf(b, system);
    if (members > BUILDING_LIMITS.members) { out.refused.push({ system, reason: msg('ai.bld.tooBig', { n: members, max: BUILDING_LIMITS.members }) }); continue; }
    const oneWay = system.slab === 'joist' || system.slab === 'hollowCore';
    for (const along of oneWay ? (['x', 'y'] as const) : [undefined]) {
      const spans = along === 'y' ? b.spansY : b.spansX, short = along && Math.max(...spans) < system.spanM[0] - 1e-9;
      const made = short ? msg('floors.out.span', { v: Math.max(...spans), min: system.spanM[0], max: system.spanM[1] }) : build(system, b, code, along);
      if ('key' in made) out.refused.push({ system, ...(along ? { along } : {}), reason: made }); else out.options.push(made);
    }
  }
  return out;
}

const MEASURE: Record<FloorObjective, (o: FloorOption) => number> = { concrete: (o) => o.concreteM, depth: (o) => o.floorM, weight: (o) => o.ownKnM2 };

/** The first by the objective first; what is the same by it, by its concrete. Of a system that can run either way over the same span, the best way round. */
export function rankFloors(options: readonly FloorOption[], objective: FloorObjective): FloorOption[] {
  const by = MEASURE[objective], seen = new Set<string>();
  return [...options].sort((a, b) => by(a) - by(b) || a.concreteM - b.concreteM || a.id.localeCompare(b.id)).filter((o) => { const key = `${o.system.id}:${o.runM ?? ''}`; return !seen.has(key) && !!seen.add(key); });
}
