/**
 * The directional procedure for the main wind-force resisting system of a rigid enclosed or partially enclosed
 * building, as ASCE 7 (Chapter 27, and Chapter 6 of its 2005 edition) and the codes that copy it lay it out: the
 * windward wall at qz, the leeward and side walls and the roof at qh, internal pressure at qh, the load cases of its
 * Figure 27.3-8, and a least pressure on the projected area. A code gives qz with every factor it puts into it.
 */
import type { Enclosure, Exposure, WindProject } from '../cirsoc102/wind';
import { CP_SIDE_WALL, CP_WINDWARD_WALL, cpLeewardWall } from '../cirsoc102/wind';
import type { ClauseRef } from '../regulation';
import { msg, round } from '../message';
import { windLoadCases, type WindAxis, type WindCaseSet, type WindDirection } from '../../engine/loads/wind-cases';
import { windRoofCarriers } from '../../engine/loads/wind-roof-geometry';
import { windHeightField, WindPressureRefusal } from '../../engine/loads/wind-pressure-field';
import type { LevelMass, LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';

export function wallCp(lOverB: number) {
  return { windward: CP_WINDWARD_WALL, leeward: cpLeewardWall(lOverB), side: CP_SIDE_WALL };
}

/** p = q G Cp − qi (GCpi), with q and qi already holding the directionality factor. */
export const designPressure = (q: number, qi: number, cp: number, gcpi: number, g: number): number => q * g * cp - qi * gcpi;

export interface WindBuilding {
  region: Set<number> | null;
  levels: LevelMass[];
  elevations: number[];
  base: number;
  /** The highest level above the base, and the highest node. */
  extent: number;
  top: number;
  /** The model shifted so its base is at z = 0, and the roof members that carry wind. */
  model: LoadPlanInput['model'];
  roof: ReturnType<typeof windRoofCarriers>;
  /** Mean roof height above the base. */
  h: number;
  bx: number;
  by: number;
}

/** The building the wind acts on, inside the plan's region; undefined where the region holds no node. Throws a refusal when no roof gives a mean height. */
export function windBuilding(input: LoadPlanInput, allLevels: LevelMass[]): WindBuilding | undefined {
  const region = input.wind?.region ? new Set(input.wind.region) : null;
  const elevations = allLevels.map((l) => l.elevation);
  const levels = region ? allLevels.map((l) => ({ ...l, nodeIds: l.nodeIds.filter((id) => region.has(id)) })).filter((l) => l.nodeIds.length > 0) : allLevels;
  const pts = [...input.model.nodes.entries()].filter(([id]) => !region || region.has(id)).map(([, n]) => n);
  if (!pts.length) return undefined;
  const base = elevations.length ? Math.min(...elevations) : 0;
  const extent = Math.max(...levels.map((l) => l.elevation - base), 0);
  const model = {
    ...input.model,
    nodes: new Map([...input.model.nodes].filter(([id]) => !region || region.has(id)).map(([id, node]) => [id, { ...node, z: (node.z ?? 0) - base }])),
    elements: region ? new Map([...input.model.elements].filter(([, e]) => region.has(e.nodeI) && region.has(e.nodeJ))) : input.model.elements,
  };
  const roof = windRoofCarriers(model);
  if (!roof.members.length) throw new WindPressureRefusal('wind.pressure.roofUnresolved');
  const xs = pts.map((n) => n.x), ys = pts.map((n) => n.y);
  return {
    region, levels, elevations, base, extent, top: Math.max(extent, ...pts.map((n) => (n.z ?? 0) - base)), model, roof, h: roof.meanHeight,
    bx: Math.max(...xs) - Math.min(...xs), by: Math.max(...ys) - Math.min(...ys),
  };
}

export interface DirectionalWindSite {
  /** Velocity pressure at a height above the base, N/m², with the directionality factor in it. */
  qz: (z: number) => number;
  /** Heights above the base where qz changes form (z_min, zg). */
  breaks: readonly number[];
  g: number;
  gcpi: number;
  /** The least pressure on the walls' and on the roof's projection, kN/m². */
  minimum: { wall: number; roof: number };
  enclosure: Enclosure;
  /** The CIRSOC/ASCE exposure that names the terrain for the shared case generator, which reads only the geometry from it. */
  exposure: Exposure;
  kzt: number;
  speed: number;
  roofSlopeDeg: number;
  axes: { x: boolean; y: boolean };
  caseSet: WindCaseSet;
}

export interface DirectionalWindText {
  /** Keys of the family's messages: the wall coefficients of an axis, a level where the minimum governs, the cases generated, cases 3 and 4 refused. */
  walls: string; minimumGoverns: string; cases: string; cases34: string;
  refs: { min: ClauseRef; cases: ClauseRef };
}

/** The levels' forces, the pressure fields and the load cases of the directional procedure, written into the sink. False where no direction is asked for. */
export function directionalWindCases(input: LoadPlanInput, b: WindBuilding, site: DirectionalWindSite, text: DirectionalWindText, sink: PlanSink): boolean {
  const { derivation, refs, unsupportedKeys, cases, nodal, distributed } = sink;
  const { base, extent, top, h, levels, elevations, region } = b;
  const qh = site.qz(h);
  const dirs: WindDirection[] = [...(site.axes.x ? (['+x', '-x'] as const) : []), ...(site.axes.y ? (['+y', '-y'] as const) : [])];
  const axes: WindAxis[] = [];
  for (const [axis, along, across] of [['x', b.bx, b.by], ['y', b.by, b.bx]] as const) {
    if (!dirs.some((d) => d.endsWith(axis))) continue;
    const cp = wallCp(Math.max(along, 1e-6) / Math.max(across, 1e-6));
    derivation.push(msg(text.walls, { dir: axis.toUpperCase(), lb: round(along / Math.max(across, 1e-6), 2), cpw: cp.windward, cpl: round(cp.leeward, 3), cps: cp.side }));
    const netAt = (z: number) => (designPressure(site.qz(Math.max(z - base, 0)), qh, cp.windward, 0, site.g) - designPressure(qh, qh, cp.leeward, 0, site.g)) / 1000;
    const bandNet = (z0: number, z1: number) => {
      const n = 8, hh = (z1 - z0) / n;
      if (z1 <= z0) return netAt(base + z0);
      let sum = netAt(base + z0) + netAt(base + z1);
      for (let k = 1; k < n; k++) sum += (k % 2 ? 4 : 2) * netAt(base + z0 + k * hh);
      return (sum * hh) / 3 / (z1 - z0);
    };
    const elevated = levels.filter((l) => l.elevation > base + 1e-6);
    elevated.forEach((lv, i) => {
      const below = i === 0 ? Math.max(base, ...elevations.filter((z) => z < lv.elevation - 1e-6)) : elevated[i - 1]!.elevation;
      const above = i === elevated.length - 1 ? lv.elevation : elevated[i + 1]!.elevation;
      const z0 = (below + lv.elevation) / 2 - base, z1 = (lv.elevation + above) / 2 - base;
      const net = bandNet(z0, z1);
      const force = net * across * (z1 - z0);
      derivation.push(msg('loadPlan.derivation.windLevel', { dir: axis.toUpperCase(), level: round(lv.elevation, 2), z0: round(z0, 2), z1: round(z1, 2), net: round(net, 3), force: round(force, 1) }));
      if (site.minimum.wall * across * (z1 - z0) > force) {
        unsupportedKeys.push(msg(text.minimumGoverns, { dir: axis.toUpperCase(), level: round(lv.elevation, 2), min: round(site.minimum.wall, 3) }));
        if (!refs.includes(text.refs.min)) refs.push(text.refs.min);
      }
    });
    const field = (pressure: (z: number) => number, to = extent, cut: number[] = []) => {
      const boundaries = [...site.breaks.map((z) => base + z), ...cut];
      return windHeightField({
        model: input.model, axis, from: base, to: base + to, region: region ?? undefined,
        boundaries, pressure: Object.assign(pressure, { curvatureBreaks: boundaries }), width: across > 0 ? across : input.tributaryWidth,
      });
    };
    const roofRise = top > extent + 1e-6;
    const minimumField = roofRise
      ? field((z) => (z - base <= extent + 1e-9 ? site.minimum.wall : site.minimum.roof), top, [base + extent])
      : field(() => site.minimum.wall);
    const project: WindProject = {
      basicSpeed: site.speed, exposure: site.exposure, siteAltitudeM: 0, kzt: site.kzt, kztSurveyed: site.kzt !== 1, structureKind: 'building',
      enclosure: site.enclosure, meanRoofHeight: h, L: Math.max(along, 1), B: Math.max(across, 1), roofSlopeDeg: site.roofSlopeDeg, rigid: true,
    };
    axes.push({ axis, across, along, pressureField: field(netAt), minimumField, project, qhNm2: qh, gcpi: site.gcpi, G: site.g });
    derivation.push(msg('loadPlan.derivation.wind', { dir: axis.toUpperCase(), qh: round(qh, 0), net: round(bandNet(h, h), 3), front: round(across, 1) }));
  }
  if (!axes.length) return false;
  const generated = windLoadCases({ model: b.model, roof: b.roof.members, axes, set: site.caseSet, directions: dirs, tributaryWidth: input.tributaryWidth, speed: round(site.speed, 1) });
  unsupportedKeys.push(...generated.notes.filter((n) => n.key !== 'loadPlan.note.windCases34NeedBothAxes'));
  if (generated.notes.some((n) => n.key === 'loadPlan.note.windCases34NeedBothAxes')) unsupportedKeys.push(msg(text.cases34));
  refs.push(text.refs.cases);
  derivation.push(msg(text.cases, { set: site.caseSet, count: generated.cases.length }));
  const inRegion = (id: number) => { const e = input.model.elements.get(id); return !region || (!!e && region.has(e.nodeI) && region.has(e.nodeJ)); };
  for (const c of generated.cases) {
    const index = cases.length;
    cases.push({ existingId: null, type: 'W', nameKey: c.nameKey, nameParams: c.nameParams });
    for (const n of c.nodal) nodal.push({ nodeId: n.nodeId, caseType: 'W', caseIndex: index, fx: n.fx, fy: n.fy, fz: 0, mz: n.mz });
    for (const d of c.distributed) if (d.facet === -1 || inRegion(d.elementId)) distributed.push({ ...d, elementId: d.elementId, caseType: 'W', caseIndex: index, q: d.q });
  }
  return true;
}

/** A plan that throws a pressure refusal half-way leaves the sink as it found it, the refusal said. */
export function withoutPartialWind<T>(sink: PlanSink, none: T, plan: (work: PlanSink) => T): T {
  const work: PlanSink = { ...sink, cases: [...sink.cases], nodal: [...sink.nodal], distributed: [...sink.distributed], derivation: [...sink.derivation], refs: [...sink.refs], assumptions: [...sink.assumptions], unsupportedKeys: [...sink.unsupportedKeys], blockedKeys: [...sink.blockedKeys] };
  try {
    const result = plan(work);
    for (const key of ['cases', 'nodal', 'distributed', 'derivation', 'refs', 'assumptions', 'unsupportedKeys', 'blockedKeys'] as const) {
      const target = sink[key] as unknown[];
      for (let i = target.length; i < work[key].length; i++) target.push(work[key][i]);
    }
    return result;
  } catch (error) {
    if (!(error instanceof WindPressureRefusal)) throw error;
    sink.blockedKeys.push(msg(error.message));
    return none;
  }
}
