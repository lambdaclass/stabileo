import { faceLayout, groupsArea } from '../bars';
import { peakSection, SECTION_NAMES, type BeamContext, type BeamDemand, type FlexureCheck, type SectionName } from '../beam-row';
import { beamEnds } from '../deflection';
import type { BarGroup, BeamAdopted, Signed } from '../types';
import { EPS_CU, minBeamSteel, type Aci08Mat } from './basis';
import { balancedSteel, crackingMoment, designFlexure, stripAtAxial, stripCapacity, type FlexureDesign, type Strip } from './section';

export type BeamGeom = { b: number; h: number; flange?: { bf: number; hf: number } };

export function beamStrip(g: BeamGeom, c: BeamContext, tension: BarGroup[], compression: BarGroup[], sd: number, sagging: boolean): { strip: Strip; d: number; dPrime: number; as: number; asComp: number } {
  const t = faceLayout(tension, g.b, c.cover, sd), k = faceLayout(compression, g.b, c.cover, sd);
  const as = groupsArea(tension), asComp = groupsArea(compression);
  const d = g.h - t.centroidFromFace;
  return {
    strip: { b: g.b, h: g.h, ...(sagging && g.flange ? { flange: g.flange } : {}), layers: [{ depth: d, area: as * 1e-4 }, { depth: k.centroidFromFace, area: asComp * 1e-4 }] },
    d, dPrime: k.centroidFromFace, as, asComp,
  };
}

export const phiMnOf = (g: BeamGeom, c: BeamContext, t: Aci08Mat, tension: BarGroup[], compression: BarGroup[], sd: number, sagging: boolean, n = 0): number =>
  stripCapacity(beamStrip(g, c, tension, compression, sd, sagging).strip, t, n);

export const barsAt = (a: BeamAdopted, s: SectionName) => a.at?.[s] ?? { top: a.top, bottom: a.bottom };

export const sectionOf = (d: BeamDemand, s: SectionName) => (s === 'start' ? d.start : s === 'span' ? d.span : d.end);

/** `asMax`: the most tension steel the code lets the section take, cm². */
export interface Aci08Flexure extends FlexureCheck { phi: number; as: number; asMax?: number }

export function flexChecks(c: BeamContext, t: Aci08Mat, d: BeamDemand, a: BeamAdopted): Aci08Flexure[] {
  const sd = a.stirrups.dia;
  const items: Array<{ section: SectionName; sign: 'pos' | 'neg'; mu: number; nc: number }> = [];
  for (const s of SECTION_NAMES) {
    const e = sectionOf(d, s);
    items.push({ section: s, sign: 'pos', mu: e.pos.value, nc: e.nPos }, { section: s, sign: 'neg', mu: e.neg.value, nc: e.nNeg });
  }
  if (d.negAny.value > Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value) + 1e-6) items.push({ section: peakSection(d, d.negAny.source?.x) ?? 'span', sign: 'neg', mu: d.negAny.value, nc: d.nNegAny });
  return items.map((i) => {
    const g = barsAt(a, i.section);
    const sag = i.sign === 'pos';
    const bs = sag ? beamStrip(d, c, g.bottom, g.top, sd, true) : beamStrip(d, c, g.top, g.bottom, sd, false);
    const st = stripAtAxial(bs.strip, t, i.nc);
    const phiMn = Math.max(0, st?.phiMn ?? 0);
    const loaded = i.mu > 1e-6;
    const compressed = i.nc >= 0.1 * t.fc * d.b * d.h * 1000;
    const epsTMin = compressed ? 0 : t.epsMin, most = t.set.ntc?.mostBalanced;
    const asMax = most && loaded && !compressed ? most * balancedSteel(bs.strip, t) * 1e4 : undefined;
    const ductile = !loaded || compressed || (!!st && st.epsT >= epsTMin - 1e-9 && (asMax === undefined || bs.as <= asMax + 1e-6));
    return {
      ...i, phiMn, epsT: st?.epsT ?? 0, epsTMin, d: bs.d, ductile, phi: st?.phi ?? 0, as: bs.as, ...(asMax !== undefined ? { asMax } : {}),
      ok: !(loaded || Math.abs(i.nc) > 1e-6) || (!!st && phiMn >= i.mu - 1e-6 && ductile),
    };
  });
}

export interface SectionNeed { s: SectionName; sign: 'pos' | 'neg'; env: Signed; n: number; r: FlexureDesign & { always?: boolean; asMin: number; asReq: number; d: number; waived: boolean } }

/** The steel whose φMn reaches `times` the cracking moment, cm². */
export function crackingSteel(t: Aci08Mat, g: BeamGeom, depth: number, sagging: boolean, times: number): number {
  const mu = times * crackingMoment(g, t.fc, sagging), flange = sagging ? g.flange : undefined;
  const cc = 850 * t.fc * (flange?.bf ?? g.b), a = depth - Math.sqrt(depth ** 2 - 2 * mu / 0.9 / cc);
  if (a <= (flange?.hf ?? g.h) && a / t.beta1 <= depth * EPS_CU / (EPS_CU + t.epsTension)) return cc * a / (t.fy * 1000) * 1e4;
  return designFlexure({ b: g.b, h: g.h, ...(flange ? { flange } : {}) }, t, mu, 0, depth, g.h - depth).as;
}

/** 10.5.1 and, for a cantilever whose flange is in tension, 10.5.2 with bw no more than twice itself, cm²; where the set asks it, the steel of 1.2·Mcr instead of that widening. */
export function minArea(t: Aci08Mat, d: Pick<BeamDemand, 'b' | 'h' | 'flange' | 'ends' | 'line'>, depth: number, sign: 'pos' | 'neg'): number {
  const { cracking } = t.set.minSteel;
  if (cracking) return Math.max(minBeamSteel(t, d.b, depth), crackingSteel(t, d, depth, sign === 'pos', cracking));
  const wide = sign === 'neg' && d.flange && beamEnds(d) === 'cantilever' ? Math.max(d.b, Math.min(2 * d.b, d.flange.bf)) : d.b;
  return minBeamSteel(t, wide, depth);
}

/** 10.5.3: a third more than the analysis asks is enough steel. */
export const leastSteel = (as: number, asMin: number): number => (as > 1e-9 ? Math.min(asMin, 4 / 3 * as) : asMin);

/** `always`: 10.5.3 does not apply (E.060 21.4.4.1, 21.5.2.1). */
export function flexureNeeds(c: BeamContext, t: Aci08Mat, d: BeamDemand, always = false): { pos: SectionNeed[]; neg: SectionNeed[] } {
  const d0 = d.h - c.cover - c.stirrupDia / 1000 - 0.008;
  const need = (s: SectionName, sign: 'pos' | 'neg', env: Signed, n: number): SectionNeed => {
    const r = designFlexure({ b: d.b, h: d.h, ...(sign === 'pos' && d.flange ? { flange: d.flange } : {}) }, t, env.value, n, d0, d.h - d0);
    const full = minArea(t, d, d0, sign), asMin = always ? full : leastSteel(r.as, full);
    return { s, sign, env, n, r: { ...r, always, asMin, asReq: Math.max(r.as, asMin), d: d0, waived: asMin < full } };
  };
  const pos = SECTION_NAMES.map((s) => need(s, 'pos', sectionOf(d, s).pos, sectionOf(d, s).nPos));
  const neg = SECTION_NAMES.map((s) => need(s, 'neg', sectionOf(d, s).neg, sectionOf(d, s).nNeg));
  if (d.negAny.value > Math.max(...neg.map((x) => x.env.value)) + 1e-6) neg.push(need(peakSection(d, d.negAny.source?.x) ?? 'span', 'neg', d.negAny, d.nNegAny));
  return { pos, neg };
}
