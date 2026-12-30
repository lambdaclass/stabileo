import { slabVc } from '../engine/design/slabs/one-way-shear';
import { stripCapacity as cirsocStrip, stripStrain } from '../engine/codes/argentina/losas';
import { cirsocSlabDevelopment } from './slab-row';
import { withCriterion } from './criteria';
import { designAnchorage, matOf, minSteel, momentCapacity, shearCapacity, xuLimit, CE_SET, EC2_SET, NTC_SET, UK_SET, type Ec2Set } from './ec2/basis';
import { slabSpacing } from './ec2/rules';
import { ntcClauses } from './ec2/ntc-clauses';
import { lbOf, ts500Mat, vcrOf } from './ts500/basis';
import { balancedArea, stripCapacity as ts500Strip } from './ts500/section';
import { is456Mat, ktOf, ldOf as is456Ld, tauC } from './is456/basis';
import { stripAtAxial as is456AtAxial, stripCapacity as is456Strip } from './is456/section';
import { goodBond, lbOf as nbrLb, nbrMat } from './nbr6118/basis';
import { stripAtAxial as nbrAtAxial, stripCapacity as nbrStrip } from './nbr6118/section';
import { minArea as nbrMinArea } from './nbr6118/beam-flexure';
import { lanOf as tcvnLan, tcvnMat } from './tcvn5574/basis';
import { leastSteel } from './tcvn5574/beam-flexure';
import { BNBC_SET, DS60_SET, E060_SET, NSR10_SET, NTC23_SET, SNI2847_SET, aci08Mat, castOver300, ldOf as aci08Ld, reducedOf, type Aci08Set } from './aci318-08/basis';
import { vcOf } from './aci318-08/beam-shear';
import { stripAtAxial as aci08AtAxial } from './aci318-08/section';
import type { SheetCode } from './types';

type Ends = 'simple' | 'monolithic';
interface Mat { fc: number; fy: number }

/**
 * How a code designs a stair, the one-way slab spanning the way one walks it, per metre of width:
 * its factored load, a strip's design moment and whether it is ductile, its least and greatest
 * steel and spacing, its shear without stirrups, the depth its span asks, the top steel over
 * supports cast with it, and its bars' straight development. Areas m²/m, lengths m, kN.
 */
export interface StairCodeRules {
  wu: (dead: number, live: number) => number;
  wuFormula: string;
  strip: (as: number, h: number, d: number, m: Mat) => { phiMn: number; ductile: boolean };
  asMin: (h: number, d: number, m: Mat) => number;
  distMin: (h: number, asMain: number, m: Mat) => number;
  sMax: (h: number) => number;
  sDistMax: (h: number) => number;
  shear: (d: number, asMain: number, m: Mat) => number;
  depth: (o: { developed: number; ends: Ends; h: number; d: number; asReq: number; asProv: number; m: Mat }) => { demand: number; capacity: number; text: (cm: (v: number) => string, n: (v: number) => string) => [string, string] };
  topMoment: (wTotal: number, span: number, muSpan: number) => number;
  topFormula: string;
  ld: (dia: number, top: boolean, h: number, m: Mat, layout: { cover: number; spacing: number }) => number;
  clause: { thickness: string; flexure: string; min: string; spacing: string; top: string; distribution: string; shear: string; load: string };
}

const ACI: StairCodeRules = {
  wu: (d, l) => Math.max(1.4 * d, 1.2 * d + 1.6 * l),
  wuFormula: 'max(1,4D; 1,2D + 1,6L)',
  strip: (as, h, d, m) => {
    if (!(as > 0)) return { phiMn: 0, ductile: false };
    const { epsT, epsTMin } = stripStrain(as * 1e4, h, d, m.fc, m.fy, '2025');
    return { phiMn: cirsocStrip(as * 1e4, h, d, m.fc, m.fy, '2025'), ductile: epsT >= epsTMin - 1e-9 };
  },
  asMin: (h) => 0.0018 * h,
  distMin: (h) => 0.0018 * h,
  sMax: (h) => Math.min(3 * h, 0.3),
  sDistMax: (h) => Math.min(5 * h, 0.45),
  shear: (d, as, m) => 0.75 * slabVc(m.fc, 1, d, as / d).vc,
  depth: ({ developed, ends, h, m }) => {
    const den = ends === 'simple' ? 20 : 24;
    const hMin = (developed / den) * (0.4 + m.fy / 700);
    return { demand: hMin, capacity: h, text: (cm) => [cm(hMin), cm(h)] };
  },
  topMoment: (w, span) => (w / span) * span * span / 24,
  topFormula: 'wu·ℓn²/24',
  ld: (dia, top, h, m, layout) => cirsocSlabDevelopment(m, dia, top, h, layout).ldM,
  clause: { thickness: '§7.3.1.1', flexure: '§22.3', min: '§7.6.1.1', spacing: '§7.7.2.3', top: '§6.5.2', distribution: '§24.4.3.2', shear: '§22.5.5.1', load: '§5.3.1' },
};

/**
 * EN 1992-1-1 and BS EN 1992-1-1 with its UK annex: 1.35G + 1.5Q (EN 1990 6.10); the strip by §6.1
 * with x/d within §5.5(4); As,min of §9.3.1.1(1) (9.1N), secondary 20 % of the main (§9.3.1.1(2));
 * spacing 3h ≤ 400 mm main, 3.5h ≤ 450 mm secondary (§9.3.1.1(3)); VRd,c of §6.2.2(1); the span to
 * depth ratio of §7.4.2 (7.16), K = 1.0 simply supported and 1.3 cast with its supports (an end
 * span), on the developed length; top steel over a support cast with it for 25 % of the span's
 * moment (§9.3.1.2(2)); lbd of §8.4.4, good bond below, poor above.
 */
const ec2Of = (set: Ec2Set): StairCodeRules => {
  const mat = (m: Mat) => matOf(m.fc, m.fy, set.p);
  return {
    wu: (d, l) => 1.35 * d + 1.5 * l,
    wuFormula: '1,35G + 1,5Q',
    strip: (as, h, d, m) => {
      if (!(as > 0)) return { phiMn: 0, ductile: false };
      const em = mat(m), r = momentCapacity(0, { b: 1, h }, [{ y: d, area: as }], em);
      return r ? { phiMn: r.mrd, ductile: r.x / d <= xuLimit(em.fck, set.p) + 1e-9 } : { phiMn: 0, ductile: false };
    },
    asMin: (h, d, m) => minSteel(mat(m), set.p, 1, d, h),
    distMin: (_h, asMain) => 0.2 * asMain,
    sMax: (h) => slabSpacing(h, true, false, set),
    sDistMax: (h) => slabSpacing(h, false, false, set),
    shear: (d, as, m) => shearCapacity(1, d, as, 0, mat(m), set.p, 0).vrdc,
    depth: ({ developed, ends, d, asReq, asProv, m }) => {
      const fck = m.fc, K = ends === 'simple' ? 1 : 1.3, rho0 = 1e-3 * Math.sqrt(fck), rho = Math.max(asReq, 1e-9) / d;
      const base = rho <= rho0
        ? K * (11 + (1.5 * Math.sqrt(fck) * rho0) / rho + 3.2 * Math.sqrt(fck) * Math.max(0, rho0 / rho - 1) ** 1.5)
        : K * (11 + (1.5 * Math.sqrt(fck) * rho0) / rho);
      const limit = base * Math.min(1.5, (500 / m.fy) * (asProv / Math.max(asReq, 1e-12)));
      const ratio = developed / d;
      return { demand: ratio, capacity: limit, text: (_cm, n) => [`l/d = ${n(ratio)}`, `≤ ${n(limit)}`] };
    },
    topMoment: (_w, _span, mu) => 0.25 * mu,
    topFormula: '0,25·MEd,vano',
    ld: (dia, top, _h, m) => designAnchorage(mat(m), dia, !top),
    clause: { thickness: '§7.4.2', flexure: '§6.1', min: '§9.3.1.1(1)', spacing: '§9.3.1.1(3)', top: '§9.3.1.2(2)', distribution: '§9.3.1.1(2)', shear: '§6.2.2(1)', load: 'EN 1990 6.10' },
  };
};

/**
 * TS 500-2000: 1.4G + 1.6Q (§6.2.6); the strip by §7.1, its steel within 0.85 of the balanced
 * (§7.4); one-way slab steel of §11.2.3, 0.002 (0.003 for S220) of the gross section, distribution a
 * fifth of the main; spacing 1.5h ≤ 200 mm main, 300 mm distribution; Vcr = 0.65·fctd·b·d (§8.1.3).
 * Nothing here calculates the flight's deflection, so its depth is the one Table 13.1 asks to leave
 * it out, ℓn/20 simply supported and ℓn/25 with an end continuous, over the ℓn/25, ℓn/30 and 80 mm of
 * §11.2.2, whose pd·ℓ²/24 is an outer support's moment; lb of §9.1, ×1.4 for top bars.
 */
const TS500: StairCodeRules = {
  wu: (d, l) => 1.4 * d + 1.6 * l,
  wuFormula: '1,4G + 1,6Q',
  strip: (as, h, d, m) => {
    if (!(as > 0)) return { phiMn: 0, ductile: false };
    const t = ts500Mat(m), s = { b: 1, h, layers: [{ depth: d, area: as }] };
    return { phiMn: ts500Strip(s, t), ductile: as <= 0.85 * balancedArea(s, t, d) + 1e-12 };
  },
  asMin: (h, _d, m) => (m.fy < 400 ? 0.003 : 0.002) * h,
  distMin: (_h, asMain) => 0.2 * asMain,
  sMax: (h) => Math.min(1.5 * h, 0.2),
  sDistMax: () => 0.3,
  shear: (d, _as, m) => vcrOf(ts500Mat(m), 1, d),
  depth: ({ developed, ends, h }) => {
    const den = ends === 'simple' ? 20 : 25, hMin = Math.max(0.08, developed / den);
    return { demand: hMin, capacity: h, text: (cm) => [cm(hMin), cm(h)] };
  },
  topMoment: (w, span) => (w / span) * span * span / 24,
  topFormula: 'wu·ℓn²/24',
  ld: (dia, top, _h, m) => lbOf(ts500Mat(m), dia, { top }),
  clause: { thickness: 'Çizelge 13.1, §11.2.2', flexure: '§7.1', min: '§11.2.3', spacing: '§11.2.3', top: '§11.2.2', distribution: '§11.2.3', shear: '§8.1.3', load: '§6.2.6' },
};


/**
 * IS 456: 1.5·(DL + LL) (Table 18); the strip by 38.1 with xu ≤ xu,max (38.1(f)); 0.12 % of the gross
 * section each way, 0.15 % with mild steel (26.5.2.1); bars at most 3·d and 300 mm apart, the
 * distribution 5·d and 450 mm (26.3.3(b)), d read as h − 30 mm; k·τc on the main steel, k taken as 1
 * (40.2.1.1 only raises it); the basic span to depth of 23.2.1(a), 20 simply supported and 26
 * continuous, with Fig. 4's factor taken as 1; Ld of 26.2.1. IS 456 gives no top steel at a support
 * it does not analyse; the sheets keep ACI's wu·ℓn²/24 as a criterion.
 */
const IS456: StairCodeRules = {
  wu: (d, l) => 1.5 * (d + l),
  wuFormula: '1,5·(DL + LL)',
  strip: (as, h, d, m) => {
    if (!(as > 0)) return { phiMn: 0, ductile: false };
    const t = is456Mat(m), s = { b: 1, h, layers: [{ depth: d, area: as }] };
    const st = is456AtAxial(s, t, 0);
    return { phiMn: is456Strip(s, t), ductile: !!st && st.epsT >= t.epsLimit - 1e-9 };
  },
  asMin: (h, _d, m) => (m.fy <= 250 ? 0.0015 : 0.0012) * h,
  distMin: (h, _as, m) => (m.fy <= 250 ? 0.0015 : 0.0012) * h,
  sMax: (h) => Math.min(3 * (h - 0.03), 0.3),
  sDistMax: (h) => Math.min(5 * (h - 0.03), 0.45),
  shear: (d, as, m) => tauC(m.fc, 100 * as / d) * d * 1000,
  depth: ({ developed, ends, d, asReq, asProv, m }) => {
    const { kt } = ktOf(m.fy, asReq, asProv, 100 * Math.max(asReq, 1e-9) / d);
    const dMin = developed / ((ends === 'simple' ? 20 : 26) * kt);
    return { demand: dMin, capacity: d, text: (cm, n) => [`d ${cm(dMin)}`, `d ${cm(d)} (kt = ${n(kt)})`] };
  },
  topMoment: (w, span) => (w / span) * span * span / 24,
  topFormula: 'wu·ℓn²/24',
  ld: (dia, _top, _h, m) => is456Ld(is456Mat(m), dia),
  clause: { thickness: '23.2.1', flexure: '38.1', min: '26.5.2.1', spacing: '26.3.3(b)', top: withCriterion('ACI 318-19 §6.5.2'), distribution: '26.5.2.1', shear: '40.2.1.1', load: 'Table 18' },
};

/**
 * NBR 6118: 1.4·(G + Q) (Tabela 11.1); the strip by 17.2.2 with x/d ≤ 0.45; the least steel of
 * 17.3.5.2.1 and for the distribution max(0.2·As; 0.9 cm²/m; 0.5·ρmín) (19.3.3.2); bars at most
 * min(2·h; 200 mm) and 330 mm apart (20.1); VRd1 of 19.4.1 with k = |1.6 − d| ≥ 1; slabs of 8 cm at
 * least (13.2.4.1); ℓb of 9.4.2.4. NBR 6118 gives no top steel at a support it does not analyse; the
 * sheets keep ACI's wu·ℓn²/24 as a criterion.
 */
const NBR6118: StairCodeRules = {
  wu: (d, l) => 1.4 * (d + l),
  wuFormula: '1,4·(G + Q)',
  strip: (as, h, d, m) => {
    if (!(as > 0)) return { phiMn: 0, ductile: false };
    const t = nbrMat(m), s = { b: 1, h, layers: [{ depth: d, area: as }] };
    const st = nbrAtAxial(s, t, 0);
    return { phiMn: nbrStrip(s, t), ductile: !!st && st.c <= t.xdMax * d + 1e-9 };
  },
  asMin: (h, d, m) => nbrMinArea(nbrMat(m), 1, h, d) * 1e-4,
  distMin: (h, asMain, m) => Math.max(0.2 * asMain, 0.9e-4, 0.5 * nbrMinArea(nbrMat(m), 1, h, 0.8 * h) * 1e-4),
  sMax: (h) => Math.min(2 * h, 0.2),
  sDistMax: () => 0.33,
  shear: (d, as, m) => {
    const t = nbrMat(m), rho = Math.min(0.02, as / Math.max(d, 1e-3));
    return 0.25 * t.fctd * Math.max(1, Math.abs(1.6 - d)) * (1.2 + 40 * rho) * d * 1000;
  },
  depth: ({ h }) => ({ demand: 0.08, capacity: h, text: (cm) => [cm(0.08), cm(h)] }),
  topMoment: (w, span) => (w / span) * span * span / 24,
  topFormula: 'wu·ℓn²/24',
  ld: (dia, top, h, m) => nbrLb(nbrMat(m), dia, !top || goodBond(h, 0.03)),
  clause: { thickness: '13.2.4.1', flexure: '17.2.2', min: '19.3.3.2', spacing: '20.1', top: withCriterion('ACI 318-19 §6.5.2'), distribution: '19.3.3.2', shear: '19.4.1', load: 'Tabela 11.1' },
};

/** TCVN 5574 with the load factors of TCVN 2737: 1.2 over the dead load, between its 1.1 for concrete and 1.3 for finishes, and 1.3 over the live load. */
const TCVN5574: StairCodeRules = {
  wu: (d, l) => 1.2 * d + 1.3 * l,
  wuFormula: '1,2·G + 1,3·P',
  strip: (as, h, d, m) => {
    if (!(as > 0)) return { phiMn: 0, ductile: false };
    const t = tcvnMat(m), s = { b: 1, h, layers: [{ depth: d, area: as }] }, st = nbrAtAxial(s, t, 0);
    return { phiMn: nbrStrip(s, t), ductile: !!st && st.c <= t.xdMax * d + 1e-9 };
  },
  asMin: (h, d, m) => leastSteel(tcvnMat(m), 1, h, d).at(Infinity) * 1e-4,
  distMin: (h, asMain) => Math.max(0.2 * asMain, 0.001 * h),
  sMax: (h) => (h <= 0.15 + 1e-9 ? 0.2 : Math.min(1.5 * h, 0.4)),
  sDistMax: () => 0.35,
  shear: (d, _as, m) => 0.5 * tcvnMat(m).rbt * d * 1000,
  depth: ({ h }) => ({ demand: 0.08, capacity: h, text: (cm) => [cm(0.08), cm(h)] }),
  topMoment: (w, span) => (w / span) * span * span / 24,
  topFormula: 'q·ℓn²/24',
  ld: (dia, _top, _h, m) => tcvnLan(tcvnMat(m), dia),
  clause: { thickness: withCriterion(), flexure: '8.1.2', min: '8.1.1, 10.3.3', spacing: '10.3.3', top: withCriterion('ACI 318-19 §6.5.2'), distribution: withCriterion('10.3.3'), shear: '8.1.7', load: 'TCVN 2737' },
};

/** ACI 318-08 as NSR-10, DS 60 and E.060 adopt it: the depth, spacing and top moment ACI's edition of 2019 keeps, with φ from εt = 0.005 (9.3.2), 7.12.2.1's steel and Vc = 0.17·√f'c·b·d (11.2.1.1). */
const aci08Of = (set: Aci08Set): StairCodeRules => ({
  ...ACI,
  wu: set.load.wu,
  wuFormula: set.load.formula,
  sDistMax: (h) => Math.min(set.distribution * h, set.meshMax),
  strip: (as, h, d, m) => {
    const t = aci08Mat(m, set), st = as > 0 ? aci08AtAxial({ b: 1, h, layers: [{ depth: reducedOf(t, d), area: as }] }, t, 0) : null;
    return { phiMn: Math.max(0, st?.phiMn ?? 0), ductile: !!st && st.epsT >= t.epsMin - 1e-9 };
  },
  asMin: (h, _d, m) => set.shrinkage(m.fy) * h,
  distMin: (h, _as, m) => set.shrinkage(m.fy) * h,
  shear: (d, as, m) => set.phiShear * vcOf(aci08Mat(m, set), 1, d, 0, d, as / d),
  ld: (dia, top, h, m, layout) => aci08Ld(aci08Mat(m, set), dia, top && castOver300(h, layout.cover, dia), layout.cover * 1000 >= dia && layout.spacing * 1000 >= 3 * dia),
  clause: {
    thickness: set.ref('Tabla 9.5(a)'), flexure: set.ref('10.2'), min: set.ref('7.12.2.1'), spacing: set.ref('7.6.5, 10.6.4'), top: set.ref('8.3.3'), distribution: set.ref('7.12.2'),
    shear: set.ref('11.2.1.1'), load: set.load.clause,
  },
});

const ntcOf = (r: StairCodeRules): StairCodeRules => ({ ...r, clause: ntcClauses(r.clause) });

const RULES: Record<SheetCode, StairCodeRules> = {
  'cirsoc201-2025': ACI, 'aci318-19': ACI, 'en1992-1-1': ec2Of(EC2_SET), 'bs-en1992-1-1': ec2Of(UK_SET), 'ts500-2000': TS500, 'is456-2000': IS456, 'nbr6118-2023': NBR6118, 'tcvn5574-2018': TCVN5574,
  'nsr10-c-2010': aci08Of(NSR10_SET), 'ds60-2011': aci08Of(DS60_SET), 'e060-2009': aci08Of(E060_SET), 'ntc-concreto-2023': aci08Of(NTC23_SET), 'bnbc2020-concrete': aci08Of(BNBC_SET), 'sni2847-2019': aci08Of(SNI2847_SET),
  'ce2021-concrete': ec2Of(CE_SET), 'ntc2018-concrete': ntcOf(ec2Of(NTC_SET)),
};

export const stairRules = (code: SheetCode): StairCodeRules => RULES[code];

/** The least steel per metre a strip needs for `mu`, kN·m/m, m²/m; null where no ductile strip of this depth carries it. */
export function stripSteel(r: StairCodeRules, mu: number, h: number, d: number, m: Mat): number | null {
  if (!(mu > 1e-9)) return 0;
  let hi = 0.002;
  while (r.strip(hi, h, d, m).phiMn < mu) { hi *= 2; if (hi > 0.05) return null; }
  let lo = 0;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (r.strip(mid, h, d, m).phiMn >= mu) hi = mid; else lo = mid; }
  return r.strip(hi, h, d, m).ductile ? hi : null;
}
