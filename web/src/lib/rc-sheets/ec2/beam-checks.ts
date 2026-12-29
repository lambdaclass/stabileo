import { barArea, faceLayout, meshArea, proposeMesh } from '../bars';
import type { BarGroup, MeshBars } from '../types';
import type { SlabFace } from '../slab-row';
import { ec2Nu, type Ec2Params } from '../../engine/design/eurocode/ec2-params';
import { maxBarSpacing, modifiedMaxDia, type Mat } from './basis';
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

export interface CrackRead { sigma: number; s: number; sMax: number; dia: number; diaMax: number; ok: boolean; used: boolean; noService: boolean }

export function sustainedServiceMoment(own: Serviceable, given: DeflectionSettings | undefined): { ms: number | null; hog: number | null; creep: number } {
  const creep = resolved(given, own.service).creep;
  if (own.serviceOff || !own.service || own.service.unsolved) return { ms: null, hog: null, creep };
  const spans = own.service.alternatives?.length ? own.service.alternatives : [own.service];
  if (spans.some((x) => x.unsolved)) return { ms: null, hog: null, creep };
  const along = spans.map((x) => sustainedAlong(x, resolved(given, x).sustained));
  const hog = along.every((a) => a?.length) ? Math.max(0, ...along.flatMap((a) => a!.map((m) => -m))) : null;
  const sag = spans.map((x, i) => along[i]?.length ? Math.max(...along[i]!) : combinedStates(x, resolved(given, x).sustained).sustained.m);
  return { ms: Math.max(0, ...sag), hog, creep };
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

export function crackedSteelStress(ms: number, as: number, b: number, d: number, m: Mat, creep: number): number {
  if (!(as > 0) || !(ms > 0)) return 0;
  const ae = m.es / (m.ecm / (1 + creep)), rho = as / (b * d);
  const x = ae * rho * d * (Math.sqrt(1 + 2 / (ae * rho)) - 1);
  return ms / (as * (d - x / 3)) / KPA;
}

export function crackFace(groups: readonly BarGroup[], b: number, h: number, d: number, cover: number, sd: number, tension: boolean, ms: number | null, creep: number, m: Mat, used: boolean): CrackRead {
  const first = groups.find((g) => g.count > 0) ?? { count: 0, dia: 10 };
  const provided = groups.reduce((s, g) => s + g.count * barArea(g.dia), 0) * 1e-4;
  const lay = faceLayout([first], b, cover, sd);
  const s = (first.count > 1 ? (lay.clear[0] ?? 0) + first.dia / 1000 : b) * 1000;
  const checked = used && tension;
  const noService = checked && ms === null;
  const sigma = checked && ms !== null ? crackedSteelStress(ms, provided, b, d, m, creep) : 0;
  const sMax = maxBarSpacing(sigma), diaMax = modifiedMaxDia(sigma, m, h, d);
  return { sigma, s, sMax, dia: first.dia, diaMax, ok: !checked || (!noService && (s <= sMax + 1e-6 || first.dia <= diaMax + 1e-6)), used, noService };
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

