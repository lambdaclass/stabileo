import { barArea, barRows, faceBars, meshArea, proposeMesh } from '../bars';
import type { BarGroup, MeshBars } from '../types';
import type { SlabFace } from '../slab-row';
import { ec2Nu, type Ec2Params } from '../../engine/design/eurocode/ec2-params';
import { maxBarSpacing, type Mat } from './basis';
import { CRACK_LIMIT, crackedState, crackWidth, equivalentDia, type CrackWidth } from './crack-width';
import { combinedStates, resolved, sustainedAlong, type DeflectionSettings, type Serviceable, type ServiceSpan } from '../deflection';
import { woodArmer } from '../../engine/wood-armer';

const KPA = 1000;

export interface TorsionGeom { tef: number; ak: number; uk: number; trdc: number; nu: number }

export function torsionGeom(b: number, h: number, edgeToBar: number, m: Mat, p: Ec2Params): TorsionGeom {
  const tef = Math.min(Math.max((b * h) / (2 * (b + h)), 2 * edgeToBar), Math.min(b, h) / 2);
  const ak = (b - tef) * (h - tef), uk = 2 * (b - tef + (h - tef));
  return { tef, ak, uk, trdc: 2 * ak * tef * m.fctd * KPA, nu: ec2Nu(m.fckShear, p) };
}

export const strutMax = (bw: number, shear: { z: number; nu1: number }, m: Mat) => (cot: number) => (bw * shear.z * shear.nu1 * m.fcdShear * KPA) / (cot + 1 / cot);

export const torsionMax = (g: TorsionGeom, m: Mat, cot: number) => (2 * g.nu * m.fcdShear * KPA * g.ak * g.tef) / (cot + 1 / cot);

export function torsionSteel(T: number, g: TorsionGeom, m: Mat, cot: number): { perLeg: number; asl: number } {
  const fyd = m.fyd * KPA;
  return { perLeg: T / (2 * g.ak * fyd * cot), asl: (T * g.uk * cot) / (2 * g.ak * fyd) };
}

export function interactionStrut(T: number, V: number, g: TorsionGeom, vMax: (cot: number) => number, m: Mat, p: Ec2Params, cot0: number): number | null {
  const u = (cot: number) => T / torsionMax(g, m, cot) + V / vMax(cot);
  if (u(cot0) <= 1) return cot0;
  if (u(p.cotThetaMin) > 1) return null;
  let lo = p.cotThetaMin, hi = cot0;
  for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (u(mid) <= 1) lo = mid; else hi = mid; }
  return lo;
}

/** The crack of a face: `read` only where its bars are in tension and the service moment is known; c, s and φeq in mm. */
export interface CrackRead { sigma: number; s: number; dia: number; c: number; read: CrackWidth | null; ok: boolean; used: boolean; noService: boolean }

export function sustainedServiceMoment(own: Serviceable, given: DeflectionSettings | undefined): { ms: number | null; hog: number | null } {
  if (own.serviceOff || !own.service || own.service.unsolved) return { ms: null, hog: null };
  const spans = own.service.alternatives?.length ? own.service.alternatives : [own.service];
  if (spans.some((x) => x.unsolved)) return { ms: null, hog: null };
  const along = spans.map((x) => sustainedAlong(x, resolved(given, x).sustained));
  const hog = along.every((a) => a?.length) ? Math.max(0, ...along.flatMap((a) => a!.map((m) => -m))) : null;
  const sag = spans.map((x, i) => along[i]?.length ? Math.max(...along[i]!) : combinedStates(x, resolved(given, x).sustained).sustained.m);
  return { ms: Math.max(0, ...sag), hog };
}

/** The largest sagging and hogging at each station of any mix of the groups; of the stored states where they come combined. */
function servicePeaks(s: ServiceSpan): { sag: number[]; hog: number[] } | null {
  const a = s.along;
  if (!a) return null;
  const at = (i: number) => [a.dead[i] ?? 0, a.live[i] ?? 0, a.roof[i] ?? 0] as const;
  const peak = (sign: 1 | -1) => a.dead.map((_, i) => {
    const [d, l, r] = at(i).map((v) => sign * v) as [number, number, number];
    return s.states ? Math.max(0, d, l, r) : Math.max(0, d + Math.max(0, l) + Math.max(0, r));
  });
  return { sag: peak(1), hog: peak(-1) };
}

/** The moments of one face at a station: sustained, and the largest of any service state. */
export interface FaceMoment { ms: number; most: number }

/** The service moments at a station of the span, each face's worst of the alternatives; null where the stations are not stored. */
export function sustainedAt(own: Serviceable, given: DeflectionSettings | undefined): (((x: number) => Record<'bottom' | 'top', FaceMoment>) & { xs: number[] }) | null {
  if (own.serviceOff || !own.service || own.service.unsolved) return null;
  const spans = own.service.alternatives?.length ? own.service.alternatives : [own.service];
  const curves = spans.map((s) => ({ xs: s.along?.x, ms: s.unsolved ? null : sustainedAlong(s, resolved(given, s).sustained), all: servicePeaks(s) }));
  if (curves.some((c) => !c.ms || !c.xs || c.xs.length !== c.ms.length || c.xs.length < 2)) return null;
  return Object.assign((x: number) => {
    const at = curves.map(({ xs, ms, all }) => {
      const i = Math.min(Math.max(1, xs!.findIndex((v) => v >= x - 1e-9)), xs!.length - 1), j = x >= xs![xs!.length - 1]! ? xs!.length - 1 : i;
      const a = xs![j - 1]!, w = xs![j]! - a;
      const t = w > 0 ? Math.min(1, Math.max(0, (x - a) / w)) : 0, read = (v: readonly number[]) => v[j - 1]! + t * (v[j]! - v[j - 1]!);
      return { ms: read(ms!), sag: read(all!.sag), hog: read(all!.hog) };
    });
    return {
      bottom: { ms: Math.max(0, ...at.map((m) => m.ms)), most: Math.max(0, ...at.map((m) => m.sag)) },
      top: { ms: Math.max(0, ...at.map((m) => -m.ms)), most: Math.max(0, ...at.map((m) => m.hog)) },
    };
  }, { xs: [...new Set(curves.flatMap((c) => c.xs!))] });
}

export function sustainedFaceMoment(own: Serviceable, given: DeflectionSettings | undefined, f: SlabFace): number | null {
  if (own.serviceOff || !own.service || own.service.unsolved) return null;
  const spans = own.service.alternatives?.length ? own.service.alternatives : [own.service];
  if (spans.some((x) => x.unsolved || !x.faces)) return null;
  const peaks = spans.map((x) => peakFaceMoment(x.faces!, x.states ? 0 : 1, x.states ? 1 : resolved(given, x).sustained, f));
  return peaks.some((p) => p === null) ? null : Math.max(0, ...(peaks as number[]));
}

function peakFaceMoment(faces: NonNullable<ServiceSpan['faces']>, dead: number, live: number, f: SlabFace): number | null {
  const keys = Object.keys(faces.dead);
  const liveKeys = Object.keys(faces.live);
  if (liveKeys.length && (liveKeys.length !== keys.length || liveKeys.some((k) => !(k in faces.dead)))) return null;
  let peak = 0;
  for (const key of keys) {
    const d = faces.dead[key]!, l = faces.live[key] ?? [0, 0, 0] as const;
    const at = (i: 0 | 1 | 2) => dead * d[i] + live * l[i];
    peak = Math.max(peak, woodArmer(at(0), at(1), at(2))[f]);
  }
  return peak;
}

export const crackedSteelStress = (ms: number, as: number, b: number, d: number, m: Mat, creep: number): number => crackedState(ms, as, b, d, m, creep).sigma;

/** The widest distance between centres of neighbouring bars in the row nearest the face, every group of it counted, m; the whole width where one bar stands alone. */
export function outerPitch(groups: readonly BarGroup[], b: number, cover: number, sd: number): number {
  const outer = barRows(faceBars(groups, b, cover, sd))[0] ?? [];
  return outer.length > 1 ? Math.max(...outer.slice(1).map((p, i) => p.x - outer[i]!.x)) : b;
}

export function crackFace(groups: readonly BarGroup[], b: number, h: number, d: number, cover: number, sd: number, tension: boolean, ms: number | null, creep: number, m: Mat, used: boolean, most?: number): CrackRead {
  const bars = groups.filter((g) => g.count > 0);
  const first = bars[0] ?? { count: 0, dia: 10 };
  const as = bars.reduce((s, g) => s + g.count * barArea(g.dia), 0) * 1e-4;
  const s = outerPitch(bars, b, cover, sd) * 1000;
  const dia = equivalentDia(bars) || first.dia, c = cover * 1000 + sd;
  const checked = used && tension, noService = checked && ms === null;
  const read = checked && ms !== null && as > 0 ? crackWidth({ b, h, d, as, dia, c, s, ms, creep, ...(most !== undefined && { most }) }, m) : null;
  return { sigma: read?.sigma ?? 0, s, dia, c, read, ok: !checked || (!!read && read.wk <= CRACK_LIMIT + 1e-6), used, noService };
}

export interface Skin { mesh: MeshBars; area: number; perFace: number; sMax: number; sigma: number; ok: boolean }

export function skinBars(b: number, h: number, mainSigma: number, m: Mat, diameters: readonly number[]): Skin | null {
  if (h < 1 - 1e-9) return null;
  const area = (1 * 0.5 * m.fctm * b * (h / 2)) / m.fyk * 1e4;
  const perFace = area / 2 / (h / 2);
  const sigma = mainSigma / 2;
  const sMax = maxBarSpacing(sigma) / 1000;
  const mesh = proposeMesh(perFace, sMax, diameters.filter((x) => x <= 16));
  return { mesh, area, perFace, sMax, sigma, ok: meshArea(mesh) >= perFace - 1e-6 && mesh.spacing <= sMax + 1e-9 };
}

