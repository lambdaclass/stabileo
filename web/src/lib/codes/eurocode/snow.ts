import { msg, round } from '../message';
import { distributeRoofPressure, snowSlopes } from '../../engine/loads/snow-loads';
import { roofSurfaceModel, type SnowPlane } from '../../engine/loads/snow-roof-surfaces';
import { SNOW_PATTERNS } from '../../engine/loads/load-plan-snow';
import { gravityLayout, type GravityLayout } from '../../engine/loads/plan-gravity';
import type { LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import { EN1991_1_3, UK_NA_1991_1_3, type EcFamily } from './refs';
import { SNOW_ADAPTER, SNOW_DEFAULTS, type EcSnowInput, type SnowExposure, type UkSnowInput } from './inputs';

export const EXPOSURE_CE: Readonly<Record<SnowExposure, number>> = { windswept: 0.8, normal: 1.0, sheltered: 1.2 };

export function snowCoefficients(family: EcFamily, exposure: SnowExposure, thermal: number) {
  return family === 'uk' ? { ce: 1, ct: 1 } : { ce: EXPOSURE_CE[exposure], ct: thermal };
}

export function mu1(alphaDeg: number): number {
  if (alphaDeg <= 30) return 0.8;
  return alphaDeg < 60 ? 0.8 * (60 - alphaDeg) / 30 : 0;
}

/** UK NA to BS EN 1991-1-3, Table NA.1: the loaded slope's factor in the drifted arrangements, the other slope taking none. */
export function mu1Uk(alphaDeg: number): number {
  if (alphaDeg <= 15) return 0.8;
  if (alphaDeg <= 30) return 0.8 + 0.4 * (alphaDeg - 15) / 15;
  return alphaDeg < 60 ? 1.2 * (60 - alphaDeg) / 30 : 0;
}

export function ukGroundSnow(zone: number, altitudeM: number): number {
  return 0.15 + (0.1 * zone + 0.05) + (Math.max(altitudeM, 100) - 100) / 525;
}

export function roofSnowLoad(mu: number, ce: number, ct: number, sk: number): number { return mu * ce * ct * sk; }

type Arrangement = 'i' | 'ii' | 'iii';
const FACTORS: Readonly<Record<Arrangement, [number, number]>> = { i: [1, 1], ii: [0.5, 1], iii: [1, 0.5] };

export function planEcSnow(family: EcFamily, input: LoadPlanInput, sink: PlanSink, layout?: GravityLayout): boolean {
  if (!input.snow?.enabled) return false;
  const { cases, nodal, distributed, derivation, refs, unsupportedKeys, blockedKeys } = sink;
  const ci = { ...SNOW_DEFAULTS, ...((input.codeInputs?.[SNOW_ADAPTER[family]] ?? {}) as EcSnowInput & UkSnowInput) };
  let sk: number;
  if (family === 'uk') {
    if (!(ci.zone! > 0) || ci.altitude === undefined) { blockedKeys.push(msg('loads.ec.blocked.ukSnow')); return false; }
    sk = ukGroundSnow(ci.zone!, ci.altitude);
    refs.push(UK_NA_1991_1_3('NA.2.8', 'sk from zone and altitude'), UK_NA_1991_1_3('NA.2.15'), UK_NA_1991_1_3('NA.2.16'));
    derivation.push(msg('loads.ec.snow.ukSk', { z: ci.zone!, a: round(Math.max(ci.altitude, 100), 0), sk: round(sk, 3) }));
  } else {
    if (!(ci.sk! >= 0)) { blockedKeys.push(msg('loads.ec.blocked.sk')); return false; }
    if (ci.sk === 0) { derivation.push(msg('loads.ec.snow.skZero')); return false; }
    sk = ci.sk!;
  }
  const chosen = input.snow.roof ? new Set(input.snow.roof) : undefined;
  if (!chosen && input.model.quads?.size) {
    const ownership = layout ?? gravityLayout(input.model, { mode: 'width', tributaryWidth: input.tributaryWidth });
    if (ownership.roofQuads.size) {
      blockedKeys.push(msg('loads.ec.blocked.shellSnow'));
      return false;
    }
  }
  const surfaces = roofSurfaceModel(input.model, chosen);
  const { geometry, targets: roof } = surfaces;
  if (!geometry || roof.length === 0) { unsupportedKeys.push(msg(chosen ? 'snow.note.emptyRegion' : 'snow.note.noRoof')); return false; }
  // μ1 by the slope of each surface (`snowSlopes`): a panel the slope of the roof over it, flat when none.
  const slopes = snowSlopes(input.model, layout, surfaces);
  const { ce, ct } = snowCoefficients(family, ci.exposure, ci.ct);
  const slopeOf = (id: number, panel?: number) => slopes.of(id, panel);
  const shape = (slope: number) => ci.slidingPrevented ? Math.max(mu1(slope), 0.8) : mu1(slope);
  const uphill = (plane: SnowPlane) => plane.gradient[0] * geometry.direction[0] + plane.gradient[1] * geometry.direction[1];
  const pitches = roof.flatMap(m => surfaces.memberPlanes(m.id).map(uphill));
  const duo = ci.roof === 'duopitch' && pitches.some(g => g > 0) && pitches.some(g => g < 0);
  if (ci.roof === 'duopitch' && !duo) derivation.push(msg('loads.ec.snow.duoAsMono'));
  const shapeUk = (slope: number) => ci.slidingPrevented ? Math.max(mu1Uk(slope), 0.8) : mu1Uk(slope);

  refs.push(
    EN1991_1_3('5.2', 'roof snow load, eq. 5.1'), EN1991_1_3('Table 5.1', 'Ce'), EN1991_1_3('5.2(8)', 'Ct'),
    EN1991_1_3('Table 5.2', 'mu1'), EN1991_1_3(duo ? '5.3.3' : '5.3.2', duo ? 'duopitch, Figure 5.3' : 'monopitch, Figure 5.2'),
  );
  if (family === 'uk' && duo) refs.push(UK_NA_1991_1_3('NA.2.17', 'drifted duopitch, Table NA.1'));
  derivation.push(msg('loads.ec.snow.basis', { sk: round(sk, 3), ce, ct, roof: msg(duo ? 'loads.ec.snowRoof.duopitch' : 'loads.ec.snowRoof.monopitch') }));
  const seen = new Set<number>();
  const surface = (id: number, panel?: number) => {
    const a = round(slopeOf(id, panel), 1);
    if (seen.has(a)) return;
    seen.add(a);
    derivation.push(msg('loads.ec.snow.surface', { slope: a, mu: round(shape(slopeOf(id, panel)), 3), s: round(roofSnowLoad(shape(slopeOf(id, panel)), ce, ct, sk), 3) }));
  };
  for (const m of roof) surface(m.id);
  if (layout) for (const pc of layout.pieces) if (pc.roof) surface(pc.elementId, pc.panel);
  unsupportedKeys.push(msg('loads.ec.snow.notCovered'));

  const roofIds = new Set(roof.map((m) => m.id));
  const arrangements: Arrangement[] = duo ? ['i', 'ii', 'iii'] : ['i'];
  for (const arr of arrangements) {
    const index = cases.length;
    // UK NA.2.17: a drifted arrangement loads one slope with μ1 of Table NA.1 and leaves the other empty.
    const drift = family === 'uk' && arr !== 'i';
    const [left, right] = drift ? (arr === 'ii' ? [0, 1] : [1, 0]) : FACTORS[arr];
    const mu = (slope: number) => drift ? shapeUk(slope) : shape(slope);
    const profile = surfaces.pressureProfile((id, _point, inside, plane, panel) => {
      const station = surfaces.roofPoint(inside).x - geometry.ridge;
      const factor = (face?: SnowPlane) => {
        if (station < 0) return left;
        if (station > 0) return right;
        const gradient = face ? uphill(face) : 0;
        return gradient > 0 ? left : gradient < 0 ? right : (left + right) / 2;
      };
      if (panel === undefined && station === 0) {
        const faces = surfaces.memberPlanes(id);
        if (faces.length) {
          const pressures = faces.map(face => roofSnowLoad(factor(face) * mu(face.slope), ce, ct, sk));
          return pressures.reduce((sum, p) => sum + p, 0) / pressures.length;
        }
      }
      return roofSnowLoad(factor(plane) * mu(plane?.slope ?? slopeOf(id, panel)), ce, ct, sk);
    }, duo);
    const loads = distributeRoofPressure(input.model, layout, input.tributaryWidth, roofIds, chosen, surfaces, profile);
    if (!loads.distributed.length && !loads.nodal.length) continue;
    cases.push({ existingId: null, type: 'S', nameKey: `loads.ec.snowCase.${arr}`, nameParams: {}, ...(arrangements.length > 1 ? { alternatives: SNOW_PATTERNS } : {}) });
    distributed.push(...loads.distributed.map(d => ({ ...d, caseIndex: index, caseType: 'S' as const })));
    nodal.push(...loads.nodal.map(n => ({ ...n, caseIndex: index, caseType: 'S' as const })));
  }
  sink.snowRetains = false;
  return cases.some((c) => c.type === 'S');
}
