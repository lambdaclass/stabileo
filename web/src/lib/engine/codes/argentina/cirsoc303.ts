/**
 * CIRSOC 303-2009, NCh 427/2:2019, NSR-10 F.4 and IS 801:1975 for the cold-formed C and Z members of a model: what the engine checker
 * (`engine/src/postprocess/cold_formed/cirsoc303.rs`) is given and how its checks become the rows
 * of the steel sheet. The calculation is the engine's; this module only reads the model.
 */
import type { CheckRow } from '../../../design-contract';
import type { EngineMessage } from '../../../codes/message';
import { profileNamed } from '../../../data/steel-profiles';
import { parseColdFormedDesignation } from '../../../profiles/cold-formed';
import { isColdFormedSection } from '../../../profiles/cold-formed-catalogue';
import { checkCirsoc303Member } from '../../wasm-solver';
import { ES_MPA } from './cirsoc201-basis';
import { COLD_FORMED_CODES, type ColdFormedCode } from '../cold-formed-codes';
import type { SteelMemberDemand } from '../../verification-service';

/** One sheet bent into a C or Z, mm: depth, flange, lip (0 without), thickness, inside radius. */
export interface ColdFormedGeometry { shape: 'C' | 'Z'; h: number; b: number; d: number; t: number; r: number }

export type FlangeRestraint =
  | { kind: 'none' }
  | { kind: 'continuous' }
  | { kind: 'throughFastened'; panelConditions: boolean; insulationMm?: number; continuous?: boolean; spanRatio?: number }
  | { kind: 'screwedInValleys'; spacingMm: number; bracingD321: boolean };

export interface ColdFormedBearing {
  position: 'end' | 'interior';
  twoFlange?: boolean;
  fastened?: boolean;
  nMm: number;
  /** Which end of the member the reaction is read at, or a concentrated load given here, kN. */
  at?: 'start' | 'end';
  pu?: number;
}

/**
 * What CIRSOC 303 needs of a cold-formed member beyond the model: how each flange is held, whether
 * the twist of a C is restrained (C.3.1), and the bearings for web crippling. Absent: nothing is
 * assumed, and the checks that need it say so.
 */
export interface ColdFormedDeclarations {
  topFlange?: FlangeRestraint;
  bottomFlange?: FlangeRestraint;
  torsionRestrained?: boolean;
  bearings?: ColdFormedBearing[];
  ltbMethod?: 'general' | 'simplified';
  /** The connections and the net section are checked apart from this sheet (C.2(c)). */
  connectionsChecked?: boolean;
}

/** The geometry of a cold-formed section of the model, or null for any other section. */
export function coldFormedGeometryOf(sec: { name?: string; profileFamily?: string; shape?: string } | undefined | null): ColdFormedGeometry | null {
  if (!sec || !isColdFormedSection(sec)) return null;
  const p = sec.name ? profileNamed(sec.name) : undefined;
  if (p && p.lip !== undefined && p.t !== undefined) {
    return { shape: sec.shape === 'Z' ? 'Z' : 'C', h: p.h, b: p.b, d: p.lip, t: p.t, r: p.r ?? 0 };
  }
  const spec = sec.name ? parseColdFormedDesignation(sec.name) : null;
  // The parametric designation carries no bend radius: square corners, as `cold-formed.ts` draws it.
  return spec ? { shape: spec.shape, h: spec.hMm, b: spec.bMm, d: spec.cMm, t: spec.tMm, r: 0 } : null;
}

/** C.3.1.2.1-10 on the strong-axis moments of one combination along a segment of the member. */
function cbOf(stations: ReadonlyArray<{ t: number; m: number }>): number {
  if (stations.length < 3) return 1;
  const s = [...stations].sort((a, b) => a.t - b.t);
  const at = (t: number) => {
    for (let i = 1; i < s.length; i++) {
      if (s[i]!.t >= t) {
        const a = s[i - 1]!, b = s[i]!;
        const u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
        return Math.abs(a.m + u * (b.m - a.m));
      }
    }
    return Math.abs(s[s.length - 1]!.m);
  };
  const t0 = s[0]!.t, t1 = s[s.length - 1]!.t;
  const mmax = Math.max(...s.map((x) => Math.abs(x.m)));
  if (!(mmax > 0)) return 1;
  const [ma, mb, mc] = [0.25, 0.5, 0.75].map((f) => at(t0 + f * (t1 - t0)));
  return (12.5 * mmax) / (2.5 * mmax + 3 * ma! + 4 * mb! + 3 * mc!);
}

export interface ColdFormedMemberInput {
  elementId: number;
  geometry: ColdFormedGeometry;
  material: { fy?: number; fu?: number; e?: number };
  lengths: { L: number; Lb: number; LbNeg?: number; Lx?: number; Ly?: number; freeEnd?: boolean };
  demand: SteelMemberDemand;
  declarations?: ColdFormedDeclarations;
  /** The analysis amplifies moments by compression (P-Δ), C.6. */
  secondOrder?: boolean;
  /** Absent: CIRSOC 303-2009. */
  code?: ColdFormedCode;
  /** Combinations with wind or earthquake, for a code by working stresses (IS 801 6.1.2). */
  transient?: ReadonlySet<number>;
}

const TRANSIENT_SHARE = 0.75;

/** Cb of IS 801 6.3, on the end moments of one combination: positive ratio in reverse curvature. */
export function endMomentCb(stations: ReadonlyArray<{ t: number; m: number }>): number {
  if (stations.length < 2) return 1;
  const s = [...stations].sort((a, b) => a.t - b.t);
  const [a, b] = [s[0]!.m, s[s.length - 1]!.m];
  const [small, large] = Math.abs(a) <= Math.abs(b) ? [a, b] : [b, a];
  if (!(Math.abs(large) > 0) || s.some((x) => Math.abs(x.m) > Math.abs(large) * (1 + 1e-9))) return 1;
  const r = -small / large;
  return Math.min(1.75 + 1.05 * r + 0.3 * r * r, 2.3);
}

export function cirsoc303Request(m: ColdFormedMemberInput): { member: Record<string, unknown>; demands: Array<Record<string, unknown>> } | null {
  const fy = m.material.fy;
  if (!(fy && fy > 0) || !(m.lengths.L > 0)) return null;
  const working = m.code !== undefined && COLD_FORMED_CODES[m.code].workingStress === true;
  const gMPa = m.code && COLD_FORMED_CODES[m.code].gMPa;
  const tuples = (m.demand.tuples ?? []).map((x) => {
    if (!working || !m.transient?.has(x.comboId)) return x;
    const k = TRANSIENT_SHARE;
    return { ...x, N: k * x.N, MStrong: k * x.MStrong, MWeak: k * x.MWeak, VStrong: k * x.VStrong, VWeak: k * x.VWeak, comboName: `${k} × (${x.comboName})` };
  });
  const cbRead = working ? endMomentCb : cbOf;
  const L = m.lengths.L;
  const whole = (lb: number) => lb >= 0.999 * L;
  const byCombo: ReadonlyMap<number, ReadonlyArray<{ t: number; m: number }>> = m.demand.diagrams?.size
    ? m.demand.diagrams
    : new Map(m.demand.diagram.length ? [[0, m.demand.diagram]] : []);
  const cbFor = (sign: 1 | -1, lb: number) => {
    if (m.lengths.freeEnd || !whole(lb) || byCombo.size === 0) return 1;
    let cb = Infinity;
    for (const st of byCombo.values()) if (st.some((s) => sign * s.m > 1e-9)) cb = Math.min(cb, cbRead(st));
    return Number.isFinite(cb) ? cb : 1;
  };
  const lbTop = m.lengths.Lb;
  const lbBottom = m.lengths.LbNeg ?? m.lengths.Lb;
  const d = m.declarations ?? {};
  const largestAt = (at: 'start' | 'end', of: (x: (typeof tuples)[number]) => number) =>
    Math.max(0, ...tuples.filter((x) => (at === 'start' ? x.t <= 1e-6 : x.t >= 1 - 1e-6)).map((x) => Math.abs(of(x))));
  const bearings = (d.bearings ?? []).map((b) => ({
    position: b.position, twoFlange: b.twoFlange ?? false, fastened: b.fastened ?? false, nMm: b.nMm,
    pu: b.pu ?? largestAt(b.at ?? 'start', (x) => x.VStrong), mu: b.pu !== undefined ? 0 : largestAt(b.at ?? 'start', (x) => x.MStrong),
  }));
  return {
    member: {
      elementId: m.elementId,
      ...(m.code ? { code: m.code } : {}),
      geometry: m.geometry,
      Fy: fy,
      ...(m.material.fu ? { Fu: m.material.fu } : {}),
      E: m.material.e && m.material.e > 1e4 ? m.material.e : ES_MPA,
      ...(gMPa ? { G: gMPa } : {}),
      length: L,
      kxLx: m.lengths.Lx ?? L,
      kyLy: m.lengths.Ly ?? m.lengths.Lb,
      ktLt: m.lengths.Ly ?? m.lengths.Lb,
      lbTop, lbBottom,
      cbTop: cbFor(1, lbTop), cbBottom: cbFor(-1, lbBottom),
      ltbMethod: d.ltbMethod ?? 'general',
      topFlange: d.topFlange ?? { kind: 'none' },
      bottomFlange: d.bottomFlange ?? { kind: 'none' },
      ...(d.torsionRestrained !== undefined ? { torsionRestrained: d.torsionRestrained } : {}),
      secondOrder: m.secondOrder ?? false,
      ...(d.connectionsChecked ? { connectionsChecked: true } : {}),
      bearings,
    },
    // The model does not say which way the section opens (`note.weakAxisSide`): a weak-axis moment
    // is read both ways, the lips compressed and the web compressed.
    demands: tuples.flatMap((x) => (Math.abs(x.MWeak) > 0 ? [-1, 1] : [0]).map((sign) => ({
      n: x.N, mx: x.MStrong, my: sign * Math.abs(x.MWeak), vx: x.VStrong, vy: x.VWeak,
      label: `${x.comboName} · t = ${x.t.toFixed(2)}`,
    }))),
  };
}

export interface Cirsoc303NamedCheck {
  id: string;
  demand: number;
  capacity: number;
  ratio: number | null;
  pass: boolean;
  clause: string;
  notEvaluated?: EngineMessage;
  steps: EngineMessage[];
}

export interface Cirsoc303Result {
  elementId: number;
  checks: Cirsoc303NamedCheck[];
  unityRatio: number | null;
  governingCheck: string;
  pass: boolean;
  unevaluated: string[];
  notes: EngineMessage[];
  refused?: EngineMessage;
}

export function runCirsoc303(m: ColdFormedMemberInput): Cirsoc303Result | null {
  const req = cirsoc303Request(m);
  return req ? (checkCirsoc303Member(req) as Cirsoc303Result) : null;
}

const UNIT: Record<string, string> = {
  tension: 'kN', compression: 'kN', shearWeb: 'kN', shearFlanges: 'kN', webCrippling: 'kN',
  flexureXTop: 'kN·m', flexureXBottom: 'kN·m', flexureYWeb: 'kN·m', flexureYTips: 'kN·m',
};
const FORMULA: Record<string, string> = {
  tension: 'Tu ≤ φt·Tn', compression: 'Pu ≤ φc·Pn', shearWeb: 'Vu ≤ φv·Vn', shearFlanges: 'Vu ≤ φv·Vn',
  flexureXTop: 'Mu ≤ φb·Mn', flexureXBottom: 'Mu ≤ φb·Mn', flexureYWeb: 'Mu ≤ φb·Mn', flexureYTips: 'Mu ≤ φb·Mn',
  slendernessTension: 'kL/r ≤ 300', slendernessCompression: 'kL/r ≤ 200', elements: 'b/t ≤ límite',
  flexureShear: '(Mu/φMnxo)² + (Vu/φVn)² ≤ 1', interaction: 'Pu/φPn + Mux/φMnx + Muy/φMny ≤ 1',
  biaxial: 'Mux/φMnx + Muy/φMny ≤ 1', webCrippling: 'Pu ≤ φw·Pn', flexureCrippling: '1,07·Pu/φwPn + Mu/φbMnxo ≤ 1,42',
};

const S100_FORMULA: Record<string, string> = { flexureCrippling: '0,91·Pu/Pn + Mu/Mnxo ≤ 1,33·φ' };

const IS801_FORMULA: Record<string, string> = {
  tension: 'N ≤ F·An', compression: 'P/A ≤ Fa', shearWeb: 'fv ≤ Fv', shearFlanges: 'fv ≤ Fv',
  flexureXTop: 'fb ≤ Fb', flexureXBottom: 'fb ≤ Fb', flexureYWeb: 'fb ≤ Fb', flexureYTips: 'fb ≤ Fb', elements: 'w/t ≤ (w/t)max',
  flexureShear: '√((fbw/Fbw)² + (fv/Fv)²) ≤ 1', interaction: 'fa/Fa1 + Cm·fb/((1 − fa/F′e)·Fb) ≤ 1', biaxial: 'fbx/Fbx + fby/Fby ≤ 1', webCrippling: 'P ≤ Pmax',
};
const NBR_FORMULA: Record<string, string> = {
  tension: 'NSd ≤ Nt,Rd', compression: 'NSd ≤ Nc,Rd', shearWeb: 'VSd ≤ VRd', shearFlanges: 'VSd ≤ VRd', webCrippling: 'FSd ≤ FRd',
  flexureXTop: 'MSd ≤ MRd', flexureXBottom: 'MSd ≤ MRd', flexureYWeb: 'MSd ≤ MRd', flexureYTips: 'MSd ≤ MRd', elements: 'b/t ≤ (b/t)máx',
  flexureShear: '(MSd/MRd)² + (VSd/VRd)² ≤ 1', interaction: 'NSd/NRd + Mx,Sd/Mx,Rd + My,Sd/My,Rd ≤ 1', biaxial: 'Mx,Sd/Mx,Rd + My,Sd/My,Rd ≤ 1',
};
const FORMULAS: Record<ColdFormedCode, Record<string, string>> = {
  'cirsoc303-2009': FORMULA, 'nch427-2-2019': { ...FORMULA, ...S100_FORMULA }, 'nsr10-f4': { ...FORMULA, ...S100_FORMULA }, 'is801-1975': { ...FORMULA, ...IS801_FORMULA }, 'nbr14762-2010': { ...FORMULA, ...NBR_FORMULA },
};

export const checkFamily = (id: string) => id.replace(/\d+$/, '');

/**
 * The checks as sheet rows: a refused check under load is `unsupported`, never a pass. A refused
 * check has no capacity, and a check without a unit (an interaction, a slenderness) is read by its η.
 */
export function cirsoc303Rows(r: Cirsoc303Result, code: ColdFormedCode = 'cirsoc303-2009'): CheckRow[] {
  const { regulation, edition } = COLD_FORMED_CODES[code];
  return r.checks.map((c): CheckRow => {
    const fam = checkFamily(c.id);
    const held = !!c.notEvaluated && (c.ratio === null || !Number.isFinite(c.ratio));
    const ratio = held ? null : c.ratio;
    const status: CheckRow['status'] = held ? 'unsupported' : ratio !== null && ratio > 1 ? 'fail' : ratio !== null && ratio > 0.95 ? 'nearLimit' : 'ok';
    const n = c.id.length > fam.length ? ` ${c.id.slice(fam.length)}` : '';
    const unit = UNIT[fam];
    return {
      code: regulation, edition, clause: c.clause,
      title: `${fam}${n}`, titleKey: `check.c303.${fam}`,
      formula: FORMULAS[code][fam],
      inputs: [],
      ...(unit ? { demand: c.demand, unit } : {}),
      ...(unit && !held ? { capacity: c.capacity } : {}),
      ratio, status,
      derivationMessages: [...c.steps, ...(c.notEvaluated ? [{ key: 'c303.notEvaluated', params: { reason: c.notEvaluated } } as EngineMessage] : [])],
    };
  });
}
