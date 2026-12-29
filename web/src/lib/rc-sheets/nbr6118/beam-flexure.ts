import { faceLayout, groupsArea } from '../bars';
import { peakSection, SECTION_NAMES, type BeamContext, type BeamDemand, type FlexureCheck, type SectionName } from '../beam-row';
import type { BarGroup, BeamAdopted, Signed } from '../types';
import { md0Of, type NbrMat, type SectionMat } from './basis';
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

export const mrOf = (g: BeamGeom, c: BeamContext, t: SectionMat, tension: BarGroup[], compression: BarGroup[], sd: number, sagging: boolean, n = 0): number =>
  stripCapacity(beamStrip(g, c, tension, compression, sd, sagging).strip, t, n);

export const barsAt = (a: BeamAdopted, s: SectionName) => a.at?.[s] ?? { top: a.top, bottom: a.bottom };

export const sectionOf = (d: BeamDemand, s: SectionName) => (s === 'start' ? d.start : s === 'span' ? d.span : d.end);

export interface NbrFlexure extends FlexureCheck { xd: number; rhoTotal: number }

type Item = { section: SectionName; sign: 'pos' | 'neg'; mu: number; nc: number };

function itemsOf(d: BeamDemand): Item[] {
  const items: Item[] = [];
  for (const s of SECTION_NAMES) {
    const e = sectionOf(d, s);
    items.push({ section: s, sign: 'pos', mu: e.pos.value, nc: e.nPos }, { section: s, sign: 'neg', mu: e.neg.value, nc: e.nNeg });
  }
  if (d.negAny.value > Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value) + 1e-6) items.push({ section: peakSection(d, d.negAny.source?.x) ?? 'span', sign: 'neg', mu: d.negAny.value, nc: d.nNegAny });
  return items;
}

function flexCheck(c: BeamContext, t: SectionMat, d: BeamDemand, a: BeamAdopted, i: Item): NbrFlexure {
  const sd = a.stirrups.dia;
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
}

export const flexChecks = (c: BeamContext, t: SectionMat, d: BeamDemand, a: BeamAdopted): NbrFlexure[] => itemsOf(d).map((i) => flexCheck(c, t, d, a, i));

/** Whether every one of `flexChecks` is ok, up to the first that is not: a section without moment or axial force always is. */
export const flexHolds = (c: BeamContext, t: SectionMat, d: BeamDemand, a: BeamAdopted): boolean =>
  itemsOf(d).every((i) => !(i.mu > 1e-6 || Math.abs(i.nc) > 1e-6) || flexCheck(c, t, d, a, i).ok);

export interface SectionNeed { s: SectionName; sign: 'pos' | 'neg'; env: Signed; n: number; r: FlexureDesign & { asMin: number; asReq: number; d: number } }

/** W0 of the gross section at the fibre in tension (17.3.5.2.1): b·h²/6 for a rectangle; a T with its flange on top, about its own centroid. */
export function w0Of(b: number, h: number, flange: { bf: number; hf: number } | undefined, sign: 'pos' | 'neg'): number {
  if (!flange || flange.bf <= b) return b * h * h / 6;
  const hf = Math.min(flange.hf, h), wide = flange.bf - b;
  const area = b * h + wide * hf;
  const yc = (b * h * h / 2 + wide * hf * hf / 2) / area;
  const inertia = b * h ** 3 / 3 + wide * hf ** 3 / 3 - area * yc * yc;
  return inertia / (sign === 'pos' ? h - yc : yc);
}

/** The least tension steel of 17.3.5.2.1: that of Md,min = 0.8·W0·fctk,sup, W0 at the fibre in tension, never under 0.15 % of b·h, cm². A sagging T has its flange in compression. */
export function minArea(t: NbrMat, b: number, h: number, d: number, flange?: { bf: number; hf: number }, sign: 'pos' | 'neg' = 'pos'): number {
  const tee = flange && flange.bf > b ? flange : undefined;
  const key = `${t.fck}|${t.fyk}|${b}|${h}|${d}|${tee ? `${tee.bf}|${tee.hf}|${sign}` : ''}`;
  const hit = MIN_AREA.get(key);
  if (hit !== undefined) return hit;
  const md0 = md0Of(t, b, h) * w0Of(b, h, tee, sign) / (b * h * h / 6);
  const geom = { b, h, ...(tee && sign === 'pos' ? { flange: tee } : {}) };
  const as = Math.max(designFlexure(geom, t, md0, 0, d, h - d).as, 0.0015 * b * h * 1e4);
  if (MIN_AREA.size > 4096) MIN_AREA.clear();
  MIN_AREA.set(key, as);
  return as;
}

/** NbrMat is a function of fck and fyk alone, so they key the material. */
const MIN_AREA = new Map<string, number>();

/** Reads the bars every section needs; `minAt` gives a sign's least steel, cm², where the code sets it apart from the strength it asks. */
export function flexureNeedsWith(c: BeamContext, t: SectionMat, d: BeamDemand, minAt: (sign: 'pos' | 'neg', as: number, d0: number) => number): { pos: SectionNeed[]; neg: SectionNeed[] } {
  const d0 = d.h - c.cover - c.stirrupDia / 1000 - 0.008;
  const need = (s: SectionName, sign: 'pos' | 'neg', env: Signed, n: number): SectionNeed => {
    const geom = { b: d.b, h: d.h, ...(sign === 'pos' && d.flange ? { flange: d.flange } : {}) };
    const r = designFlexure(geom, t, env.value, n, d0, d.h - d0);
    const asMin = minAt(sign, r.as, d0);
    return { s, sign, env, n, r: { ...r, asMin, asReq: Math.max(r.as, asMin), d: d0 } };
  };
  const pos = SECTION_NAMES.map((s) => need(s, 'pos', sectionOf(d, s).pos, sectionOf(d, s).nPos));
  const neg = SECTION_NAMES.map((s) => need(s, 'neg', sectionOf(d, s).neg, sectionOf(d, s).nNeg));
  if (d.negAny.value > Math.max(...neg.map((x) => x.env.value)) + 1e-6) neg.push(need(peakSection(d, d.negAny.source?.x) ?? 'span', 'neg', d.negAny, d.nNegAny));
  return { pos, neg };
}

export function flexureNeeds(c: BeamContext, t: NbrMat, d: BeamDemand): { pos: SectionNeed[]; neg: SectionNeed[] } {
  const flange = d.flange ? { bf: d.flange.bf, hf: d.flange.hf } : undefined;
  return flexureNeedsWith(c, t, d, (sign, _as, d0) => minArea(t, d.b, d.h, d0, flange, sign));
}
