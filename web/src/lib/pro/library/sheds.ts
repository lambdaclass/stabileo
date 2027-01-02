import { generateShed, DEFAULT_SHED_PARAMS, type ShedParams } from '../../engine/generators/shed';
import { carriesRoof } from '../../engine/generators/truss-topology';
import { emitModel, variableRoles } from '../../engine/generators/emit';
import { weldedIPair } from '../../engine/generators/variable-pair';
import type { MemberRole } from '../../engine/generators/member-roles';
import { fragmentFromJSONModel } from '../../model/edit/fragment-code';
import { archedRoofCp, computeWindPressures, flatRoofCp } from '../../codes/cirsoc102/wind';
import { defaultProfileSpec } from '../../section/profile-spec';
import { roofLiveLoad, roofWeightClass } from '../../codes/cirsoc101/roof-live';
import { translation } from '../../model/edit/affine';
import type { Load, LoadCase } from '../../store/model.svelte';
import type { RecipeModel } from './recipes';

export interface ShedRecipe {
  params: Partial<Omit<ShedParams, 'truss' | 'column'>> & { truss?: Partial<ShedParams['truss']>; column?: Partial<ShedParams['column']> };
  profiles: Partial<Record<MemberRole, string>>;
  wind: { speed: number; exposure: 'B' | 'C' } | null;
  cladding: number;
  open?: boolean;
}

export interface ShedNames { dead: string; roofLive: string; windX: string; windXSuction: string; windY: string }

const F24 = { name: 'Acero F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 240, fu: 370, gradeId: 'iram-f24' };
const EPS = 1e-6;

export function shedRecipe(r: ShedRecipe, names: ShedNames): RecipeModel | null {
  const params: ShedParams = { ...DEFAULT_SHED_PARAMS, ...r.params, column: { ...DEFAULT_SHED_PARAMS.column, ...r.params.column }, truss: { ...DEFAULT_SHED_PARAMS.truss, ...r.params.truss } } as ShedParams;
  const topo = generateShed(params);
  const profiles: Partial<Record<MemberRole, ReturnType<typeof defaultProfileSpec>>> = Object.fromEntries(Object.entries(r.profiles).map(([role, name]) => [role, defaultProfileSpec(name!)]));
  const variable: typeof profiles = {};
  for (const role of variableRoles(topo)) {
    const { start, end } = weldedIPair(profiles[role]!), knee = role === 'rafter' && params.columnKind === 'solid';
    profiles[role] = knee ? end : start; variable[role] = knee ? start : end;
  }
  const json = emitModel(topo, { name: 'shed', profiles, variable, material: F24 }).json;
  const f = fragmentFromJSONModel(json);
  const at = new Map(f.nodes.map((n) => [n.id, n]));
  const span = params.spanM, length = params.bayM * (params.frames - 1), spacing = params.bayM;

  const purlins = f.elements.filter((_, i) => json.elements[i] && carriesRoof(topo.members[i]));
  const xs = [...new Set(purlins.map((e) => +at.get(e.nodeI)!.x.toFixed(6)))].sort((a, b) => a - b);
  const zOf = new Map(purlins.map((e) => [+at.get(e.nodeI)!.x.toFixed(6), at.get(e.nodeI)!.z]));
  const eave = Math.min(...[...zOf.values()]), ridge = Math.max(...[...zOf.values()]);
  const mono = !!params.truss.halfTruss;
  const slopeDeg = (Math.atan((ridge - eave) / (mono ? span : span / 2)) * 180) / Math.PI;
  const h = (eave + ridge) / 2;
  const arched = params.truss.kind === 'arch';
  const site = { basicSpeed: r.wind?.speed ?? 0, exposure: r.wind?.exposure ?? 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', enclosure: 'enclosed', meanRoofHeight: h, rigid: true } as const;
  const pressures = (L: number, B: number, roofSlopeDeg: number) => (r.wind ? computeWindPressures({ ...site, L, B, roofSlopeDeg }) : null);
  const across = pressures(span, length, slopeDeg);
  const along = pressures(length, span, 0);
  const kPa = (res: NonNullable<typeof across>, surface: string, sign: 1 | -1, z = h) => {
    const rows = res.pressures.filter((x) => x.surface === surface && x.gcpiSign === sign);
    if (!rows.length) return 0;
    const row = rows.find((x) => x.zM >= z - 1e-9) ?? rows[rows.length - 1]!;
    return Math.min(...rows.filter((x) => x.zM === row.zM).map((x) => x.pNm2)) / 1000;
  };
  const highAt0 = (zOf.get(xs[0]!) ?? 0) > (zOf.get(xs[xs.length - 1]!) ?? 0);
  const gcpi = along ? (along.factors.gcpi.value * along.qhNm2) / 1000 : 0;
  const pitched = !!across?.pressures.some((x) => x.surface === 'windwardRoof');
  const gcpiX = across ? (across.factors.gcpi.value * across.qhNm2) / 1000 : 0;
  const archCp = (x: number, sign: 1 | -1) => {
    const cp = archedRoofCp(ridge - eave, span, x);
    return (across!.qhNm2 / 1000) * across!.factors.G.value * (sign < 0 && cp.positive !== null ? cp.positive : cp.negative) - sign * gcpiX;
  };
  const roofX = (x: number, sign: 1 | -1) => arched ? archCp(x, sign) : pitched
    ? kPa(across!, mono || x < span / 2 - EPS || (Math.abs(x - span / 2) < EPS && !highAt0) ? 'windwardRoof' : 'leewardRoof', sign)
    : (across!.qhNm2 / 1000) * across!.factors.G.value * flatRoofCp(h / span, x, h).cp[0] - sign * gcpiX;
  const roofY = (y: number) => (along!.qhNm2 / 1000) * along!.factors.G.value * flatRoofCp(h / length, y, h).cp[0] - gcpi;

  const windCases = r.wind ? (arched ? [3, 4] : [3, 4, 5]) : [];
  const area = new Map(f.sections.map((sec) => [sec.id, sec.a]));
  const roofSteel = f.elements.reduce((sum, e) => {
    const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!;
    return Math.min(a.z, b.z) >= eave - EPS ? sum + (area.get(e.sectionId) ?? 0) * Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * F24.rho : sum;
  }, 0);
  const widths = xs.map((x, i) => ((xs[i + 1] ?? x) - (xs[i - 1] ?? x)) / 2).sort((a, b) => a - b);
  const roofLive = roofLiveLoad({
    weight: roofWeightClass(roofSteel / (span * length) + r.cladding),
    atM2: spacing * widths[Math.floor(widths.length / 2)]!,
    slopePercent: arched ? (200 * (ridge - eave)) / span : Math.tan((slopeDeg * Math.PI) / 180) * 100,
  });
  const cases: LoadCase[] = ([[1, 'D', names.dead], [2, 'Lr', names.roofLive], [3, 'W', names.windX], [4, 'W', names.windXSuction], [5, 'W', names.windY]] as const)
    .filter(([id]) => id < 3 || windCases.includes(id))
    .map(([id, type, name]) => ({ id, type, name } as LoadCase));
  const loads: Load[] = [];
  const line = (elementId: number, caseId: number, q: { x?: number; y?: number; z?: number }) =>
    loads.push({ type: 'distributed3d', data: { id: loads.length + 1, elementId, qXI: q.x ?? 0, qXJ: q.x ?? 0, qYI: q.y ?? 0, qYJ: q.y ?? 0, qZI: q.z ?? 0, qZJ: q.z ?? 0, frame: 'global', caseId } } as Load);
  const nodal = (nodeId: number, caseId: number, fx: number, fy: number) =>
    loads.push({ type: 'nodal3d', data: { id: loads.length + 1, nodeId, fx, fy, fz: 0, mx: 0, my: 0, mz: 0, caseId } } as Load);

  for (const e of purlins) {
    const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!, x = +a.x.toFixed(6), i = xs.indexOf(x);
    const prev = xs[i - 1], next = xs[i + 1];
    const horizontal = ((next ?? x) - (prev ?? x)) / 2;
    const run = (p?: number) => (p === undefined ? 0 : Math.hypot(p - x, (zOf.get(p) ?? 0) - a.z) / 2);
    const sloped = run(prev) + run(next);
    const cos = sloped > 0 ? horizontal / sloped : 1;
    line(e.id, 1, { z: -r.cladding * sloped });
    line(e.id, 2, { z: -roofLive.lr * horizontal });
    const yMid = (a.y + b.y) / 2;
    for (const [caseId, p] of [[3, () => roofX(x, 1)], [4, () => roofX(x, -1)], [5, () => roofY(yMid)]] as const) if (windCases.includes(caseId)) line(e.id, caseId, { z: -p() * sloped * cos });
  }

  const facade = f.elements.filter((e) => {
    const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!;
    return Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) < EPS && (Math.abs(a.x) < EPS || Math.abs(a.x - span) < EPS) && Math.max(a.z, b.z) <= eave + EPS;
  });
  for (const e of facade) {
    const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!, z = Math.max(a.z, b.z), x0 = Math.abs(a.x) < EPS;
    const end = Math.abs(a.y) < EPS || Math.abs(a.y - length) < EPS;
    const trib = end ? spacing / 2 : spacing;
    if (!r.open) line(e.id, 1, { z: -r.cladding * trib });
    if (windCases.includes(3)) line(e.id, 3, { x: (x0 ? kPa(across!, 'windwardWall', 1, z) : -kPa(across!, 'leewardWall', 1)) * trib });
    if (windCases.includes(4)) line(e.id, 4, { x: (x0 ? kPa(across!, 'windwardWall', -1, z) : -kPa(across!, 'leewardWall', -1)) * trib });
    if (windCases.includes(5)) line(e.id, 5, { x: (x0 ? 1 : -1) * kPa(along!, 'sideWall', 1) * trib });
  }

  const tops = new Map<string, { id: number; x: number; z: number; y: number }>();
  for (const e of purlins) for (const id of [e.nodeI, e.nodeJ]) {
    const n = at.get(id)!;
    if (Math.abs(n.y) < EPS || Math.abs(n.y - length) < EPS) tops.set(`${n.x.toFixed(6)},${n.y.toFixed(6)}`, { id, x: n.x, z: n.z, y: n.y });
  }
  if (windCases.includes(5)) for (const t of tops.values()) {
    const i = xs.indexOf(+t.x.toFixed(6)), width = ((xs[i + 1] ?? t.x) - (xs[i - 1] ?? t.x)) / 2;
    const gable = Math.abs(t.y) < EPS ? kPa(along!, 'windwardWall', 1, t.z) : -kPa(along!, 'leewardWall', 1);
    nodal(t.id, 5, 0, (gable * width * t.z) / 2);
  }

  return [{ fragment: { ...f, loads, loadCases: cases }, at: [translation([0, 0, 0])] }];
}
