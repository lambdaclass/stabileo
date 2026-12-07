/**
 * From a ground study to the model the engine analyses: its regions, loads, water levels and the
 * stages it goes through. `plan` says which stage answers what, so results are read by meaning
 * and not by name.
 */
import type { Point, SoilAnchorInput, SoilInput, SoilLoadInput, SoilMaterialInput, SoilRegionInput, SoilStageInput } from './engine-types';
import { bandUnder, bands, carve, outlineOf, split, type Rect } from './geometry';
import { GROUND_MESHES, type ExcavationStudy, type FootingStudy, type GroundLayer, type GroundStudy, type SlopeStudy } from './study';

/** How far beyond a combination's forces the search for the failure load goes. */
export const LIMIT_UP_TO = 10;
const CONCRETE = 'concrete';
const CONCRETE_WEIGHT = 24;

export interface FootingCasePlan {
  name: string;
  /** Under the combination's forces as they are applied. */
  load: string;
  /** Long after, once the water has drained; only where a layer is undrained. */
  long: string | null;
  safety: string;
  safetyLong: string | null;
  /** Loaded on towards `LIMIT_UP_TO` times the forces. */
  limit: string | null;
}

export type GroundPlan =
  | { kind: 'footing'; rest: string; cases: FootingCasePlan[]; centre: string; edges: [string, string] | null; halfWidth: number }
  | { kind: 'excavation'; rest: string; digs: string[]; last: string; safety: string; wall: string; head: string; props: string[] }
  | { kind: 'slope'; weight: string; last: string; safety: string; crest: string; toe: string };

export type GroundBuild = { input: SoilInput; plan: GroundPlan; extent: Rect } | { blockedKey: string };

const materialId = (layer: GroundLayer) => `layer-${layer.id}`;

function materialOf(layer: GroundLayer, axisymmetric: boolean): SoilMaterialInput {
  const base = { id: materialId(layer), unitWeight: layer.unitWeight, saturatedUnitWeight: layer.saturatedUnitWeight, k0: layer.k0 };
  const drainage = layer.undrained ? 'undrained' as const : 'drained' as const;
  const elastic = { e: layer.e, nu: layer.nu };
  if (layer.theory === 'elastic') return { ...base, law: { model: 'elastic', ...elastic }, drainage };
  if (layer.theory === 'undrainedClay') {
    return { ...base, unitWeight: layer.saturatedUnitWeight ?? layer.unitWeight, saturatedUnitWeight: null, law: { model: 'mohrCoulomb', ...elastic, cohesion: layer.cohesion, frictionAngle: 0, dilationAngle: 0 }, drainage: 'nonPorous' };
  }
  const strength = { cohesion: layer.cohesion, frictionAngle: layer.friction, dilationAngle: Math.min(layer.dilation, layer.friction) };
  if (layer.theory === 'druckerPrager') return { ...base, law: { model: 'druckerPrager', ...elastic, ...strength, cone: axisymmetric ? 'compression' : 'planeStrain' }, drainage };
  return { ...base, law: { model: 'mohrCoulomb', ...elastic, ...strength, tensileStrength: 0 }, drainage };
}

function layersProblem(study: GroundStudy): string | null {
  if (study.layers.length === 0) return 'ground.blocked.noLayers';
  for (const l of study.layers) {
    if (!(l.thickness > 0) || !(l.e > 0) || !(l.nu >= 0 && l.nu < 0.5) || !(l.unitWeight >= 0) || !(l.cohesion >= 0) || !(l.friction >= 0 && l.friction < 90) || !(l.dilation >= 0)) return 'ground.blocked.layer';
    if (l.theory !== 'elastic' && l.cohesion === 0 && (l.theory === 'undrainedClay' || l.friction === 0)) return 'ground.blocked.noStrength';
    if (l.undrained && l.nu >= 0.495) return 'ground.blocked.layer';
  }
  if (study.waterDepth !== null && !(study.waterDepth >= 0)) return 'ground.blocked.water';
  return null;
}

const anyUndrained = (study: GroundStudy) => study.layers.some((l) => l.undrained && l.theory !== 'undrainedClay');

function depthOfLayers(study: GroundStudy): number {
  return study.layers.slice(0, -1).reduce((sum, l) => sum + l.thickness, 0);
}

function meshOf(study: GroundStudy, size: number, finer: Array<{ at: Point; size: number }> = []): SoilInput['mesh'] {
  const { order, factor } = GROUND_MESHES[study.mesh];
  return { size: size * factor, order, finer: finer.map((f) => ({ at: f.at, size: f.size * factor })) };
}

function footing(study: FootingStudy): GroundBuild {
  const axisymmetric = study.shape === 'circular';
  const { width: b, depth, thickness, columnWidth: c } = study;
  if (!(b > 0) || !(depth >= 0) || !(thickness > 0) || !(c > 0 && c <= b) || !(study.length > 0)) return { blockedKey: 'ground.blocked.footing' };
  if (study.loads.length === 0) return { blockedKey: 'ground.blocked.noLoads' };
  if (axisymmetric && study.loads.some((l) => l.h !== 0 || l.m !== 0)) return { blockedKey: 'ground.blocked.roundMoment' };
  if (study.loads.some((l) => !(l.n > 0))) return { blockedKey: 'ground.blocked.uplift' };

  const reach = b / 2 + Math.max(5 * b, 8);
  const bottom = -Math.max(depth + Math.max(4 * b, 8), depthOfLayers(study) + 2);
  const extent: Rect = { x0: axisymmetric ? 0 : -reach, x1: reach, y0: bottom, y1: Math.max(0, thickness - depth) };
  const block: Rect = { x0: axisymmetric ? 0 : -b / 2, x1: b / 2, y0: -depth, y1: thickness - depth };

  const regions: SoilRegionInput[] = [{ id: 'footing', outline: outlineOf(block), material: CONCRETE }];
  for (const band of bands(study.layers, 0, bottom)) {
    carve({ x0: extent.x0, x1: extent.x1, y0: band.y0, y1: band.y1 }, block).forEach((piece, k) => {
      regions.push({ id: `soil-${band.layer.id}-${k}`, outline: outlineOf(piece), material: materialId(band.layer) });
    });
  }
  const all = regions.map((r) => r.id);
  const top = block.y1;
  const loads: SoilLoadInput[] = study.loads.map((load, k) => {
    if (axisymmetric) {
      const pressure = load.n / (Math.PI * (c / 2) ** 2);
      return { kind: 'line', id: `case-${k}`, from: [0, top], to: [c / 2, top], start: [0, -pressure] };
    }
    const [n, h, m] = [load.n / study.length, load.h / study.length, load.m / study.length];
    return { kind: 'line', id: `case-${k}`, from: [-c / 2, top], to: [c / 2, top], start: [h / c, -n / c - (6 * m) / (c * c)], end: [h / c, -n / c + (6 * m) / (c * c)] };
  });
  const water = study.waterDepth === null ? null : 'water';
  const here = { regions: all, water };
  const long = anyUndrained(study);
  const stages: SoilStageInput[] = [{ id: 'rest', kind: 'k0', ...here }];
  const cases: FootingCasePlan[] = study.loads.map((load, k) => {
    const plan: FootingCasePlan = { name: load.name, load: `load-${k}`, long: long ? `long-${k}` : null, safety: `safety-${k}`, safetyLong: long ? `safety-long-${k}` : null, limit: study.findLimit ? `limit-${k}` : null };
    stages.push({ id: plan.load, kind: 'plastic', from: 'rest', ...here, loads: [{ id: `case-${k}` }], resetDisplacements: true });
    stages.push({ id: plan.safety, kind: 'safety', from: plan.load });
    if (plan.long) {
      stages.push({ id: plan.long, kind: 'plastic', from: plan.load, ...here, loads: [{ id: `case-${k}` }], pore: 'consolidated' });
      stages.push({ id: plan.safetyLong!, kind: 'safety', from: plan.long });
    }
    if (plan.limit) stages.push({ id: plan.limit, kind: 'plastic', from: 'rest', ...here, loads: [{ id: `case-${k}`, factor: LIMIT_UP_TO }], resetDisplacements: true });
    return plan;
  });
  const corners: Point[] = axisymmetric ? [[b / 2, -depth]] : [[-b / 2, -depth], [b / 2, -depth]];
  const input: SoilInput = {
    kind: axisymmetric ? 'axisymmetric' : 'planeStrain',
    materials: [...study.layers.map((l) => materialOf(l, axisymmetric)), { id: CONCRETE, law: { model: 'elastic', e: 2.5e7, nu: 0.2 }, unitWeight: CONCRETE_WEIGHT, drainage: 'nonPorous' }],
    regions,
    loads,
    water: water ? [{ id: water, level: [[extent.x0, -study.waterDepth!], [extent.x1, -study.waterDepth!]] }] : [],
    watch: [{ id: 'centre', at: [0, top] }, ...(axisymmetric ? [] : [{ id: 'left', at: corners[0]! }, { id: 'right', at: corners[1]! }])],
    stages,
    mesh: meshOf(study, Math.min(0.035 * Math.hypot(extent.x1 - extent.x0, extent.y1 - extent.y0), b), corners.map((at) => ({ at, size: b / 12 }))),
  };
  return { input, plan: { kind: 'footing', rest: 'rest', cases, centre: 'centre', edges: axisymmetric ? null : ['left', 'right'], halfWidth: b / 2 }, extent };
}

function excavation(study: ExcavationStudy): GroundBuild {
  const levels = study.levels;
  if (levels.length === 0 || levels.some((d, k) => !(d > (levels[k - 1] ?? 0)))) return { blockedKey: 'ground.blocked.levels' };
  const deepest = levels[levels.length - 1]!;
  if (!(study.wallLength > deepest) || !(study.wallThickness > 0) || !(study.wallModulus > 0) || !(study.halfWidth > 0)) return { blockedKey: 'ground.blocked.wall' };
  if (study.props.some((p) => !(p.depth >= 0 && p.depth < deepest) || !(p.stiffness > 0) || !(p.spacing > 0) || (p.kind === 'anchor' && !(p.length > 0)))) return { blockedKey: 'ground.blocked.props' };
  if (study.surcharge !== 0 && (!(study.surchargeWidth > 0) || !(study.surchargeFrom >= 0))) return { blockedKey: 'ground.blocked.surcharge' };

  const behind = Math.max(3 * deepest, 2 * study.wallLength, 15, study.surchargeFrom + study.surchargeWidth + 5);
  const bottom = -Math.max(study.wallLength + Math.max(deepest, 5), depthOfLayers(study) + 2);
  const extent: Rect = { x0: -behind, x1: study.halfWidth, y0: bottom, y1: 0 };
  const regions: SoilRegionInput[] = [];
  /** The dig that takes each region of the pit away, by its place in `levels`. */
  const dugAt = new Map<string, number>();
  const inside: string[] = [];
  for (const band of bands(study.layers, 0, bottom)) {
    regions.push({ id: `behind-${band.layer.id}`, outline: outlineOf({ x0: -behind, x1: 0, y0: band.y0, y1: band.y1 }), material: materialId(band.layer) });
    split({ x0: 0, x1: study.halfWidth, y0: band.y0, y1: band.y1 }, [], levels.map((d) => -d)).forEach((piece, k) => {
      const id = `pit-${band.layer.id}-${k}`;
      regions.push({ id, outline: outlineOf(piece), material: materialId(band.layer) });
      inside.push(id);
      const dig = levels.findIndex((d) => piece.y0 >= -d - 1e-9);
      if (dig >= 0) dugAt.set(id, dig);
    });
  }
  const top = study.layers[0]!;
  const anchors: SoilAnchorInput[] = study.props.map((p, k) => {
    const from: Point = [0, -p.depth];
    if (p.kind === 'prop') return { id: `prop-${k}`, from, end: { fixed: { direction: [1, 0], length: study.halfWidth } }, axialStiffness: p.stiffness, spacing: p.spacing };
    const angle = (p.angle * Math.PI) / 180;
    return { id: `prop-${k}`, from, end: { point: [-p.length * Math.cos(angle), -p.depth - p.length * Math.sin(angle)] }, axialStiffness: p.stiffness, spacing: p.spacing };
  });
  const loads: SoilLoadInput[] = study.surcharge !== 0 ? [{ kind: 'line', id: 'surcharge', from: [-study.surchargeFrom - study.surchargeWidth, 0], to: [-study.surchargeFrom, 0], start: [0, -study.surcharge] }] : [];
  const wet = study.waterDepth !== null;
  const water = wet ? [{ id: 'outside', level: [[-behind, -study.waterDepth!], [study.halfWidth, -study.waterDepth!]] as Point[] }] : [];
  if (wet && study.dewater) levels.forEach((d, k) => water.push({ id: `inside-${k}`, level: [[-behind, -Math.max(d, study.waterDepth!)], [study.halfWidth, -Math.max(d, study.waterDepth!)]] }));

  const all = regions.map((r) => r.id);
  const stages: SoilStageInput[] = [
    { id: 'rest', kind: 'k0', regions: all, water: wet ? 'outside' : null },
    { id: 'wall', kind: 'plastic', regions: all, plates: ['wall'], loads: loads.map((l) => ({ id: l.id })), water: wet ? 'outside' : null, resetDisplacements: true },
  ];
  const installed: string[] = [];
  const digs: string[] = [];
  levels.forEach((d, k) => {
    const there = {
      regions: all.filter((id) => !(dugAt.has(id) && dugAt.get(id)! <= k)),
      plates: ['wall'],
      loads: loads.map((l) => ({ id: l.id })),
      water: wet ? 'outside' : null,
      regionWater: wet && study.dewater ? inside.map((region) => ({ region, water: `inside-${k}` })) : [],
    };
    stages.push({ id: `dig-${k}`, kind: 'plastic', ...there, anchors: installed.map((id) => ({ id })) });
    digs.push(`dig-${k}`);
    const fresh = study.props.map((p, i) => ({ p, id: `prop-${i}` })).filter(({ p, id }) => p.depth < d && !installed.includes(id));
    if (fresh.length) {
      stages.push({
        id: `props-${k}`, kind: 'plastic', ...there,
        anchors: [...installed.map((id) => ({ id })), ...fresh.map(({ p, id }) => ({ id, ...(p.prestress !== 0 ? { prestress: p.kind === 'prop' ? -Math.abs(p.prestress) : Math.abs(p.prestress) } : {}) }))],
      });
      installed.push(...fresh.map((f) => f.id));
    }
  });
  const last = stages[stages.length - 1]!.id;
  stages.push({ id: 'safety', kind: 'safety', from: last });
  const t = study.wallThickness;
  const input: SoilInput = {
    materials: study.layers.map((l) => materialOf(l, false)),
    regions,
    plates: [{ id: 'wall', path: [[0, 0], [0, -study.wallLength]], axialStiffness: study.wallModulus * t, bendingStiffness: (study.wallModulus * t ** 3) / 12, weight: Math.max(0, CONCRETE_WEIGHT - top.unitWeight) * t, poisson: 0.2 }],
    anchors,
    loads,
    water,
    watch: [{ id: 'head', at: [0, 0] }, { id: 'bottom', at: [0, -deepest] }, { id: 'behind', at: [-Math.min(deepest, behind / 2), 0] }],
    stages,
    mesh: meshOf(study, 0.035 * Math.hypot(behind + study.halfWidth, bottom), [{ at: [0, -deepest], size: Math.min(deepest, study.halfWidth) / 8 }, { at: [0, -study.wallLength], size: study.wallLength / 16 }]),
  };
  return { input, plan: { kind: 'excavation', rest: 'rest', digs, last, safety: 'safety', wall: 'wall', head: 'head', props: installed.concat(study.props.map((_, i) => `prop-${i}`).filter((id) => !installed.includes(id))) }, extent };
}

function slope(study: SlopeStudy): GroundBuild {
  const { height: h, run, crest, toe, below } = study;
  if (!(h > 0) || !(run > 0) || !(crest > 0) || !(toe > 0) || !(below >= 0)) return { blockedKey: 'ground.blocked.slope' };
  if (study.surcharge !== 0 && (!(study.surchargeWidth > 0) || !(study.surchargeFrom >= 0) || study.surchargeFrom + study.surchargeWidth > crest)) return { blockedKey: 'ground.blocked.surcharge' };
  const right = crest + run + toe;
  const surface: Point[] = [[0, h], [crest, h], [crest + run, 0], [right, 0]];
  const extent: Rect = { x0: 0, x1: right, y0: -below, y1: h };
  const regions: SoilRegionInput[] = [];
  for (const band of bands(study.layers, h, -below)) {
    const outline = bandUnder(surface, band.y0, band.y1);
    if (outline) regions.push({ id: `soil-${band.layer.id}`, outline, material: materialId(band.layer) });
  }
  const all = regions.map((r) => r.id);
  const loads: SoilLoadInput[] = study.surcharge !== 0 ? [{ kind: 'line', id: 'surcharge', from: [crest - study.surchargeFrom - study.surchargeWidth, h], to: [crest - study.surchargeFrom, h], start: [0, -study.surcharge] }] : [];
  const wet = study.waterDepth !== null;
  const level: Point[] = wet ? [[0, h - study.waterDepth!], [crest, h - study.waterDepth!], [crest + run, -study.toeWaterDepth], [right, -study.toeWaterDepth]] : [];
  if (wet && level[0]![1] < level[2]![1]) return { blockedKey: 'ground.blocked.water' };
  const here = { regions: all, water: wet ? 'water' : null };
  const stages: SoilStageInput[] = [{ id: 'weight', kind: 'gravity', ...here }];
  if (loads.length) stages.push({ id: 'loaded', kind: 'plastic', ...here, loads: [{ id: 'surcharge' }], resetDisplacements: true });
  const last = stages[stages.length - 1]!.id;
  stages.push({ id: 'safety', kind: 'safety', from: last });
  const input: SoilInput = {
    materials: study.layers.map((l) => materialOf(l, false)),
    regions,
    loads,
    water: wet ? [{ id: 'water', level }] : [],
    watch: [{ id: 'crest', at: [crest, h] }, { id: 'toe', at: [crest + run, 0] }],
    stages,
    mesh: meshOf(study, 0.03 * Math.hypot(right, h + below), [{ at: [crest + run, 0], size: h / 12 }]),
  };
  return { input, plan: { kind: 'slope', weight: 'weight', last, safety: 'safety', crest: 'crest', toe: 'toe' }, extent };
}

export function buildGround(study: GroundStudy): GroundBuild {
  const problem = layersProblem(study);
  if (problem) return { blockedKey: problem };
  if (study.kind === 'footing') return footing(study);
  if (study.kind === 'excavation') return excavation(study);
  return slope(study);
}
