import { faceBars, faceLayout, groupsArea, oneBarMore, proposeBeamFace, barArea } from '../bars';
import { SECTION_NAMES, type BeamContext, type BeamDemand } from '../beam-row';
import { resolved, type DeflectionSettings, type Serviceable, type ServiceSpan } from '../deflection';
import { sustainedAt, sustainedFaceMoment, sustainedServiceMoment } from '../ec2/beam-checks';
import { thickestOfLeast } from '../ec2/crack-width';
import type { Fmt } from '../format';
import type { SlabContext, SlabDemand, SlabFace } from '../slab-row';
import type { BarGroup, BeamAdopted, MeshBars, Step } from '../types';
import { ES, type NbrMat } from './basis';
import { barsAt, sectionOf } from './beam-flexure';

/** Es/Ec that 17.3.3.2 admits in state II. */
const ALPHA_E = 15;

/** Tabela 13.4: 0.3 mm in classes II and III, 0.2 mm in IV, read from the cover Tabela 7.2 asks there, 50 mm of a beam and 45 mm of a slab; class I is not told apart. */
export const crackLimit = (cover: number, member: 'beam' | 'slab' = 'beam'): number => (cover >= (member === 'slab' ? 0.045 : 0.05) - 1e-9 ? 0.2 : 0.3);

/** η1 of 9.3.2.1: 2.25 for CA-50; 1 for CA-25 and CA-60. */
export const eta1Of = (fyk: number): number => (fyk <= 250 + 1e-9 || fyk >= 600 - 1e-9 ? 1 : 2.25);

/** Tabela 11.2: ψ1 of the occupancy whose ψ2 is the given one; the whole load past the table. */
export const psi1Of = (psi2: number): number => (psi2 <= 0.3 + 1e-9 ? 0.4 : psi2 <= 0.4 + 1e-9 ? 0.6 : psi2 <= 0.6 + 1e-9 ? 0.7 : 1);

export interface NbrCrack { wk: number; sigma: number; x: number; dia: number; acr: number; rho: number; uncracked: boolean }

const NONE = { wk: 0, sigma: 0, x: 0, dia: 0, acr: 0, rho: 0 };

/** wk of 17.3.3.2 at one bar: the less of the two expressions, mm; `sigma` in MPa. */
export function widthAt(dia: number, sigma: number, rho: number, t: Pick<NbrMat, 'fctm' | 'fyk'>): number {
  return (dia / (12.5 * eta1Of(t.fyk))) * (sigma / ES) * Math.min((3 * sigma) / t.fctm, 4 / rho + 45);
}

/** The widest crack of a face under `ms`, kN·m, bar by bar; `most` is the largest service moment the section takes, where it is known. */
export function crackOf(groups: readonly BarGroup[], b: number, h: number, cover: number, sd: number, ms: number, t: NbrMat, most?: number, flanged = false): NbrCrack {
  const bars = faceBars(groups, b, cover, sd);
  if (!(ms > 0) || !bars.length) return { ...NONE, uncracked: false };
  if (most !== undefined && most <= (flanged ? 1.2 : 1.5) * t.fctkInf * 1000 * b * h ** 2 / 6) return { ...NONE, uncracked: true };
  const steel = bars.map((p) => ({ ...p, as: barArea(p.dia) * 1e-4, d: h - p.depth }));
  const n = ALPHA_E * steel.reduce((s, p) => s + p.as, 0), nd = ALPHA_E * steel.reduce((s, p) => s + p.as * p.d, 0);
  const x = (Math.sqrt(n * n + 2 * b * nd) - n) / b;
  const inertia = (b * x ** 3) / 3 + ALPHA_E * steel.reduce((s, p) => s + p.as * (p.d - x) ** 2, 0);
  const depths = [...new Set(bars.map((p) => p.row))].map((r) => Math.max(...bars.filter((p) => p.row === r).map((p) => p.depth)));
  return steel.reduce<NbrCrack>((w, p) => {
    const reach = (7.5 * p.dia) / 1000, row = bars.filter((q) => q.row === p.row).map((q) => q.x);
    const left = Math.max(-Infinity, ...row.filter((q) => q < p.x - 1e-9)), right = Math.min(Infinity, ...row.filter((q) => q > p.x + 1e-9));
    const wide = Math.min(reach, left > 0 ? (p.x - left) / 2 : p.x) + Math.min(reach, right < b ? (right - p.x) / 2 : b - p.x);
    const below = p.row > 0 ? (p.depth - depths[p.row - 1]!) / 2 : p.depth, above = p.row + 1 < depths.length ? (depths[p.row + 1]! - p.depth) / 2 : h - p.depth;
    const acr = wide * (Math.min(reach, below) + Math.min(reach, above)), rho = p.as / acr;
    const sigma = (ALPHA_E * ms * (p.d - x)) / inertia / 1000;
    const wk = sigma > 0 ? widthAt(p.dia, sigma, rho, t) : 0;
    return wk > w.wk ? { wk, sigma, x, dia: p.dia, acr, rho, uncracked: false } : w;
  }, { ...NONE, x, uncracked: false });
}

/** The span under G + ψ1·Q in the place of its sustained state. */
function frequentSpan(s: ServiceSpan, given: DeflectionSettings | undefined): ServiceSpan {
  const psi2 = resolved(given, s).sustained, grow = psi2 > 0 ? psi1Of(psi2) / psi2 : null;
  const up = (d: number, q: number, all: number) => (grow === null ? all : d + grow * (q - d));
  if (!s.states) return { ...s, psiCombo: psi1Of(psi2), ...(s.alternatives && { alternatives: s.alternatives.map((x) => frequentSpan(x, given)) }) };
  const a = s.along, { sustained: q, total } = s.states;
  const field = s.faces && Object.fromEntries(Object.entries(s.faces.dead).map(([key, dead]) => {
    const live = s.faces!.live[key] ?? dead, all = s.faces!.roof[key] ?? live;
    return [key, [0, 1, 2].map((i) => up(dead[i]!, live[i]!, all[i]!)) as unknown as readonly [number, number, number]];
  }));
  return {
    ...s, ...(field && { faces: { ...s.faces!, live: field } }), ...(a && { along: { ...a, live: a.live.map((v, i) => up(a.dead[i] ?? 0, v, a.roof[i] ?? 0)) } }),
    states: { total, sustained: { k: up(s.dead.k, q.k, total.k), m: up(s.dead.m, q.m, total.m) } },
    ...(s.alternatives && { alternatives: s.alternatives.map((x) => frequentSpan(x, given)) }),
  };
}

type Faces = Record<'top' | 'bottom', number | null>;

export interface FrequentMoments { whole: Faces; at: ReturnType<typeof sustainedAt> }

/** The moments of the frequent combination (Tabela 13.4): each face's largest, and those at a station where the span stores them. */
export function frequentMoments(d: BeamDemand, c: BeamContext): FrequentMoments {
  const given = (c as BeamContext & { deflection?: DeflectionSettings }).deflection, own = d as BeamDemand & Serviceable;
  if (!own.service) return { whole: { top: null, bottom: null }, at: null };
  const frequent: Serviceable = { ...own, service: frequentSpan(own.service, given) }, settings = given && { ...given, sustained: undefined };
  const { ms, hog } = sustainedServiceMoment(frequent, settings as DeflectionSettings | undefined);
  const cantilever = d.ends?.start.kind === 'free' || d.ends?.end.kind === 'free';
  return { whole: cantilever ? { top: ms, bottom: null } : { top: hog, bottom: ms }, at: sustainedAt(frequent, settings as DeflectionSettings | undefined) };
}

/** The moment of a slab's face under the frequent combination, kN·m/m; null where it is not known. */
export function frequentSlabMoment(d: SlabDemand, c: SlabContext): (f: SlabFace) => number | null {
  const given = (c as SlabContext & { deflection?: DeflectionSettings }).deflection, own = d as SlabDemand & Serviceable;
  if (!own.service || own.serviceOff) return () => null;
  const frequent: Serviceable = { ...own, service: frequentSpan(own.service, given) }, settings = given && ({ ...given, sustained: undefined } as DeflectionSettings | undefined);
  const spans = [own.service, ...(own.service.alternatives ?? [])], strip = spans.every((x) => x.strip?.reference === 'root' && !x.invalidFields) ? own.service.strip!.face : null;
  return (f) => sustainedFaceMoment(frequent, settings, f) ?? (strip === f ? sustainedServiceMoment(frequent, settings).ms : null);
}

/** The crack at the bars of a slab's face, a metre wide, `depth` its d in m; `most` bounds the service moments the face takes. */
export function slabCrack(mesh: MeshBars, h: number, depth: number, ms: number, t: NbrMat, most: number): NbrCrack {
  if (!(ms > 0) || !(mesh.dia > 0)) return { ...NONE, uncracked: false };
  if (most <= (1.5 * t.fctkInf * 1000 * h ** 2) / 6) return { ...NONE, uncracked: true };
  const bar = barArea(mesh.dia) * 1e-4, as = bar / mesh.spacing, n = ALPHA_E * as, x = Math.sqrt(n * n + 2 * n * depth) - n;
  const sigma = ms / (as * (depth - x / 3)) / 1000, reach = (7.5 * mesh.dia) / 1000;
  const acr = Math.min(mesh.spacing, 2 * reach) * (Math.min(reach, h - depth) + Math.min(reach, depth)), rho = bar / acr;
  return { wk: widthAt(mesh.dia, sigma, rho, t), sigma, x, dia: mesh.dia, acr, rho, uncracked: false };
}

export type FaceCrack = NbrCrack & { x0: number };

/** The widest crack of a face of the beam: at its ends and midspan and, where bars are cut off, at each station with the bars that reach it. Null where the service moment is not known. */
export function faceCrack(d: BeamDemand, c: BeamContext, a: BeamAdopted, t: NbrMat, m: FrequentMoments, face: 'top' | 'bottom'): FaceCrack | null {
  const whole = m.whole[face], sign = face === 'bottom' ? 'pos' : 'neg';
  if (whole === null) return null;
  const flanged = face === 'bottom' && !!d.flange, cut = a.at ? m.at : null;
  const read = (groups: readonly BarGroup[], x: number, ms: number, most?: number): FaceCrack => ({ ...crackOf(groups, d.b, d.h, c.cover, a.stirrups.dia, ms, t, most, flanged), x0: x });
  const most = m.at ? Math.max(...m.at.xs.map((x) => m.at!(x)[face].most)) : undefined;
  const named = SECTION_NAMES.filter((s) => sectionOf(d, s)[sign].value > 1e-6).map((s) => {
    const x = sectionOf(d, s).x, here = cut && !(s === 'span' && face === 'bottom') ? cut(x)[face] : null;
    return read(barsAt(a, s)[face], x, here ? here.ms : whole, here ? here.most : most);
  });
  const stations = cut ? (a.stations ?? []).map((s) => { const here = cut(s.x)[face]; return read(s[face], s.x, here.ms, here.most); }) : [];
  return [...named, ...stations].reduce<FaceCrack | null>((w, x) => (!w || x.wk > w.wk ? x : w), null);
}

/** The thickest bars near the least steel whose cracks stay within the limit; one bar more where none does. */
export function narrowerFace(groups: BarGroup[], face: 'top' | 'bottom', d: BeamDemand, c: BeamContext, sd: number, t: NbrMat, m: FrequentMoments): BarGroup[] {
  const ms = m.whole[face], area = groupsArea(groups), dias = c.diameters.filter((x) => x >= 10 && x <= 25);
  if (ms === null) return groups;
  for (const more of [1, 1.1, 1.2, 1.35, 1.5, 1.75, 2, 2.5]) {
    const usual = proposeBeamFace(area * more, d.b, d.h, c.cover, sd, dias);
    const fit = [usual, ...dias.map((dia) => proposeBeamFace(area * more, d.b, d.h, c.cover, sd, [dia]))]
      .filter((g) => faceLayout(g, d.b, c.cover, sd).fits && crackOf(g, d.b, d.h, c.cover, sd, ms, t).wk <= crackLimit(c.cover) + 1e-6);
    if (fit[0] === usual) return usual;
    if (fit.length) return thickestOfLeast(fit, groupsArea, (x) => x[0]!.dia);
  }
  return oneBarMore(groups);
}

export function crackSteps(label: string, r: NbrCrack, t: NbrMat, limit: number, f: Fmt): Step[] {
  if (r.uncracked) return [{ label, formula: 'M(G + ψ1·Q)', value: '' }, { label: 'rcSheets.ec2.s.crackNone', formula: 'Mser ≤ Mr = α·fctk,inf·W (17.3.1)', value: '', ok: true }];
  return [
    { label, formula: 'G + ψ1·Q; σsi = αe·M·(di − xII)/III, αe = 15 (17.3.3.2)', value: `${f(r.sigma, 0)} MPa` },
    { label: 'rcSheets.ec2.s.crackArea', formula: `Acri ≤ (15·Ø)²; ρri = Asi/Acri; Ø${r.dia}`, value: `${f(r.acr * 1e4, 1)} cm² · ${f(r.rho * 100, 2)} %` },
    { label: 'rcSheets.ec2.s.crackWidth', formula: `wk = Ø/(12.5·η1)·σsi/Es·min(3·σsi/fct,m; 4/ρri + 45) ≤ ${f(limit, 1)} mm; η1 = ${f(eta1Of(t.fyk), 2)}`, value: `${f(r.wk, 2)} mm`, ok: r.wk <= limit + 1e-6 },
  ];
}
