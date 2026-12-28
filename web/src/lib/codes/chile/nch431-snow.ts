import { msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { distributeRoofPressure } from '../../engine/loads/snow-loads';
import { roofSurfaceModel, type SnowPlane } from '../../engine/loads/snow-roof-surfaces';
import { shapedSnow, type ShapedSnow } from '../../engine/loads/snow-shapes';
import { SNOW_PATTERNS } from '../../engine/loads/load-plan-snow';
import { snowDensity } from '../cirsoc104/snow';
import type { GravityLayout } from '../../engine/loads/plan-gravity';
import type { LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import { invalidField } from '../families/code-input-guard';
import {
  CATEGORIES, CL_ADAPTER, SNOW_DEFAULTS, SNOW_EXPOSURES, SNOW_ROOFS, SNOW_TERRAINS, SNOW_THERMALS, categoryOf, codeInput, snowInputOf,
  type Category, type ClBasisInput, type ClSnowInput,
} from './inputs';
import { REF_PG, REF_SITE, groundSnow } from './nch431-ground';
import { CE, CT, IMPORTANCE, REF, roofSnow, type RoofShape, type RoofSnow } from './nch431-roof';

type Surfaces = ReturnType<typeof roofSurfaceModel>;
type XY = [number, number];

/** pg of the site, or what keeps it from being read. */
export function siteSnow(si: ClSnowInput): { pg: number; from: 'site' | 'table' } | { refusal: EngineMessage } {
  if (si.pg !== undefined) return si.pg >= 0 ? { pg: si.pg, from: 'site' } : { refusal: msg('loads.cl.snow.blocked.positive') };
  if (si.latitudeS === undefined || si.altitudeM === undefined) return { refusal: msg('loads.cl.snow.blocked.place') };
  const g = groundSnow(si.latitudeS, si.altitudeM, si.coast);
  if ('missing' in g) return { refusal: msg(`loads.cl.snow.blocked.${g.missing}`, { latitude: round(si.latitudeS, 2), altitude: round(si.altitudeM, 0) }) };
  return { pg: g.pg, from: 'table' };
}

/** What keeps the snow inputs from a plan: a value outside its options, no pg, or a cell of Table 4 that prints N/A. */
export function snowInputRefusal(si: ClSnowInput): EngineMessage | undefined {
  const invalid = invalidField(si, { terrain: [...SNOW_TERRAINS], exposure: [...SNOW_EXPOSURES], thermal: [...SNOW_THERMALS], roof: [...SNOW_ROOFS] });
  if (invalid) return invalid;
  const g = siteSnow(si);
  if ('refusal' in g) return g.refusal;
  return CE[si.terrain ?? SNOW_DEFAULTS.terrain][si.exposure ?? SNOW_DEFAULTS.exposure] === null ? msg('loads.cl.snow.blocked.exposureNA') : undefined;
}

/** A pitched roof read from its planes: one slope, two meeting at one ridge, slopes in two directions, or more ridges than one. */
export function roofShape(surfaces: Surfaces, model: LoadPlanInput['model']): RoofShape {
  const { geometry, targetPlanes, orientations } = surfaces;
  if (!geometry || !targetPlanes.length) return 'mono';
  if (orientations.length > 1) return 'hip';
  const vertices = (p: SnowPlane): XY[] => (p.polygon.length ? p.polygon : [...p.members].flatMap((id) => {
    const e = model.elements.get(id)!;
    return [e.nodeI, e.nodeJ].map((n): XY => [model.nodes.get(n)!.x, model.nodes.get(n)!.y]);
  }));
  const stations = (planes: readonly SnowPlane[]) => planes.flatMap(vertices).map(([x, y]) => surfaces.roofPoint({ x, y }).x);
  const rising = targetPlanes.filter((p) => uphill(p, geometry.direction) > 0), falling = targetPlanes.filter((p) => uphill(p, geometry.direction) < 0);
  if (rising.length && falling.length) return Math.max(...stations(rising)) <= Math.min(...stations(falling)) + 0.05 ? 'gable' : 'multiple';
  // Slopes the same way that meet somewhere are one slope; a step between them is a sawtooth.
  const meets = (p: SnowPlane) => targetPlanes.some((q) => q !== p && vertices(p).some((v) => Math.abs(q.elevation(v) - p.elevation(v)) < 1e-6));
  return targetPlanes.length === 1 || targetPlanes.every(meets) ? 'mono' : 'multiple';
}
const uphill = (p: SnowPlane, d: XY) => p.gradient[0] * d[0] + p.gradient[1] * d[1];

/** 5.2: whether the line from an eave to the crown of a curved roof is under 10°. */
function shallowCurve(points: ReadonlyArray<{ x: number; y: number; z?: number }>, radial: boolean): boolean {
  const top = Math.max(...points.map((p) => p.z ?? 0));
  const crowns = points.filter((p) => (p.z ?? 0) >= top - 0.05);
  const cx = crowns.reduce((s, p) => s + p.x, 0) / crowns.length, cy = crowns.reduce((s, p) => s + p.y, 0) / crowns.length;
  const reach = (p: { x: number; y: number }) => (radial ? Math.hypot(p.x - cx, p.y - cy) : p.x - cx);
  const ends = radial ? [points.reduce((a, b) => (reach(b) > reach(a) ? b : a))] : [points.reduce((a, b) => (b.x < a.x ? b : a)), points.reduce((a, b) => (b.x > a.x ? b : a))];
  return ends.some((e) => Math.abs(reach(e)) > 1e-6 && top - (e.z ?? 0) < Math.abs(reach(e)) * Math.tan((10 * Math.PI) / 180));
}

const vectorLabel = ([x, y]: XY): string =>
  Math.abs(x) > 1 - 1e-9 ? `${x > 0 ? '+' : '−'}X` : Math.abs(y) > 1 - 1e-9 ? `${y > 0 ? '+' : '−'}Y` : `(${round(x, 4)}, ${round(y, 4)})`;

export function planClSnow(input: LoadPlanInput, sink: PlanSink, layout?: GravityLayout): boolean {
  if (!input.snow?.enabled) return false;
  const { cases, distributed, nodal, derivation, refs, unsupportedKeys, blockedKeys, assumptions } = sink;
  const si = snowInputOf(input);
  const refusal = snowInputRefusal(si) ?? invalidField(codeInput<ClBasisInput>(input, CL_ADAPTER.basis), { category: [...CATEGORIES] });
  if (refusal) { blockedKeys.push(refusal); return false; }
  const ground = siteSnow(si) as { pg: number; from: 'site' | 'table' };
  const { pg } = ground;
  refs.push(ground.from === 'site' ? REF_SITE : REF_PG);
  derivation.push(ground.from === 'site'
    ? msg('loads.cl.snow.derivation.site', { pg: round(pg, 3) })
    : msg('loads.cl.snow.derivation.table', { pg: round(pg, 3), latitude: round(si.latitudeS!, 2), altitude: round(si.altitudeM!, 0) }));
  if (pg === 0) { derivation.push(msg('loads.cl.snow.derivation.none')); return false; }
  const chosen = input.snow.roof ? new Set(input.snow.roof) : undefined;
  const surfaces = roofSurfaceModel(input.model, chosen);
  const { geometry, targets: roof } = surfaces;
  if (!geometry || !roof.length) { unsupportedKeys.push(msg(chosen ? 'snow.note.emptyRegion' : 'snow.note.noRoof')); return false; }

  const category: Category = categoryOf(input);
  const terrain = si.terrain ?? SNOW_DEFAULTS.terrain, exposure = si.exposure ?? SNOW_DEFAULTS.exposure;
  const ce = CE[terrain][exposure]!, ct = CT[si.thermal ?? SNOW_DEFAULTS.thermal];
  const slippery = si.slippery ?? SNOW_DEFAULTS.slippery, simpleRafters = si.simpleRafters ?? SNOW_DEFAULTS.simpleRafters;
  if (si.terrain === undefined || si.exposure === undefined) assumptions.push(msg('loads.cl.snow.assumption.ce', { ce }));
  if (si.thermal === undefined) assumptions.push(msg('loads.cl.snow.assumption.ct', { ct }));
  const kind = si.roof ?? SNOW_DEFAULTS.roof;
  const shape: RoofShape = kind === 'pitched' ? roofShape(surfaces, input.model) : 'mono';
  const low = kind === 'pitched' ? undefined : shallowCurve(surfaces.profilePoints.map(surfaces.roofPoint), kind === 'dome');
  const known = new Map<string, RoofSnow & { slopeDeg: number }>();
  const at = (face?: SnowPlane): RoofSnow => {
    const slopeDeg = kind !== 'pitched' ? geometry.slopeDeg : face?.slope ?? 0, W = face?.W ?? geometry.W;
    const key = `${round(slopeDeg, 6)}:${round(W, 6)}`;
    let r = known.get(key);
    if (!r) { r = { ...roofSnow({ pg, ce, ct, category, roof: shape, slopeDeg, W, slippery, simpleRafters, low }), slopeDeg }; known.set(key, r); }
    return r;
  };
  const facesOf = (id: number, face: SnowPlane | undefined, panel: number | undefined): Array<SnowPlane | undefined> => {
    if (panel !== undefined) return [face];
    const own = surfaces.memberPlanes(id);
    return own.length ? own : [undefined];
  };
  const mean = (faces: Array<SnowPlane | undefined>, f: (face?: SnowPlane) => number) => faces.reduce((s, face) => s + f(face), 0) / faces.length;

  const roofIds = new Set(roof.map((m) => m.id));
  const only = chosen ? roofIds : undefined;
  let planned = 0;
  const add = (nameKey: string, nameParams: Record<string, string | number>, alternatives: boolean, profile: ReturnType<Surfaces['pressureProfile']>) => {
    const loads = distributeRoofPressure(input.model, layout, input.tributaryWidth, roofIds, only, surfaces, profile);
    if (!loads.distributed.length && !loads.nodal.length) return;
    const caseIndex = cases.length;
    cases.push({ existingId: null, type: 'S', nameKey, nameParams, ...(alternatives ? { alternatives: SNOW_PATTERNS } : {}) });
    distributed.push(...loads.distributed.map((d) => ({ ...d, caseIndex, caseType: 'S' as const })));
    nodal.push(...loads.nodal.map((n) => ({ ...n, caseIndex, caseType: 'S' as const })));
    planned++;
  };

  const main = at(surfaces.targetPlanes.find((p) => p.slope > 0));
  let shaped: ShapedSnow | null = null;
  if (kind !== 'pitched' || shape === 'multiple') {
    shaped = shapedSnow(surfaces.profilePoints.map(surfaces.roofPoint), { kind: kind === 'pitched' ? 'multiple' : kind, pf: main.pf, ce, ct, slippery, gamma: snowDensity(pg), axis: 'x', abutting: si.abutting });
    if (!shaped) { blockedKeys.push(msg('loads.cl.snow.blocked.profile')); return false; }
  }
  if (shaped) {
    const s = shaped;
    const onProfile = (f: (p: { x: number; y: number; z?: number }) => number) =>
      surfaces.pressureProfile((id, point) => surfaces.memberValues(id, (p) => f(surfaces.roofPoint(p)), point)[0]);
    const several = s.unbalanced.length > 0;
    add('snow.case.balancedShaped', { ps: round(main.pf, 3) }, several, onProfile((p) => s.balanced(p) + main.rain));
    for (const u of s.unbalanced) {
      const vector: XY = (u.dir.endsWith('Y') ? geometry.transverse : geometry.direction).map((v) => (u.dir.startsWith('+') ? v : -v)) as XY;
      add(u.dir ? 'snow.case.unbalanced' : 'snow.case.unbalancedValleys', u.dir ? { dir: vectorLabel(vector) } : {}, true, onProfile(u.at));
    }
  } else {
    const drifts = shape === 'gable' && surfaces.targetPlanes.some((p) => at(p).unbalanced);
    add('snow.case.balanced', { ps: round(main.balanced, 3) }, drifts, surfaces.pressureProfile((id, _p, _inside, face, panel) => mean(facesOf(id, face, panel), (f) => at(f).balanced)));
    if (drifts) for (const sense of [1, -1] as const) {
      const lee = (f: SnowPlane) => -uphill(f, geometry.direction) * sense > 0;
      const widths = surfaces.targetPlanes.filter(lee).map((p) => at(p).unbalanced?.width ?? 0).filter((w) => w > 0);
      add('snow.case.unbalanced', { dir: vectorLabel(geometry.direction.map((v) => v * sense) as XY) }, true, surfaces.pressureProfile((id, _p, inside, face, panel) => mean(facesOf(id, face, panel), (f) => {
        const r = at(f), u = r.unbalanced;
        if (!f || !u) return r.ps;
        if (!lee(f)) return u.windward;
        return u.leeward + (Math.abs(surfaces.roofPoint(inside).x - geometry.ridge) < u.width ? u.surcharge : 0);
      }), false, [...new Set(widths)].map((w) => geometry.ridge + sense * w)));
    }
  }
  derivation.push(msg('loads.cl.snow.derivation.pf', { pg: round(pg, 3), ce, ct, i: IMPORTANCE[category], pf: round(main.pfComputed, 3) }));
  describe([...known.values()], shape, shaped, kind, derivation, refs);
  refs.push(REF.pf, REF.ce, REF.ct, REF.importance, REF.ps, REF.cs);
  if (shape === 'hip') unsupportedKeys.push(msg('loads.cl.snow.note.hip'));
  if (geometry.slopeDeg < 1.19) unsupportedKeys.push(msg('loads.cl.snow.note.ponding'));
  if (layout?.roofQuads.size) unsupportedKeys.push(msg('loads.cl.snow.note.shells'));
  unsupportedKeys.push(msg('loads.cl.snow.note.notCovered'));
  return planned > 0;
}

function describe(surfaces: Array<RoofSnow & { slopeDeg: number }>, shape: RoofShape, shaped: ShapedSnow | null, kind: string, derivation: EngineMessage[], refs: ClauseRef[]): void {
  const minimum = surfaces.find((r) => r.pm !== null);
  if (minimum) { derivation.push(msg('loads.cl.snow.derivation.minimum', { pm: round(minimum.pm!, 3), pf: round(minimum.pf, 3) })); refs.push(REF.minimum); }
  if (shaped) {
    const key = kind === 'pitched' ? 'multiple' : kind as 'curved' | 'dome';
    derivation.push(msg(`loads.cl.snow.derivation.${key}`, { pf: round(surfaces[0]?.pf ?? 0, 3) }));
    refs.push(REF[key]);
    if (!shaped.unbalanced.length) derivation.push(msg('loads.cl.snow.derivation.noUnbalanced'));
    return;
  }
  const seen = new Set<number>();
  for (const r of [...surfaces].sort((a, b) => a.slopeDeg - b.slopeDeg)) {
    const slope = round(r.slopeDeg, 1);
    if (seen.has(slope)) continue;
    seen.add(slope);
    derivation.push(msg('loads.cl.snow.derivation.surface', { slope, cs: round(r.cs, 3), ps: round(r.ps, 3) }));
    if (r.rain > 0) { derivation.push(msg('loads.cl.snow.derivation.rain', { slope, add: r.rain })); if (!refs.includes(REF.rain)) refs.push(REF.rain); }
    const u = shape === 'gable' ? r.unbalanced : null;
    if (!u) continue;
    if (!refs.includes(REF.unbalanced)) refs.push(REF.unbalanced);
    if (u.width > 0) {
      if (!refs.includes(REF.hd)) refs.push(REF.hd);
      derivation.push(msg('loads.cl.snow.derivation.unbalanced', { slope, windward: round(u.windward, 3), leeward: round(u.leeward, 3), hd: round(u.hd, 3), gamma: round(u.gamma, 3), surcharge: round(u.surcharge, 3), width: round(u.width, 2) }));
    } else derivation.push(msg('loads.cl.snow.derivation.unbalancedSimple', { slope, leeward: round(u.leeward, 3) }));
  }
}
