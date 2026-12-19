import { faceLayout, groupsArea } from '../bars';
import { peakSection, SECTION_NAMES, type BeamContext, type BeamDemand, type FlexureCheck, type SectionName } from '../beam-row';
import type { BarGroup, BeamAdopted, Signed } from '../types';
import { md0Of, type NbrMat } from './basis';
import { designFlexure, stripAtAxial, stripCapacity, type FlexureDesign, type Strip } from './section';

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

export const mrOf = (g: BeamGeom, c: BeamContext, t: NbrMat, tension: BarGroup[], compression: BarGroup[], sd: number, sagging: boolean, n = 0): number =>
  stripCapacity(beamStrip(g, c, tension, compression, sd, sagging).strip, t, n);

export const barsAt = (a: BeamAdopted, s: SectionName) => a.at?.[s] ?? { top: a.top, bottom: a.bottom };

export const sectionOf = (d: BeamDemand, s: SectionName) => (s === 'start' ? d.start : s === 'span' ? d.span : d.end);

export interface NbrFlexure extends FlexureCheck { xd: number; rhoTotal: number }

export function flexChecks(c: BeamContext, t: NbrMat, d: BeamDemand, a: BeamAdopted): NbrFlexure[] {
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
    const phiMn = Math.max(0, st?.m ?? 0);
    const loaded = i.mu > 1e-6;
    const xd = st ? st.c / bs.d : Infinity;
    const ductile = !loaded || xd <= t.xdMax + 1e-9;
    return {
      ...i, phiMn, epsT: st?.epsT ?? 0, epsTMin: t.ecu * (1 - t.xdMax) / t.xdMax, d: bs.d, ductile, xd,
      rhoTotal: (bs.as + bs.asComp) / (d.b * d.h * 1e4),
      ok: !(loaded || Math.abs(i.nc) > 1e-6) || (!!st && phiMn >= i.mu - 1e-6 && ductile),
    };
  });
}

export interface SectionNeed { s: SectionName; sign: 'pos' | 'neg'; env: Signed; n: number; r: FlexureDesign & { asMin: number; asReq: number; d: number } }

/** The least tension steel of 17.3.5.2.1: that of Md,min = 0.8·W0·fctk,sup on the web, never under 0.15 % of b·h, cm². */
export function minArea(t: NbrMat, b: number, h: number, d: number): number {
  const key = `${t.fck}|${t.fyk}|${b}|${h}|${d}`;
  const hit = MIN_AREA.get(key);
  if (hit !== undefined) return hit;
  const md0 = md0Of(t, b, h);
  const as = Math.max(designFlexure({ b, h }, t, md0, 0, d, h - d).as, 0.0015 * b * h * 1e4);
  if (MIN_AREA.size > 4096) MIN_AREA.clear();
  MIN_AREA.set(key, as);
  return as;
}

/** NbrMat is a function of fck and fyk alone, so they key the material. */
const MIN_AREA = new Map<string, number>();

export function flexureNeeds(c: BeamContext, t: NbrMat, d: BeamDemand): { pos: SectionNeed[]; neg: SectionNeed[] } {
  const d0 = d.h - c.cover - c.stirrupDia / 1000 - 0.008;
  const asMin = minArea(t, d.b, d.h, d0);
  const need = (s: SectionName, sign: 'pos' | 'neg', env: Signed, n: number): SectionNeed => {
    const geom = { b: d.b, h: d.h, ...(sign === 'pos' && d.flange ? { flange: d.flange } : {}) };
    const r = designFlexure(geom, t, env.value, n, d0, d.h - d0);
    return { s, sign, env, n, r: { ...r, asMin, asReq: Math.max(r.as, asMin), d: d0 } };
  };
  const pos = SECTION_NAMES.map((s) => need(s, 'pos', sectionOf(d, s).pos, sectionOf(d, s).nPos));
  const neg = SECTION_NAMES.map((s) => need(s, 'neg', sectionOf(d, s).neg, sectionOf(d, s).nNeg));
  if (d.negAny.value > Math.max(...neg.map((x) => x.env.value)) + 1e-6) neg.push(need(peakSection(d, d.negAny.source?.x) ?? 'span', 'neg', d.negAny, d.nNegAny));
  return { pos, neg };
}
