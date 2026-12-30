import { slabVc } from '../engine/design/slabs/one-way-shear';
import { shearSqrtFc } from '../engine/codes/argentina/cirsoc201-basis';
import { matOf, minSteel, momentCapacity, shearCapacity, xuLimit, CE_SET, EC2_SET, NTC_SET, UK_SET, grossModulus, type Ec2Set } from './ec2/basis';
import { linkSpacing, slabSpacing } from './ec2/rules';
import { ntcClause, ntcClauses } from './ec2/ntc-clauses';
import { rhoMinBeam, ts500Mat, vcrOf, vmaxOf } from './ts500/basis';
import { balancedArea, stripCapacity } from './ts500/section';
import { is456Mat, rhoMinBeam as is456RhoMin, tauC, tauCMax } from './is456/basis';
import { stripAtAxial as is456AtAxial, stripCapacity as is456Strip } from './is456/section';
import { fywdOf, nbrMat, swMinOf, vc0Of, vrd2Of } from './nbr6118/basis';
import { stripAtAxial as nbrAtAxial, stripCapacity as nbrStrip } from './nbr6118/section';
import { minArea as nbrMinArea } from './nbr6118/beam-flexure';
import { BNBC_SET, DS60_SET, E060_SET, NSR10_SET, NTC23_SET, SNI2847_SET, aci08Mat, fytOf, reducedOf, rootFc, type Aci08Set } from './aci318-08/basis';
import { minArea as aci08MinArea } from './aci318-08/beam-flexure';
import { avMinOf, vcOf } from './aci318-08/beam-shear';
import { stripAtAxial as aci08AtAxial } from './aci318-08/section';
import { tcvnMat } from './tcvn5574/basis';
import { leastSteel } from './tcvn5574/beam-flexure';
import { shearState } from './tcvn5574/shear';
import { withCriterion } from './criteria';
import type { RibEnds } from './rib-demands';
import type { SheetCode } from './types';

interface Mat { fc: number; fy: number }
/** A rib's section: web `bw`, whole depth `h`, and the topping `hf` over a flange `bf` wide (sagging only), m. */
export interface RibShape { bw: number; h: number; hf: number; bf: number }

export interface RibLimit { label: string; ok: boolean; clause: string; demand: string; capacity: string }

/**
 * How a code designs a ribbed slab's ribs and topping: the T's design moment and whether it is
 * ductile, the least steel, the ribs' shear with and without stirrups, the limits on their
 * proportions, the depth their span asks, and the topping's steel. Areas m², m²/m for the topping
 * and Av/s; lengths m; kN.
 */
export interface RibCodeRules {
  /** Design strength of a rib, `sagging` with the topping as its flange, else the web alone with the bars in the topping. */
  flexure: (as: number, s: RibShape, d: number, sagging: boolean, m: Mat) => { phiMn: number; ductile: boolean };
  /** `face` is the rib's shape and the side in tension, for a code whose least steel reads its cracking moment. */
  asMin: (bw: number, d: number, m: Mat, face?: { shape: RibShape; sagging: boolean }) => number;
  /** The rib's shear strength with no stirrups, kN. */
  vc: (bw: number, d: number, as: number, m: Mat) => number;
  /** The stirrups' Av/s the shear asks past `vc`, m²/m; null past the most the web takes. */
  stirrups: (vu: number, bw: number, d: number, as: number, m: Mat) => number | null;
  /** The most apart its stirrups stand, m; `vu` and `vc`, kN, for a code that closes them under high shear. */
  stirrupSpacing: (d: number, vu?: number, vc?: number) => number;
  /** Open stirrups a rib keeps where its shear needs none, and their spacing, m. */
  openStirrups?: { spacing: number; clause: string };
  /** Ribs across a one-way floor's own that its span asks. */
  crossRibs?: (span: number) => { count: number; clause: string };
  limits: (o: { bw: number; h: number; hf: number; spacing: number; clear: number; waffle: boolean }) => RibLimit[];
  /** The depth its span asks, as a check; null where the code has no table for ribs. */
  depth: (o: { span: number; ends: RibEnds; h: number; d: number; bw: number; bf: number; asReq: number; asProv: number; m: Mat; other?: number; heq: number }) => { ok: boolean; demand: string; capacity: string; ratio: number; clause: string } | null;
  topping: (hf: number, m: Mat) => { asMin: number; sMax: number; clause: string };
  clause: { flexure: string; min: string; shear: string; stirrups: string };
}

const KN = 1000;
const cm = (v: number) => `${(v * 100).toFixed(1)} cm`;

/** ACI 318-19 §22.2: a T or rectangle under the 0.85·f'c block, φ by the strain of the bars (§21.2.2), ductile at εt ≥ εty + 0.003 (§9.3.3.1). */
function aciFlexure(as: number, s: RibShape, d: number, sagging: boolean, m: Mat): { phiMn: number; ductile: boolean } {
  if (!(as > 0)) return { phiMn: 0, ductile: true };
  const b1 = Math.min(0.85, Math.max(0.65, 0.85 - (0.05 * (m.fc - 28)) / 7));
  const T = as * m.fy * KN;
  const bf = sagging ? s.bf : s.bw;
  let a = T / (0.85 * m.fc * KN * bf), mn: number;
  if (!sagging || a <= s.hf) mn = T * (d - a / 2);
  else {
    const cf = 0.85 * m.fc * KN * (s.bf - s.bw) * s.hf;
    a = (T - cf) / (0.85 * m.fc * KN * s.bw);
    mn = cf * (d - s.hf / 2) + (T - cf) * (d - a / 2);
  }
  const c = a / b1, eps = (0.003 * (d - c)) / Math.max(c, 1e-9), ety = m.fy / 200000;
  const phi = eps >= ety + 0.003 ? 0.9 : eps <= ety ? 0.65 : 0.65 + (0.25 * (eps - ety)) / 0.003;
  return { phiMn: phi * mn, ductile: eps >= ety + 0.003 - 1e-9 };
}

/**
 * ACI 318-19 and CIRSOC 201-2025: a one-way joist by §9.8, a two-way one (a waffle) by §8.8. Ribs at
 * least 100 mm wide, no deeper than 3.5 times that, no more than 750 mm apart in the clear; a topping
 * over removable forms at least 1/12 of that clear distance and 50 mm (§9.8.3.1, §8.8.3.1); Vc 1.1
 * times §22.5's (§9.8.1.5, §8.8.1.5), and no least stirrups (Table 9.6.3.1); depth by Table 9.3.1.1;
 * the topping's shrinkage and temperature steel by §24.4.3.
 */
const ACI: RibCodeRules = {
  flexure: aciFlexure,
  asMin: (bw, d, m) => Math.max(0.25 * Math.sqrt(m.fc), 1.4) / m.fy * bw * d,
  vc: (bw, d, as, m) => 1.1 * 0.75 * slabVc(m.fc, bw, d, as / (bw * d)).vc,
  stirrups: (vu, bw, d, as, m) => {
    if (vu <= 1.1 * 0.75 * slabVc(m.fc, bw, d, as / (bw * d)).vc) return 0;
    const vc = 1.1 * 0.17 * shearSqrtFc(m.fc) * bw * d * KN, vs = vu / 0.75 - vc;
    if (vs > 0.66 * Math.sqrt(m.fc) * bw * d * KN) return null;
    return Math.max((Math.max(0.062 * Math.sqrt(m.fc), 0.35) * bw) / m.fy, Math.max(0, vs) / (m.fy * KN * d));
  },
  stirrupSpacing: (d) => Math.min(d / 2, 0.6),
  limits: ({ bw, h, hf, clear, waffle }) => {
    const ch = waffle ? '§8.8' : '§9.8';
    const top = Math.max(clear / 12, 0.05);
    return [
      { label: 'rcSheets.v.ribWidth', ok: bw >= 0.1 - 1e-9, clause: `${ch}.1.2`, demand: `bw = ${cm(bw)}`, capacity: '≥ 10 cm' },
      { label: 'rcSheets.v.ribDepth', ok: h <= 3.5 * bw + 1e-9, clause: `${ch}.1.3`, demand: `h = ${cm(h)}`, capacity: `≤ 3,5·bw = ${cm(3.5 * bw)}` },
      { label: 'rcSheets.v.ribClear', ok: clear <= 0.75 + 1e-9, clause: `${ch}.1.4`, demand: cm(clear), capacity: '≤ 75 cm' },
      { label: 'rcSheets.v.ribTopping', ok: hf >= top - 1e-9, clause: `${ch}.3.1`, demand: `hf = ${cm(hf)}`, capacity: `≥ máx(ℓc/12; 5 cm) = ${cm(top)}` },
    ];
  },
  depth: ({ span, ends, h, m, other, heq }) => {
    if (other !== undefined) {
      if (span < other - 1e-9) return null;
      const min = (span * (0.8 + m.fy / 1400)) / 33;
      return { ok: heq >= min - 1e-9, demand: `ℓn·(0,8 + fy/1400)/33 = ${cm(min)}`, capacity: `heq = ${cm(heq)}`, ratio: min / heq, clause: 'Tabla 8.3.1.1' };
    }
    const den = { simple: 16, oneEnd: 18.5, both: 21, cantilever: 8 }[ends], min = (span / den) * (0.4 + m.fy / 700);
    return { ok: h >= min - 1e-9, demand: `ℓ/${den}·(0,4 + fy/700) = ${cm(min)}`, capacity: `h = ${cm(h)}`, ratio: min / h, clause: 'Tabla 9.3.1.1' };
  },
  topping: (hf) => ({ asMin: 0.0018 * hf, sMax: Math.min(5 * hf, 0.45), clause: '§24.4.3.2' }),
  clause: { flexure: '§22.2', min: '§9.6.1.2', shear: '§9.8.1.5, §22.5', stirrups: '§22.5.8.5' },
};

/**
 * EN 1992-1-1 and BS EN 1992-1-1: a ribbed slab may be analysed as solid where its ribs are no more
 * than 1500 mm apart, no deeper below the flange than 4·bw, and its flange at least 1/10 of the clear
 * distance between ribs and 50 mm (§5.3.1(6)). The rib as a beam: §6.1 with x/d within §5.5(4),
 * As,min of §9.2.1.1(1), VRd,c of §6.2.2(1) and, past it, links by §6.2.3 at no more than 0.75d
 * (§9.2.2(6)); l/d of §7.4.2, ×0.8 for a flange more than three webs wide. The flange's steel is a
 * slab's (§9.3.1.1).
 */
const ec2Of = (set: Ec2Set): RibCodeRules => {
  const mat = (m: Mat) => matOf(m.fc, m.fy, set.p);
  return {
    flexure: (as, s, d, sagging, m) => {
      if (!(as > 0)) return { phiMn: 0, ductile: true };
      const em = mat(m), shape = sagging ? { b: s.bw, h: s.h, bf: s.bf, hf: s.hf } : { b: s.bw, h: s.h };
      const r = momentCapacity(0, shape, [{ y: d, area: as }], em);
      return r ? { phiMn: r.mrd, ductile: r.x / d <= xuLimit(em.fck, set.p) + 1e-9 } : { phiMn: 0, ductile: false };
    },
    asMin: (bw, d, m, face) => minSteel(mat(m), set.p, bw, d, face?.shape.h ?? d / 0.9, face && grossModulus({ b: face.shape.bw, h: face.shape.h, bf: face.shape.bf, hf: face.shape.hf }, face.sagging)),
    vc: (bw, d, as, m) => shearCapacity(bw, d, as, 0, mat(m), set.p, 0).vrdc,
    stirrups: (vu, bw, d, as, m) => {
      const em = mat(m);
      if (shearCapacity(bw, d, as, 0, em, set.p, 0).vrdc >= vu) return 0;
      let hi = 1e-4;
      while (shearCapacity(bw, d, as, hi, em, set.p, 0).vrd < vu) { hi *= 2; if (hi > 0.05) return null; }
      let lo = 0;
      for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if (shearCapacity(bw, d, as, mid, em, set.p, 0).vrd >= vu) hi = mid; else lo = mid; }
      return Math.max(hi, shearCapacity(bw, d, as, hi, em, set.p, 0).rhoWMin * bw);
    },
    stirrupSpacing: (d) => Math.min(linkSpacing(set, d), 0.6),
    limits: ({ bw, h, hf, spacing, clear }) => {
      const top = Math.max(clear / 10, 0.05);
      return [
        { label: 'rcSheets.v.ribSpacing', ok: spacing <= 1.5 + 1e-9, clause: '§5.3.1(6)', demand: cm(spacing), capacity: '≤ 150 cm' },
        { label: 'rcSheets.v.ribDepth', ok: h - hf <= 4 * bw + 1e-9, clause: '§5.3.1(6)', demand: `h − hf = ${cm(h - hf)}`, capacity: `≤ 4·bw = ${cm(4 * bw)}` },
        { label: 'rcSheets.v.ribTopping', ok: hf >= top - 1e-9, clause: '§5.3.1(6)', demand: `hf = ${cm(hf)}`, capacity: `≥ máx(ℓc/10; 5 cm) = ${cm(top)}` },
      ];
    },
    depth: ({ span, ends, d, bw, bf, asReq, asProv, m, other }) => {
      if (other !== undefined && span > other + 1e-9) return null;
      const K = { simple: 1, oneEnd: 1.3, both: 1.5, cantilever: 0.4 }[ends], fck = m.fc;
      const rho0 = 1e-3 * Math.sqrt(fck), rho = Math.max(asReq, 1e-9) / (bw * d);
      const base = rho <= rho0
        ? K * (11 + (1.5 * Math.sqrt(fck) * rho0) / rho + 3.2 * Math.sqrt(fck) * Math.max(0, rho0 / rho - 1) ** 1.5)
        : K * (11 + (1.5 * Math.sqrt(fck) * rho0) / rho);
      const limit = base * (bf / bw > 3 ? 0.8 : 1) * Math.min(1.5, (500 / m.fy) * (asProv / Math.max(asReq, 1e-12)));
      const ratio = span / d;
      return { ok: ratio <= limit + 1e-9, demand: `l/d = ${ratio.toFixed(1)}`, capacity: `≤ ${limit.toFixed(1)}`, ratio: ratio / limit, clause: '§7.4.2' };
    },
    topping: (hf, m) => ({ asMin: minSteel(mat(m), set.p, 1, hf / 2, hf), sMax: slabSpacing(hf, false, false, set), clause: '§9.3.1.1' }),
    clause: { flexure: '§6.1', min: '§9.2.1.1(1)', shear: '§6.2.2(1)', stirrups: '§6.2.3' },
  };
};

/**
 * TS 500-2000 §11.3, joist and waffle floors: ribs at least 100 mm wide and no more than 700 mm
 * apart in the clear, the slab over them at least 1/10 of that and 50 mm. The rib as a beam: §7.1
 * with its steel within 0.85 of the balanced (§7.4) and no less than 0.8·fctd/fyd (§7.3), Vcr of
 * §8.1.3 and, past it, stirrups for Vd − 0.8·Vcr (§8.1.4) within 0.22·fcd·bw·d (§8.1.5) at d/2, or
 * d/4 over 3·Vcr (§8.1.6); under Vcr, open ones at most 250 mm apart (§11.3.3). The topping has
 * 0.0015 each way at most 250 mm apart. Nothing here calculates a rib's deflection, so its depth is
 * the one Table 13.1 asks to leave it out, over the 1/20, 1/25 and 1/10 of §11.3.2.
 */
const TS500: RibCodeRules = {
  flexure: (as, s, d, sagging, m) => {
    if (!(as > 0)) return { phiMn: 0, ductile: true };
    const t = ts500Mat(m), strip = { b: s.bw, h: s.h, ...(sagging ? { flange: { bf: s.bf, hf: s.hf } } : {}), layers: [{ depth: d, area: as }] };
    return { phiMn: stripCapacity(strip, t), ductile: as <= 0.85 * balancedArea(strip, t, d) + 1e-12 };
  },
  asMin: (bw, d, m) => rhoMinBeam(ts500Mat(m)) * bw * d,
  vc: (bw, d, _as, m) => vcrOf(ts500Mat(m), bw, d),
  stirrups: (vu, bw, d, _as, m) => {
    const t = ts500Mat(m), vcr = vcrOf(t, bw, d);
    if (vu <= vcr) return 0;
    if (vu > vmaxOf(t, bw, d)) return null;
    return Math.max(0.3 * (t.fctd / t.fyd) * bw, (vu - 0.8 * vcr) / (t.fyd * KN * d));
  },
  stirrupSpacing: (d, vu = 0, vc = Infinity) => (vu > 3 * vc ? d / 4 : d / 2),
  openStirrups: { spacing: 0.25, clause: '§11.3.3' },
  crossRibs: (span) => ({ count: span > 7 + 1e-9 ? 2 : span > 4 + 1e-9 ? 1 : 0, clause: '§11.3.2' }),
  limits: ({ bw, hf, clear }) => {
    const top = Math.max(clear / 10, 0.05);
    return [
      { label: 'rcSheets.v.ribWidth', ok: bw >= 0.1 - 1e-9, clause: '§11.3.2', demand: `bw = ${cm(bw)}`, capacity: '≥ 10 cm' },
      { label: 'rcSheets.v.ribClear', ok: clear <= 0.7 + 1e-9, clause: '§11.3.2', demand: cm(clear), capacity: '≤ 70 cm' },
      { label: 'rcSheets.v.ribTopping', ok: hf >= top - 1e-9, clause: '§11.3.2', demand: `hf = ${cm(hf)}`, capacity: `≥ máx(ℓc/10; 5 cm) = ${cm(top)}` },
    ];
  },
  depth: ({ span, ends, h, other }) => {
    if (other !== undefined && span > other + 1e-9) return null;
    const den = { simple: 15, oneEnd: 18, both: 20, cantilever: 8 }[ends], min = span / den;
    return { ok: h >= min - 1e-9, demand: `ℓn/${den} = ${cm(min)}`, capacity: `h = ${cm(h)}`, ratio: min / h, clause: 'Çizelge 13.1, §11.3.2' };
  },
  topping: (hf) => ({ asMin: 0.0015 * hf, sMax: 0.25, clause: '§11.3.3' }),
  clause: { flexure: '§7.1', min: '§7.3', shear: '§8.1.3', stirrups: '§8.1.4, §8.1.6' },
};


/**
 * IS 456: ribs of 30.5, at least 65 mm wide, at most 1.5 m apart and four times their width deep
 * under the topping; the rib as a beam by 38.1 with xu ≤ xu,max (38.1(f)), 0.85/fy of steel
 * (26.5.1.1), τc of Table 19 and stirrups past it within τc,max (40.2–40.4); the topping's 0.12 %
 * (26.5.2.1) at most 5·d and 450 mm apart, d = hf/2 (26.3.3(b)(2) through 30.7). Its span-to-depth ratios need the chart of Fig. 4, not
 * read here: no depth check.
 */
const IS456: RibCodeRules = {
  flexure: (as, s, d, sagging, m) => {
    if (!(as > 0)) return { phiMn: 0, ductile: true };
    const t = is456Mat(m), strip = { b: s.bw, h: s.h, ...(sagging ? { flange: { bf: s.bf, hf: s.hf } } : {}), layers: [{ depth: d, area: as }] };
    const st = is456AtAxial(strip, t, 0);
    return { phiMn: is456Strip(strip, t), ductile: !!st && st.epsT >= t.epsLimit - 1e-9 };
  },
  asMin: (bw, d, m) => is456RhoMin(is456Mat(m)) * bw * d,
  vc: (bw, d, as, m) => tauC(m.fc, 100 * as / (bw * d)) * bw * d * KN,
  stirrups: (vu, bw, d, as, m) => {
    const t = is456Mat(m), vc = tauC(t.fck, 100 * as / (bw * d)) * bw * d * KN;
    if (vu <= vc) return 0;
    if (vu > tauCMax(t.fck) * bw * d * KN) return null;
    const fys = Math.min(t.fy, 415) * 0.87;
    return Math.max(0.4 * bw / fys, (vu - vc) / (fys * KN * d));
  },
  stirrupSpacing: (d) => Math.min(0.75 * d, 0.3),
  limits: ({ bw, h, hf, spacing }) => [
    { label: 'rcSheets.v.ribWidth', ok: bw >= 0.065 - 1e-9, clause: '30.5', demand: `bw = ${cm(bw)}`, capacity: '≥ 6.5 cm' },
    { label: 'rcSheets.v.ribSpacing', ok: spacing <= 1.5 + 1e-9, clause: '30.5', demand: cm(spacing), capacity: '≤ 150 cm' },
    { label: 'rcSheets.v.ribDepth', ok: h - hf <= 4 * bw + 1e-9, clause: '30.5', demand: `h − hf = ${cm(h - hf)}`, capacity: `≤ 4·bw = ${cm(4 * bw)}` },
  ],
  depth: () => null,
  topping: (hf, m) => ({ asMin: (m.fy <= 250 ? 0.0015 : 0.0012) * hf, sMax: Math.min(5 * hf / 2, 0.45), clause: '26.5.2.1, 26.3.3(b)(2), 30.7' }),
  clause: { flexure: '38.1', min: '26.5.1.1', shear: '40.2', stirrups: '40.4' },
};

/**
 * NBR 6118: ribs of 13.2.4.2 (2014, to be confirmed), at least 5 cm wide and, past 110 cm apart, to be
 * designed as beams; the topping at least max(ℓ0/15; 4 cm). The rib by 17.2.2 with x/d ≤ 0.45, the
 * least steel of 17.3.5.2.1, Vc0 and stirrups of model I (17.4.2.2), the topping's 0.15 %.
 */
const NBR6118: RibCodeRules = {
  flexure: (as, s, d, sagging, m) => {
    if (!(as > 0)) return { phiMn: 0, ductile: true };
    const t = nbrMat(m), strip = { b: s.bw, h: s.h, ...(sagging ? { flange: { bf: s.bf, hf: s.hf } } : {}), layers: [{ depth: d, area: as }] };
    const st = nbrAtAxial(strip, t, 0);
    return { phiMn: nbrStrip(strip, t), ductile: !!st && st.c <= t.xdMax * d + 1e-9 };
  },
  asMin: (bw, d, m) => nbrMinArea(nbrMat(m), bw, d / 0.9, d) * 1e-4,
  vc: (bw, d, _as, m) => vc0Of(nbrMat(m), bw, d),
  stirrups: (vu, bw, d, _as, m) => {
    const t = nbrMat(m), vc = vc0Of(t, bw, d);
    if (vu <= vc) return 0;
    if (vu > vrd2Of(t, bw, d)) return null;
    return Math.max(swMinOf(t, bw) * 1e-4, (vu - vc) / (0.9 * d * fywdOf(t) * KN));
  },
  stirrupSpacing: (d) => Math.min(0.6 * d, 0.3),
  limits: ({ bw, hf, spacing, clear }) => {
    const top = Math.max(clear / 15, 0.04);
    return [
      { label: 'rcSheets.v.ribWidth', ok: bw >= 0.05 - 1e-9, clause: '13.2.4.2', demand: `bw = ${cm(bw)}`, capacity: '≥ 5 cm' },
      { label: 'rcSheets.v.ribSpacing', ok: spacing <= 1.1 + 1e-9, clause: '13.2.4.2', demand: cm(spacing), capacity: '≤ 110 cm' },
      { label: 'rcSheets.v.ribTopping', ok: hf >= top - 1e-9, clause: '13.2.4.2', demand: `hf = ${cm(hf)}`, capacity: `≥ máx(ℓ0/15; 4 cm) = ${cm(top)}` },
    ];
  },
  depth: () => null,
  topping: (hf) => ({ asMin: 0.0015 * hf, sMax: 0.33, clause: withCriterion('19.3.3.2') }),
  clause: { flexure: '17.2.2', min: '17.3.5.2.1', shear: '17.4.2.2', stirrups: '17.4.1.1.1' },
};

/** TCVN 5574: the rib as a T beam (8.1.2, 8.1.3); its proportions are ACI 318-19 §9.8.1's, a criterion. */
const TCVN5574: RibCodeRules = {
  flexure: (as, s, d, sagging, m) => {
    if (!(as > 0)) return { phiMn: 0, ductile: true };
    const t = tcvnMat(m), strip = { b: s.bw, h: s.h, ...(sagging ? { flange: { bf: s.bf, hf: s.hf } } : {}), layers: [{ depth: d, area: as }] };
    const st = nbrAtAxial(strip, t, 0);
    return { phiMn: nbrStrip(strip, t), ductile: !!st && st.c <= t.xdMax * d + 1e-9 };
  },
  asMin: (bw, d, m, face) => {
    const s = face?.shape;
    return leastSteel(tcvnMat(m), bw, s?.h ?? d / 0.9, d, s && s.bf > bw ? { bf: s.bf, hf: s.hf } : undefined, face?.sagging === false ? 'neg' : 'pos').at(Infinity) * 1e-4;
  },
  vc: (bw, d, _as, m) => shearState(tcvnMat(m), bw, d / 0.9, d, 0, 0).qb,
  stirrups: (vu, bw, d, _as, m) => {
    const s = shearState(tcvnMat(m), bw, d / 0.9, d, vu, 0);
    if (vu <= s.qb) return 0;
    return vu > Math.min(s.qMax, 4 * s.qb) ? null : s.swReq * 1e-4;
  },
  stirrupSpacing: (d) => Math.min(d / 2, 0.3),
  limits: (o) => ACI.limits(o).map((l) => ({ ...l, clause: withCriterion('ACI 318-19 §9.8.1') })),
  depth: () => null,
  topping: (hf) => ({ asMin: 0.001 * hf, sMax: 0.2, clause: '10.3.3' }),
  clause: { flexure: '8.1.2', min: '8.1.1, 10.3.3', shear: '8.1.3', stirrups: '8.1.3, 10.3.4' },
};

/**
 * ACI 318-08 joists of 8.13 as NSR-10, DS 60 and E.060 set them: Vc a tenth more than a beam's (8.13.8), no
 * least stirrups (11.4.6.1), the topping's steel by 7.12, the depth by Tables 9.5(a) and 9.5(c).
 */
const aci08Of = (set: Aci08Set): RibCodeRules => {
  const vc = (bw: number, d: number, as: number, m: Mat) => 1.1 * vcOf(aci08Mat(m, set), bw, d, 0, bw * d, as / (bw * d));
  return {
    flexure: (as, s, d, sagging, m) => {
      if (!(as > 0)) return { phiMn: 0, ductile: true };
      const t = aci08Mat(m, set), st = aci08AtAxial({ b: s.bw, h: s.h, ...(sagging ? { flange: { bf: s.bf, hf: s.hf } } : {}), layers: [{ depth: sagging ? d : reducedOf(t, d), area: as }] }, t, 0);
      return { phiMn: Math.max(0, st?.phiMn ?? 0), ductile: !!st && st.epsT >= t.epsMin - 1e-9 };
    },
    asMin: (bw, d, m, face) => {
      const s = face?.shape;
      return aci08MinArea(aci08Mat(m, set), { b: bw, h: s?.h ?? d, ...(s && s.bf > bw ? { flange: { bf: s.bf, hf: s.hf } } : {}) }, d, face?.sagging === false ? 'neg' : 'pos') * 1e-4;
    },
    vc: (bw, d, as, m) => set.phiShear * vc(bw, d, as, m),
    stirrups: (vu, bw, d, as, m) => {
      const t = aci08Mat(m, set), vs = vu / set.phiShear - vc(bw, d, as, m);
      if (vs <= 0) return 0;
      if (vs > 0.66 * rootFc(m.fc) * reducedOf(t, bw) * d * KN) return null;
      return Math.max(avMinOf(t, bw) * 1e-4, vs / (fytOf(m) * KN * d));
    },
    stirrupSpacing: (d) => Math.min(d / 2, 0.6),
    limits: ({ bw, h, hf, spacing, clear, waffle }) => {
      const part = set.joist.topping ?? 12, top = Math.max(clear / part, 0.05), most = set.joist.limits({ bw, h, spacing, clear, waffle }), apart = most.centres ? spacing : clear;
      return [
        { label: 'rcSheets.v.ribWidth', ok: bw >= 0.1 - 1e-9, clause: set.ref('8.13.2'), demand: `bw = ${cm(bw)}`, capacity: '≥ 10 cm' },
        { label: 'rcSheets.v.ribDepth', ok: h <= most.depth + 1e-9, clause: set.ref('8.13.2'), demand: `h = ${cm(h)}`, capacity: `≤ ${cm(most.depth)}` },
        { label: most.centres ? 'rcSheets.v.ribSpacing' : 'rcSheets.v.ribClear', ok: apart <= most.spacing + 1e-9, clause: set.ref(set.joist.clause), demand: cm(apart), capacity: `≤ ${most.spacingText} = ${cm(most.spacing)}` },
        { label: 'rcSheets.v.ribTopping', ok: hf >= top - 1e-9, clause: set.ref('8.13.6.1'), demand: `hf = ${cm(hf)}`, capacity: `≥ máx(ℓc/${part}; 5 cm) = ${cm(top)}` },
      ];
    },
    depth: (o) => {
      const r = ACI.depth(o);
      return r && { ...r, clause: set.ref(o.other !== undefined ? 'Tabla 9.5(c)' : 'Tabla 9.5(a)') };
    },
    topping: (hf, m) => ({ asMin: set.shrinkage(m.fy) * hf, sMax: Math.min(set.distribution * hf, set.meshMax), clause: set.ref('7.12.2, 7.12.2.2') }),
    clause: { flexure: set.ref('10.2'), min: set.ref('10.5.1'), shear: set.ref('8.13.8, 11.2.1.1'), stirrups: set.ref('11.4.7') },
  };
};

const ntcOf = (r: RibCodeRules): RibCodeRules => ({
  ...r, clause: ntcClauses(r.clause),
  limits: (...a) => r.limits(...a).map((l) => ({ ...l, ...(l.clause && { clause: ntcClause(l.clause) }) })),
  depth: (...a) => { const d = r.depth(...a); return d && { ...d, clause: ntcClause(d.clause) }; },
  topping: (...a) => { const p = r.topping(...a); return { ...p, clause: ntcClause(p.clause) }; },
});

const RULES: Record<SheetCode, RibCodeRules> = { 'cirsoc201-2025': ACI, 'aci318-19': ACI, 'en1992-1-1': ec2Of(EC2_SET), 'bs-en1992-1-1': ec2Of(UK_SET), 'ts500-2000': TS500, 'is456-2000': IS456, 'nbr6118-2023': NBR6118, 'tcvn5574-2018': TCVN5574, 'nsr10-c-2010': aci08Of(NSR10_SET), 'ds60-2011': aci08Of(DS60_SET), 'e060-2009': aci08Of(E060_SET), 'ntc-concreto-2023': aci08Of(NTC23_SET), 'bnbc2020-concrete': aci08Of(BNBC_SET), 'sni2847-2019': aci08Of(SNI2847_SET), 'ce2021-concrete': ec2Of(CE_SET), 'ntc2018-concrete': ntcOf(ec2Of(NTC_SET)) };

export const ribRules = (code: SheetCode): RibCodeRules => RULES[code];

/** The least steel whose rib carries `mu`, m²; null where no ductile section of this one does. */
export function ribSteel(r: RibCodeRules, mu: number, s: RibShape, d: number, sagging: boolean, m: Mat): number | null {
  if (!(mu > 1e-9)) return 0;
  let hi = 1e-4;
  while (r.flexure(hi, s, d, sagging, m).phiMn < mu) { hi *= 2; if (hi > 0.02) return null; }
  let lo = 0;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (r.flexure(mid, s, d, sagging, m).phiMn >= mu) hi = mid; else lo = mid; }
  return r.flexure(hi, s, d, sagging, m).ductile ? hi : null;
}
