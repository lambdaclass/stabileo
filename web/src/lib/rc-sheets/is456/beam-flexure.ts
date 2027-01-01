import { faceLayout, groupsArea } from '../bars';
import { peakSection, SECTION_NAMES, type BeamContext, type BeamDemand, type FlexureCheck, type SectionName } from '../beam-row';
import type { BarGroup, BeamAdopted, Signed } from '../types';
import { rhoMinBeam, type Is456Mat } from './basis';
import { designFlexure, momentWithinLimit, stripAtAxial, type FlexureDesign, type Strip } from './section';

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

export const mrOf = (g: BeamGeom, c: BeamContext, t: Is456Mat, tension: BarGroup[], compression: BarGroup[], sd: number, sagging: boolean, n = 0): number => {
  const { strip } = beamStrip(g, c, tension, compression, sd, sagging), st = stripAtAxial(strip, t, n);
  return st ? Math.max(0, momentWithinLimit(strip, t, st)) : 0;
};

export const barsAt = (a: BeamAdopted, s: SectionName) => a.at?.[s] ?? { top: a.top, bottom: a.bottom };

export const sectionOf = (d: BeamDemand, s: SectionName) => (s === 'start' ? d.start : s === 'span' ? d.span : d.end);

/** Mt = Tu·(1 + D/b)/1.7 (41.4.2), kN·m. */
export const torsionMoment = (tu: number, b: number, h: number): number => Math.abs(tu) * (1 + h / b) / 1.7;

/** The equivalent moments of 41.4.2 on a face: Me1 = Mu + Mt where the face is in tension, and Me2 = Mt − Mu of the other sense where Mt passes it. */
export function equivalent(own: number, other: number, mt: number): number {
  if (!(mt > 1e-9)) return own;
  return own > 1e-6 ? own + mt : Math.max(0, mt - other);
}

export interface Is456Flexure extends FlexureCheck { rho: number; rhoMax: number; epsLimit: number }

type Item = { section: SectionName; sign: 'pos' | 'neg'; mu: number; nc: number };

function itemsOf(d: BeamDemand, mt: number): Item[] {
  const items: Item[] = [];
  for (const s of SECTION_NAMES) {
    const e = sectionOf(d, s);
    items.push({ section: s, sign: 'pos', mu: equivalent(e.pos.value, e.neg.value, mt), nc: e.nPos }, { section: s, sign: 'neg', mu: equivalent(e.neg.value, e.pos.value, mt), nc: e.nNeg });
  }
  if (d.negAny.value > Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value) + 1e-6) items.push({ section: peakSection(d, d.negAny.source?.x) ?? 'span', sign: 'neg', mu: d.negAny.value + mt, nc: d.nNegAny });
  return items;
}

function flexCheck(c: BeamContext, t: Is456Mat, d: BeamDemand, a: BeamAdopted, i: Item): Is456Flexure {
  const sd = a.stirrups.dia;
  const g = barsAt(a, i.section);
  const sag = i.sign === 'pos';
  const bs = sag ? beamStrip(d, c, g.bottom, g.top, sd, true) : beamStrip(d, c, g.top, g.bottom, sd, false);
  const st = stripAtAxial(bs.strip, t, i.nc);
  const phiMn = st ? Math.max(0, momentWithinLimit(bs.strip, t, st)) : 0;
  const rho = bs.as / (d.b * d.h * 1e4);
  const loaded = i.mu > 1e-6;
  const ductile = !loaded || (!!st && st.epsT >= t.epsLimit - 1e-9);
  return {
    ...i, phiMn, epsT: st?.epsT ?? 0, epsTMin: t.epsLimit, d: bs.d, ductile,
    ok: !(loaded || Math.abs(i.nc) > 1e-6) || (!!st && phiMn >= i.mu - 1e-6 && ductile), rho, rhoMax: 0.04, epsLimit: t.epsLimit,
  };
}

export const flexChecks = (c: BeamContext, t: Is456Mat, d: BeamDemand, a: BeamAdopted, mt: number): Is456Flexure[] => itemsOf(d, mt).map((i) => flexCheck(c, t, d, a, i));

/** Whether every one of `flexChecks` is ok, up to the first that is not: a section without moment or axial force always is. */
export const flexHolds = (c: BeamContext, t: Is456Mat, d: BeamDemand, a: BeamAdopted, mt: number): boolean =>
  itemsOf(d, mt).every((i) => !(i.mu > 1e-6 || Math.abs(i.nc) > 1e-6) || flexCheck(c, t, d, a, i).ok);

export interface SectionNeed { s: SectionName; sign: 'pos' | 'neg'; env: Signed; n: number; r: FlexureDesign & { asMin: number; asReq: number; d: number } }

export function flexureNeeds(c: BeamContext, t: Is456Mat, d: BeamDemand, mt: number): { pos: SectionNeed[]; neg: SectionNeed[] } {
  const d0 = d.h - c.cover - c.stirrupDia / 1000 - 0.008;
  const need = (s: SectionName, sign: 'pos' | 'neg', env: Signed, n: number): SectionNeed => {
    const geom = { b: d.b, h: d.h, ...(sign === 'pos' && d.flange ? { flange: d.flange } : {}) };
    const r = designFlexure(geom, t, env.value, n, d0, d.h - d0);
    const asMin = rhoMinBeam(t) * d.b * d0 * 1e4;
    return { s, sign, env, n, r: { ...r, asMin, asReq: Math.max(r.as, asMin), d: d0 } };
  };
  const eq = (e: ReturnType<typeof sectionOf>, sign: 'pos' | 'neg'): Signed => {
    const own = sign === 'pos' ? e.pos : e.neg, other = sign === 'pos' ? e.neg : e.pos;
    return { ...own, value: equivalent(own.value, other.value, mt) };
  };
  const pos = SECTION_NAMES.map((s) => need(s, 'pos', eq(sectionOf(d, s), 'pos'), sectionOf(d, s).nPos));
  const neg = SECTION_NAMES.map((s) => need(s, 'neg', eq(sectionOf(d, s), 'neg'), sectionOf(d, s).nNeg));
  if (d.negAny.value + mt > Math.max(...neg.map((x) => x.env.value)) + 1e-6) neg.push(need(peakSection(d, d.negAny.source?.x) ?? 'span', 'neg', { ...d.negAny, value: d.negAny.value + mt }, d.nNegAny));
  return { pos, neg };
}

