/**
 * AISC 360 (LRFD) and EN 1993-1-1 member checks, as the engine's checkers declare them.
 *
 * Both read the same section (`steel-props.ts`), the member's lengths (`unbraced-length.ts` —
 * the physical member's, or the stated Lb) and its stated effective-length factors. Cb (AISC) and
 * C1 (EC3) are left at 1,0, which both codes permit as the conservative value. The app does not
 * know where a transverse load acts on the section, so the EC3 Mcr takes it on the top flange
 * (zg = h/2, C2 = C1), the lowest value; the checker refuses LTB without the section's depth. The
 * AISC checker likewise takes it on the top flange (Cb/1,4).
 */
import { IS800 } from '../is800';
import { CE_A22, NTC_STEEL } from '../ec3-national';
import { type Ec3Reader, readRows } from '../ec3-reader';
import { checkSteelMembers, checkEc3Members } from '../../wasm-solver';
import { materialFamilyOf } from '../../steel/material-family';
import { catalogueGradeFamily } from '../../steel/grade-family';
import type { StationTuple } from './types';
import { MOMENT_NOISE_FLOOR } from '../design-axes';
import { steelProps, type SteelProps } from './steel-props';
import { ec3Class, ec3Curves, ec3CurveLt, type Ec3Curve } from './ec3-classify';
import { ec3MomentFactors } from './ec3-moment-factors';
import { ec3OpenProps, ncrFlexuralTorsional, type OpenProps } from './ec3-open-shapes';
import { bentUnbraced, generalMethod, utilization, type GeneralMethod } from './ec3-general-method';
import { msg, type EngineMessage } from '../../../codes/message';
import { num as decimals } from '../../../steel-sheets/format';
import { N, PA, gov, upScaled, type CheckKind, type CheckReading, type MemberContext, type OtherCode, type StationBound3D } from './types';
import type { CheckRow } from '../../../design-contract';
import { statusOfRatio } from '../../../design-contract/status';
import { memberNetArea, type TensionSectionInput } from '../../steel/tension-connection';
import { flangeLbAt } from '../../steel/flange-bracing';

/** The unbraced length of the flange this demand's strong-axis moment compresses, at its station, m. */
export function lbAt(ctx: MemberContext, d: Pick<StationTuple, 'stationT' | 'forces'>): number {
  const f = ctx.flanges?.[d.forces.my < 0 ? 'bottom' : 'top'];
  return f ? flangeLbAt(f, d.stationT) : ctx.Lb;
}

/**
 * The member's net section from its end connections: Ae (AISC D3) and the least An (EN 1993-1-1
 * 6.2.3(2)(b)), m², or null when an end is undescribed or refused, and then the checkers refuse
 * rupture. The holes are deducted as CIRSOC 301 and AISC B4.3b do (d + 2 mm), which is more than
 * EN 1993's d0.
 */
function netSection(ctx: MemberContext): { Ae: number; An: number } | null {
  if (!ctx.tensionEnds?.length) return null;
  const r = memberNetArea(ctx.section as unknown as TensionSectionInput, ctx.tensionEnds);
  return 'Ae' in r ? { Ae: r.Ae, An: Math.min(...r.perEnd.map((e) => e.result.An)) } : null;
}

function steelOnly(ctx: MemberContext): { skip: string } | null {
  const fam = materialFamilyOf(ctx.material as never, catalogueGradeFamily).family;
  if (fam !== 'steel') return { skip: 'otherCodes.skip.notSteel' };
  if (!(ctx.material.fy && ctx.material.fy > 0)) return { skip: 'otherCodes.skip.noFy' };
  return null;
}

/** Shear across the web: the larger of the two components, as the CIRSOC path takes it. */
/*
 * The checkers take one shear force against the web area. The web (parallel to h) carries vz, the
 * shear of the strong-axis moment; vy runs across it and is carried by the flanges of an I or the
 * side walls of a tube. The larger of the two was sent against the web area for either direction,
 * so an RHS 200×100×6 under Vy = 300 kN passed at 0,84 where its side walls give 1,68. vy is now
 * scaled to the web area by the ratio of the two, which sends the same utilisation.
 */
const shear = (d: StationTuple, p?: { Aw: number; AwWeak: number }) =>
  Math.max(Math.abs(d.forces.vz), Math.abs(d.forces.vy) * (p && p.AwWeak > 0 ? p.Aw / p.AwWeak : 1)) * N;
/** The bound on `shear`: max is 1-Lipschitz in each argument, so it takes the bounds the same way. */
const shearBound = (sb: StationBound3D, p?: { Aw: number; AwWeak: number }) =>
  upScaled(Math.max(sb.shearZ, upScaled(sb.shearY, p && p.AwWeak > 0 ? p.Aw / p.AwWeak : 1)), N);
/** The bound on every steel checker's force row: N, My, Mz and the web shear, in N and N·m. */
const steelBound = (ctx: MemberContext, sb: StationBound3D, ec3 = false) =>
  ({ n: upScaled(sb.axial, N), my: upScaled(sb.momentY, N), mz: upScaled(sb.momentZ, N), vStrong: shearBound(sb, ec3 ? areasOf(ctx)?.ec3 : areasOf(ctx)) });
/**
 * The two shear areas of each member being checked, once per member: `shear` reads them once per
 * demand, and running the section engine (steelProps) there is what `ec3WebSlenderness` below
 * stopped doing. `member` fills them from the properties it already has; a context it has not
 * seen reads them here, once. Keyed by the member's context, which lives for one run.
 */
type ShearAreas = { Aw: number; AwWeak: number; ec3: { Aw: number; AwWeak: number } };
const webAreas = new WeakMap<object, ShearAreas | undefined>();
/** The AISC areas, and EN 1993-1-1 6.2.6(3)(f)'s A·h/(b + h) and A·b/(b + h) for a rolled tube. */
function areasFrom(p: { shape: string; A: number; h: number; b: number; Aw: number; AwWeak: number }): ShearAreas {
  const ec3 = p.shape === 'RHS' ? { Aw: (p.A * p.h) / (p.b + p.h), AwWeak: (p.A * p.b) / (p.b + p.h) } : { Aw: p.Aw, AwWeak: p.AwWeak };
  return { Aw: p.Aw, AwWeak: p.AwWeak, ec3 };
}
function areasOf(ctx: MemberContext): ShearAreas | undefined {
  if (!webAreas.has(ctx)) {
    const p = steelProps(ctx.section);
    webAreas.set(ctx, 'skip' in p ? undefined : areasFrom(p));
  }
  return webAreas.get(ctx);
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const bends = (d: StationTuple) => Math.abs(d.forces.my) > MOMENT_NOISE_FLOOR || Math.abs(d.forces.mz) > MOMENT_NOISE_FLOOR;
const sheared = (d: StationTuple) => Math.abs(d.forces.vy) + Math.abs(d.forces.vz) > 0;

/**
 * What AISC 360 requires of this shape and the checker does not do. It evaluates F2 (compact
 * doubly symmetric I, yielding and lateral-torsional buckling), F6 yielding, E3 with the E7
 * slender-element reduction (from `aiscElements`) and G2 with Cv1 = 1; so a noncompact flange or
 * web in bending (F3–F5, F7, F8) and a web whose Cv1 is below 1 (G2.1b, G4) are named, not
 * checked. `compression` is kept for the record; the checker now reduces such a section.
 * Limits from Table B4.1b and B4.1a without the root radius, as `ec3-classify.ts` reads them.
 */
export function aiscGaps(p: SteelProps, fy: number, E: number): { flexure: boolean; compression: boolean; shear: boolean } {
  const r = Math.sqrt(E / fy);
  if (p.shape === 'CHS') {
    const Dt = p.h / p.tw;
    return { flexure: Dt > (0.07 * E) / fy, compression: Dt > (0.11 * E) / fy, shear: false };
  }
  if (p.shape === 'RHS') {
    const fl = (p.b - 3 * p.tf) / p.tf, web = (p.h - 3 * p.tw) / p.tw;
    return {
      flexure: fl > 1.12 * r || web > 2.42 * r,
      compression: Math.max(fl, web) > 1.4 * r,
      shear: web > 1.1 * Math.sqrt(5) * r,
    };
  }
  const fl = p.b / (2 * p.tf), web = (p.h - 2 * p.tf) / p.tw;
  return {
    flexure: fl > 0.38 * r || web > 3.76 * r,
    compression: fl > 0.56 * r || web > 1.49 * r,
    shear: web > 1.1 * Math.sqrt(5.34) * r,
  };
}
const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);

/**
 * The plate elements the checker's E7 slender-element reduction reads (Table B4.1a): an I's four
 * flange outstands (rolled case 1 when picked from a rolled catalogue, else welded case 2 with
 * the kc lower bound) and its web between the flanges (no root radius: the wider, conservative
 * width); a rectangular tube's walls at width − 3t; a round tube's D/t.
 */
export function aiscElements(p: SteelProps, rolled: boolean) {
  if (p.shape === 'CHS') return [{ kind: 'roundHss', b: p.h, t: p.tw }];
  if (p.shape === 'RHS') {
    return [
      { kind: 'hssWall', b: p.b - 3 * p.tf, t: p.tf, count: 2 },
      { kind: 'hssWall', b: p.h - 3 * p.tw, t: p.tw, count: 2 },
    ];
  }
  return [
    { kind: rolled ? 'rolledFlange' : 'weldedFlange', b: p.b / 2, t: p.tf, count: 4 },
    { kind: 'web', b: p.h - 2 * p.tf, t: p.tw },
  ];
}

export const AISC360: OtherCode = {
  id: 'aisc360',
  family: 'steel',
  labelKey: 'otherCodes.code.aisc360',
  coverageKey: 'otherCodes.coverage.aisc360',
  member(ctx) {
    const bad = steelOnly(ctx);
    if (bad) return bad;
    const p = steelProps(ctx.section);
    if ('skip' in p) return p;
    webAreas.set(ctx, areasFrom(p));
    const E = ctx.material.e * PA;
    return {
      data: {
        elementId: ctx.elementId,
        fy: ctx.material.fy! * PA,
        // Presets carry fu; without it the checker evaluates gross yielding only (D2-1).
        ...((ctx.material as { fu?: number }).fu ? { fu: (ctx.material as { fu?: number }).fu! * PA } : {}),
        ag: p.A, aw: p.Aw,
        ...(() => { const net = netSection(ctx); return net ? { an: net.Ae, uFactor: 1 } : {}; })(),
        lby: ctx.Lx ?? ctx.L, lbz: ctx.Ly ?? ctx.L,
        ...(ctx.kStrong !== undefined ? { ky: ctx.kStrong } : {}),
        ...(ctx.kWeak !== undefined ? { kz: ctx.kWeak } : {}),
        iy: p.Iy, iz: p.Iz, ry: p.ry, rz: p.rz,
        zy: p.Zy, zz: p.Zz, sy: p.Sy, sz: p.Sz,
        j: p.J, cw: p.Cw, lb: ctx.Lb,
        e: E, g: E / (2 * (1 + (ctx.material.nu ?? 0.3))),
        depth: p.h,
        compressionElements: aiscElements(p, !!(ctx.section as { profileFamily?: string }).profileFamily),
        gaps: aiscGaps(p, ctx.material.fy!, ctx.material.e),
      },
    };
  },
  at(ctx, d, data) {
    const g = data.gaps as ReturnType<typeof aiscGaps>;
    const flags: string[] = [];
    if (g.flexure && bends(d)) flags.push('otherCodes.check.aiscNoncompact');
    if (g.shear && sheared(d)) flags.push('otherCodes.check.aiscWebShear');
    const { gaps: _g, ...rest } = data;
    return { data: { ...rest, lb: lbAt(ctx, d) }, unevaluated: flags };
  },
  forces(ctx, d) {
    return { elementId: ctx.elementId, n: d.forces.n * N, my: d.forces.my * N, mz: d.forces.mz * N, vStrong: shear(d, areasOf(ctx)) };
  },
  run: (input) => checkSteelMembers(input),
  certify: { name: 'certify_steel_members', bound: (ctx, _d, _data, sb) => steelBound(ctx, sb) },
  read(r): CheckReading {
    const ratio = num(r.unityRatio);
    // The checker names its governing check "Flexure-Y F2", "Compression E3", …
    const name = String(r.governingCheck ?? '');
    const clause = /\b([A-H]\d)\b/.exec(name)?.[1];
    const kind: CheckKind = name.startsWith('Tension') ? 'tension'
      : name.startsWith('Compression') ? 'compression'
      : name.startsWith('Flexure-Y') ? 'flexureStrong'
      : name.startsWith('Flexure-Z') ? 'flexureWeak'
      : name.startsWith('Shear') ? 'shear' : 'interaction';
    return { ratio, ...gov(kind, clause), pass: ratio <= 1, unevaluated: list(r.unevaluated) };
  },
};

/**
 * hw/tw of each member being checked, from `member` — `at` runs once per demand, and computing
 * it there ran the section engine (steelProps) thousands of times per check on a large model.
 * Keyed by the member's context, which lives for one run. null: a CHS, which has no web.
 */
const ec3WebSlenderness = new WeakMap<object, number | null>();

/** EN 1993-1-1 6.3.1.2: χ from the non-dimensional slenderness and the curve's imperfection factor. */
const EC3_ALPHA: Record<string, number> = { a0: 0.13, a: 0.21, b: 0.34, c: 0.49, d: 0.76 };
export function ec3Chi(lambda: number, curve: string): number {
  if (lambda <= 0.2) return 1;
  const a = EC3_ALPHA[curve] ?? 0.76, phi = 0.5 * (1 + a * (lambda - 0.2) + lambda * lambda);
  return Math.min(1, 1 / (phi + Math.sqrt(phi * phi - lambda * lambda)));
}

/**
 * 6.3.1.4, torsional buckling of a doubly symmetric I-section (its flexural-torsional mode is the
 * torsional one): Ncr,T = (G·It + π²·E·Iw/lT²)/i0², i0² = (Iy + Iz)/A, lT the member's length (ends
 * held against twist), G = E/2,6; λ̄T = √(A·fy/Ncr,T), χT from the z-z curve (6.3.1.4(2)), γM1 = 1,0.
 * The checker reads flexural buckling only; this is the resistance it leaves out, kN, per member.
 */
const ec3TorsionalNb = new WeakMap<object, number>();

/** A tee or an angle, whose stability under bending is 6.3.4's (`ec3-general-method.ts`): its properties and χ of in-plane flexural buckling about each axis. */
const ec3General = new WeakMap<object, { p: OpenProps; chiIn: { y: number; z: number } }>();

/** 6.3.4 for a demand of a tee or an angle bent over an unbraced length; null otherwise. */
function ec3GeneralAt(ctx: MemberContext, d: StationTuple): { gm: GeneralMethod | null; p: OpenProps } | null {
  const g = ec3General.get(ctx);
  if (!g || !bentUnbraced(lbAt(ctx, d), d.forces)) return null;
  return { gm: generalMethod(ctx, g.p, g.chiIn, d.comboId), p: g.p };
}

/** A tee or an angle bent over an unbraced length the member analysis could not read. */
function ec3LtbUnchecked(ctx: MemberContext, d: StationTuple): string | null {
  const g = ec3GeneralAt(ctx, d);
  return g && !g.gm ? 'otherCodes.check.ec3LtbOpen' : null;
}

/** A flange's holds as the working writes them, in the reader's decimals. */
const holdsText = (hs: Array<number | [number, number]>) => hs.map((h) => (Array.isArray(h) ? `${decimals(h[0], 2)}–${decimals(h[1], 2)}` : decimals(h, 2))).join('; ');

/** The 6.3.4 part of a demand, with its working. */
function ec3GeneralPart(ctx: MemberContext, d: StationTuple) {
  const g = ec3GeneralAt(ctx, d);
  if (!g?.gm) return [];
  const { gm, p } = g;
  const u = utilization(ctx, p, gm.chiIn, d.forces);
  const r = (x: number, k: number) => Math.round(x * 10 ** k) / 10 ** k;
  return [{
    kind: 'lateralTorsional' as const, clause: '6.3.4', ratio: u / gm.chi,
    ...(gm.alphaCr !== null && gm.mode.points.length && gm.place.has(ctx.elementId) ? { mode: { ...gm.mode, ...gm.place.get(ctx.elementId)! } } : {}),
    steps: [
      { key: 'ec3.g.model', params: { n: gm.elements, top: holdsText(gm.holds.top), bottom: holdsText(gm.holds.bottom), orient: { key: `ec3.g.${gm.orientation}` } } },
      gm.compressed ? { key: 'ec3.g.ult', params: { chiIn: r(gm.chiIn, 3), aUlt: r(gm.alphaUlt, 3) } } : { key: 'ec3.g.ultBending', params: { aUlt: r(gm.alphaUlt, 3) } },
      gm.alphaCr === null ? { key: 'ec3.g.noBuckling', params: {} } : { key: 'ec3.g.cr', params: { aCr: r(gm.alphaCr, 3), lam: r(gm.lambda, 3), chi: r(gm.chi, 3) } },
      { key: 'ec3.g.check', params: { u: r(u, 3), chi: r(gm.chi, 3), ratio: r(u / gm.chi, 3) } },
    ],
  }];
}

/**
 * A channel, tee or angle (`ec3-open-shapes.ts`): its properties for the checker, and 6.3.1.4's
 * resistance from the least root of the flexural-torsional cubic with the z-z curve, kN. An
 * angle's flexural forces are taken over the longer buckling length; a channel's and a tee's
 * about the axis each length belongs to.
 */
function ec3OpenMember(ctx: MemberContext, p: OpenProps) {
  webAreas.set(ctx, areasFrom({ shape: p.shape, A: p.A, h: p.h, b: p.b, Aw: p.Aw, AwWeak: p.AwWeak }));
  ec3WebSlenderness.set(ctx, p.webSlenderness);
  const E = ctx.material.e * PA, G = E / 2.6, fy = ctx.material.fy! * PA;
  const lcrY = (ctx.kStrong ?? 1) * (ctx.Lx ?? ctx.L), lcrZ = (ctx.kWeak ?? 1) * (ctx.Ly ?? ctx.L);
  if (p.ltbUnchecked) {
    const sec = ctx.section as { iy?: number; iz: number };
    const chi = (I: number, lcr: number, curve: string) => ec3Chi(Math.sqrt((p.A * fy) / ((Math.PI ** 2 * E * I) / (lcr * lcr))), curve);
    ec3General.set(ctx, { p, chiIn: { y: chi(sec.iy ?? p.Iy, lcrY, p.curves.y), z: chi(sec.iz, lcrZ, p.curves.z) } });
  }
  const angle = p.shape === 'L', lcr = Math.max(lcrY, lcrZ);
  const t = p.torsion;
  const [len1, len2] = angle ? [lcr, lcr] : p.shape === 'U' ? [lcrY, lcrZ] : [lcrZ, lcrY];
  const i0sq = (t.i1 + t.i2) / p.A + t.o1 ** 2 + t.o2 ** 2;
  const nT = (G * t.It + (Math.PI ** 2 * E * t.Iw) / (ctx.L * ctx.L)) / i0sq;
  const ncr = ncrFlexuralTorsional((Math.PI ** 2 * E * t.i1) / (len1 * len1), (Math.PI ** 2 * E * t.i2) / (len2 * len2), nT, t.o1, t.o2, i0sq);
  ec3TorsionalNb.set(ctx, (ec3Chi(Math.sqrt((p.A * fy) / ncr), p.curves.z) * p.A * fy) / N);
  return {
    data: {
      elementId: ctx.elementId,
      fy, e: E, a: p.A,
      ...((ctx.material as { fu?: number }).fu ? { fu: (ctx.material as { fu?: number }).fu! * PA } : {}),
      ...(() => { const net = netSection(ctx); return net ? { aNet: net.An } : {}; })(),
      wplY: p.Wply, welY: p.Wely, wplZ: p.Wplz, welZ: p.Welz,
      iy: p.Iy, iz: p.Iz, it: p.J, iw: p.Cw,
      lcrY: angle ? lcr : lcrY, lcrZ: angle ? lcr : lcrZ, lb: p.ltbUnchecked ? 0 : ctx.Lb,
      sectionClass: `Class${p.shape === 'U' && !ctx.demands.some((d) => Math.abs(d.forces.n) > 0 && bends(d)) ? p.cls : 3}`,
      bucklingCurveY: p.curves.y, bucklingCurveZ: p.curves.z, bucklingCurveLt: p.curves.lt,
      av: p.Aw,
      ...(p.zg !== undefined ? { ltb: { zg: p.zg } } : p.ltbUnchecked ? { ltb: { generalMethod: true } } : {}),
      interaction: { hollow: false },
    },
  };
}

export const EC3: OtherCode = {
  id: 'ec3',
  family: 'steel',
  amplifiesMember: true,
  labelKey: 'otherCodes.code.ec3',
  coverageKey: 'otherCodes.coverage.ec3',
  member(ctx) {
    const bad = steelOnly(ctx);
    if (bad) return bad;
    const compressed = ctx.demands.some((d) => d.forces.n < 0);
    const open = ec3OpenProps(ctx.section, ctx.material.fy!, compressed);
    if (open) return 'skip' in open ? open : ec3OpenMember(ctx, open);
    const p = steelProps(ctx.section);
    if ('skip' in p) return p;
    const cls = ec3Class(p, ctx.material.fy!, compressed);
    // Class 4 I and RHS: the checker computes Aeff and Weff from the geometry sent below
    // (EN 1993-1-5 4.4). A Class 4 CHS is EN 1993-1-6, which it does not implement.
    if (cls === 4 && p.shape === 'CHS') return { skip: 'otherCodes.skip.ec3Class4' };
    // Rolled only when picked from a rolled catalogue family, as the CIRSOC 301 verification.
    const rolled = !!(ctx.section as { profileFamily?: string }).profileFamily;
    const curves = ec3Curves(p, rolled);
    webAreas.set(ctx, areasFrom(p));
    // The web slenderness `at` checks shear buckling against, once per member, not per demand.
    ec3WebSlenderness.set(ctx, p.shape === 'CHS' ? null : (p.shape === 'RHS' ? p.h - 3 * p.tw : p.h - 2 * p.tf) / p.tw);
    if (p.shape === 'I' && p.J > 0 && p.Cw > 0) {
      const E = ctx.material.e * PA, G = E / 2.6, fy = ctx.material.fy! * PA, lT = ctx.L;
      const ncrT = (G * p.J + (Math.PI ** 2 * E * p.Cw) / (lT * lT)) / ((p.Iy + p.Iz) / p.A);
      ec3TorsionalNb.set(ctx, (ec3Chi(Math.sqrt((p.A * fy) / ncrT), curves.z) * p.A * fy) / N);
    }
    return {
      data: {
        elementId: ctx.elementId,
        fy: ctx.material.fy! * PA, e: ctx.material.e * PA,
        a: p.A,
        ...((ctx.material as { fu?: number }).fu ? { fu: (ctx.material as { fu?: number }).fu! * PA } : {}),
        ...(() => { const net = netSection(ctx); return net ? { aNet: net.An } : {}; })(),
        wplY: p.Zy, welY: p.Sy, wplZ: p.Zz, welZ: p.Sz,
        iy: p.Iy, iz: p.Iz, it: p.J, iw: p.Cw,
        lcrY: (ctx.kStrong ?? 1) * (ctx.Lx ?? ctx.L), lcrZ: (ctx.kWeak ?? 1) * (ctx.Ly ?? ctx.L), lb: ctx.Lb,
        sectionClass: `Class${cls}`,
        bucklingCurveY: curves.y, bucklingCurveZ: curves.z, bucklingCurveLt: ec3CurveLt(p, rolled),
        av: areasFrom(p).ec3.Aw,
        // The depth the default top-flange load height of Mcr is measured from, and the plates
        // a Class 4 effective section is computed from. r = 0: the root radius is not held, and
        // the flat widths without it are the larger ones (lower ρ).
        geometry: p.shape === 'I' ? { shape: 'I', h: p.h, b: p.b, tw: p.tw, tf: p.tf, r: 0 }
          : p.shape === 'RHS' ? { shape: 'RHS', h: p.h, b: p.b, t: p.tw }
          : { shape: 'CHS', d: p.h, t: p.tw },
        // 6.3.3 with Annex B factors: Cmy, Cmz, CmLT are left to the checker's Table B.3 upper
        // bound 1,0; a hollow section is not susceptible to torsional deformations (Table B.1).
        interaction: { hollow: p.shape === 'RHS' || p.shape === 'CHS' },
      },
    };
  },
  /*
   * The checker combines axial force and bending by 6.3.3, eqs. (6.61)/(6.62) with the Annex B
   * interaction factors (it used to be a linear sum with every k = 1, unconservative where
   * Annex B gives k > 1). It does not reduce the moment resistance for shear above
   * 0,5·Vpl,Rd (6.2.8) nor check shear buckling of the web (6.2.6(6)). Those demands come back
   * incomplete.
   */
  at(ctx, d, data) {
    const flags: string[] = [];
    const fy = ctx.material.fy!;
    const vpl = ((data.av as number) * fy * 1e3) / Math.sqrt(3); // kN
    if (bends(d) && sheared(d) && !(shear(d, areasOf(ctx)?.ec3) / N <= 0.5 * vpl)) flags.push('otherCodes.check.ec3ShearBending');
    const slender = ec3WebSlenderness.get(ctx);
    // 72ε/η with η = 1,2 (steels up to S460), the lower of the two the code allows.
    if (slender != null && sheared(d) && slender > (72 * Math.sqrt(235 / fy)) / 1.2) flags.push('otherCodes.check.ec3ShearBuckling');
    const ltb = ec3LtbUnchecked(ctx, d);
    if (ltb) flags.push(ltb);
    return { data: { ...data, lb: ec3General.has(ctx) ? 0 : lbAt(ctx, d) }, unevaluated: flags };
  },
  extraParts(ctx, d) {
    const nb = ec3TorsionalNb.get(ctx);
    return [...(nb && d.forces.n < 0 ? [{ kind: 'compression' as const, clause: '6.3.1.4', ratio: -d.forces.n / nb }] : []), ...ec3GeneralPart(ctx, d)];
  },
  forces(ctx, d) {
    return { elementId: ctx.elementId, nEd: d.forces.n * N, myEd: d.forces.my * N, mzEd: d.forces.mz * N, vEd: shear(d, areasOf(ctx)?.ec3) };
  },
  run: (input) => checkEc3Members(input),
  certify: { name: 'certify_ec3_members', bound: (ctx, _d, _data, sb) => steelBound(ctx, sb, true) },
  read(r): CheckReading {
    const parts: Array<[CheckKind, string, number]> = [
      ['compression', '6.3.1', num(r.compressionRatio)], ['tension', '6.2.3', num(r.tensionRatio)],
      ['flexureStrong', '6.3.2', num(r.flexureRatioY)], ['flexureWeak', '6.2.5', num(r.flexureRatioZ)],
      ['shear', '6.2.6', num(r.shearRatio)], ['interaction', '6.3.3', num(r.interactionRatio)],
    ];
    const [kind, clause, ratio] = parts.reduce((a, b) => (b[2] > a[2] ? b : a));
    return { ratio, ...gov(kind, clause), pass: r.pass === true, unevaluated: list(r.unevaluated), parts: parts.map(([k, c, x]) => ({ kind: k, clause: c, ratio: x })) };
  },
  /*
   * 6.3.3 is the checker's, with the Annex B factors; when the checker reports it unevaluated (a
   * Cm outside [0,4; 1], say) a linear sum would not be a bound, since under compression the
   * factors reach Cmy·(1 + 0,8·NEd/(χy·NRk/γM1)) > 1, so the interaction is not a check. 6.2.8 reduces the moment
   * resistance under high shear: without it the flexural parts are not either. 6.2.6(6): the shear
   * resistance of a slender web is not the plastic one.
   */
  disables: {
    'otherCodes.check.ec3Interaction': ['interaction'],
    'otherCodes.check.ec3ShearBending': ['flexureStrong', 'flexureWeak', 'interaction'],
    'otherCodes.check.ec3ShearBuckling': ['shear'],
    'otherCodes.check.ec3LtbOpen': ['flexureStrong', 'flexureWeak', 'interaction'],
  },
};

type Traced = { demand: number; capacity: number; ratio: number | null; pass: boolean; clause: string; notEvaluated?: { key: string }; steps?: Array<{ key: string; params?: Record<string, unknown> }> };

const EC3_ROWS: Array<[string, CheckKind | 'section', string, string]> = [
  ['tension', 'tension', 'Tension', 'kN'], ['compression', 'compression', 'Compression', 'kN'],
  ['flexureY', 'flexureStrong', 'Flexure, strong axis', 'kN·m'], ['flexureZ', 'flexureWeak', 'Flexure, weak axis', 'kN·m'],
  ['shear', 'shear', 'Shear', 'kN'], ['interaction', 'interaction', 'Axial and flexure', ''], ['section', 'section', 'Axial and flexure, section', ''],
];

/** The traced EN 1993-1-1 checks of one demand as sheet rows; a check refused under load, or for a part it combines, has no ratio and is not evaluated. */
export function ec3Rows(checks: Record<string, Traced | undefined>): CheckRow[] {
  const out: CheckRow[] = [];
  for (const [key, kind, title, unit] of EC3_ROWS) {
    const c = checks[key];
    if (!c) continue;
    const refused = !!c.notEvaluated && (c.demand !== 0 || !c.pass);
    const ratio = refused || c.ratio === null || !Number.isFinite(c.ratio) ? null : c.ratio;
    out.push({
      code: 'en-1993-1-1', edition: '2005', clause: c.clause, title, titleKey: `steelSheet.check.${kind}`,
      inputs: [], ...(unit ? { demand: c.demand, capacity: c.capacity, unit } : {}),
      ratio, status: refused ? 'unsupported' : ratio === null ? 'fail' : statusOfRatio(ratio),
      ...(c.steps?.length ? { derivationMessages: c.steps as never } : {}),
    });
  }
  return out;
}

/**
 * EN 1993-1-1 for the steel sheets: the same members and forces as `EC3`, with the checker's
 * working (`ec3_trace.rs`), which also reduces the moment for shear (6.2.8), checks the section
 * under the axial force and the moments together (6.2.9) and refuses a web past 6.2.6(6) itself.
 */
export const EC3_SHEET: OtherCode = {
  ...EC3,
  at(ctx, d, data) {
    const lb = lbAt(ctx, d);
    const f = ec3MomentFactors(ctx.tuples ?? [], d.comboId, { L: ctx.Lx ?? ctx.L, Lweak: ctx.Ly ?? ctx.L, Lb: lb, ...(ctx.kStrong !== undefined ? { kStrong: ctx.kStrong } : {}), ...(ctx.kWeak !== undefined ? { kWeak: ctx.kWeak } : {}) });
    const interaction = { ...(data.interaction as object), ...(f.cmy !== undefined ? { cmy: f.cmy } : {}), ...(f.cmz !== undefined ? { cmz: f.cmz } : {}), ...(f.cmLt !== undefined ? { cmLt: f.cmLt } : {}) };
    const ltb = ec3LtbUnchecked(ctx, d);
    return {
      data: { ...data, lb: ec3General.has(ctx) ? 0 : lb, interaction, ...(f.c1 !== undefined ? { c1: f.c1, ltb: { ...(data.ltb as object | undefined), c2: f.c2 } } : {}) },
      unevaluated: ltb ? [ltb] : [],
    };
  },
  run: (input) => checkEc3Members({ ...input, trace: true }),
  read(r): CheckReading {
    const base = EC3.read(r);
    const checks = (r as { checks?: Record<string, Traced | undefined> }).checks;
    if (!checks) return base;
    const rows = ec3Rows(checks);
    const refused = rows.filter((x) => x.status === 'unsupported');
    const worst = rows.reduce<CheckRow | null>((a, x) => (x.ratio !== null && (!a || a.ratio === null || x.ratio > a.ratio) ? x : a), null);
    const ratio = worst?.ratio ?? 0;
    return {
      ...base, rows, ratio, clause: worst?.clause ?? base.clause,
      pass: refused.length === 0 && rows.every((x) => x.ratio === null || x.ratio <= 1),
      unevaluated: refused.map((x) => `${x.title} ${x.clause}`),
    };
  },
};

type Limits = Partial<Record<'flexureStrong' | 'flexureWeak', EngineMessage>>;

/** The ceiling a code puts on a compact section's strength in bending, as a modulus of each axis it reaches, and what to say of it. */
function elasticCeiling(data: Record<string, unknown>, limit: { of: number; key: string }): { momentLimit?: { y?: number; z?: number }; notes: Limits } {
  if (data.sectionClass !== 'Class1' && data.sectionClass !== 'Class2') return { notes: {} };
  const momentLimit: { y?: number; z?: number } = {}, notes: Limits = {}, mm3 = (w: number) => (w * 1e9).toFixed(0);
  for (const [axis, wpl, wel, kind] of [['y', 'wplY', 'welY', 'flexureStrong'], ['z', 'wplZ', 'welZ', 'flexureWeak']] as const) {
    const Zp = data[wpl] as number, Ze = data[wel] as number, W = limit.of * Ze;
    if (!(Zp > W)) continue;
    momentLimit[axis] = W;
    notes[kind] = msg(limit.key, { Ze: mm3(Ze), W: mm3(W), Zp: mm3(Zp) });
  }
  return { momentLimit, notes };
}

const elasticLimits = new WeakMap<MemberContext, Limits>();

/** A national code for the steel sheets: `EC3_SHEET`'s members and forces with the values and clauses of `reader`. */
const readBy = (reader: Ec3Reader): OtherCode => ({
  ...EC3_SHEET,
  coverageKey: reader.scopeKey,
  member(ctx) {
    const base = EC3_SHEET.member(ctx);
    if ('skip' in base) return base;
    const rolled = !!(ctx.section as { profileFamily?: string }).profileFamily, { m0, m1, m2 } = reader.gamma;
    const ceiling = reader.elasticLimit && elasticCeiling(base.data, reader.elasticLimit[ctx.cantilever ? 'cantilever' : 'supported']);
    if (ceiling) elasticLimits.set(ctx, ceiling.notes);
    return { ...base, data: { ...base.data, ...(ceiling?.momentLimit ? { momentLimit: ceiling.momentLimit } : {}), gammaM0: m0, gammaM1: m1, gammaM2: m2, bucklingCurveLt: reader.curveLt(base.data.bucklingCurveLt as Ec3Curve, rolled) } };
  },
  extraParts(ctx, d, data) {
    return (EC3_SHEET.extraParts?.(ctx, d, data) ?? []).map((p) => ({ ...p, clause: reader.clause(p.clause), ratio: p.ratio * reader.gamma.m1 }));
  },
  read(r, ctx): CheckReading {
    const base = EC3_SHEET.read(r), notes = reader.elasticLimit && ctx && elasticLimits.get(ctx);
    const noted = (row: CheckRow) => { const note = notes?.[String(row.titleKey).split('.').at(-1) as keyof Limits]; return note ? { ...row, derivationMessages: [...(row.derivationMessages ?? []), note] } : row; };
    return { ...base, clause: reader.clause(base.clause), ...(base.rows && { rows: readRows(base.rows, reader).map(noted) }) };
  },
});

export const IS800_SHEET: OtherCode = readBy(IS800);
export const CE_STEEL_SHEET: OtherCode = readBy(CE_A22);
export const NTC_STEEL_SHEET: OtherCode = readBy(NTC_STEEL);

