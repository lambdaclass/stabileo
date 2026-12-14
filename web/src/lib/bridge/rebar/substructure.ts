/**
 * The piers and the diaphragms from the forces the bridge's analysis gives at their members' ends:
 * the permanent cases as solved, the live load enveloped over its influence surfaces, braking and
 * uniform temperature (its range), combined by the code (`rules.ts`):
 *
 *   pier cap     flexure top and bottom with the code's least steel and crack control (class 1
 *                exposure / wk 0.3 mm), stirrups; where a load stands closer than 2·d to a column
 *                (AASHTO 5.6.3.1; EN 1992-1-1 5.3.1(3) for a deep beam) the orthogonal grid on both
 *                faces (5.6.3.6; 9.7)
 *   column       biaxial flexure with axial load and its slenderness: AASHTO 5.7.4.5 with the moment
 *                magnifier of 5.7.4.3 (k = 2.0 on both axes), 0.135·f'c/fy ≤ ρ ≤ 0.08, ties of
 *                5.10.6.3; EN 1992-1-1 5.8.9 with the nominal curvature of 5.8.8 (l0 = 2·l), 9.5.2
 *                and the ties of 9.5.3; shear in each direction; its bars developed in the cap,
 *                hooked where the cap is too shallow
 *   diaphragm    as a beam, mostly its least reinforcement
 */
import type { PartQ, PartResult } from '../analysis';
import { concreteModulus } from '../codes';
import { creepShrinkage, fcd as fcdEC } from '../ec2';
import type { BridgeSpec, RebarSpec } from '../spec';
import { barArea, barCount, barsPerMetre, biaxialRatio, columnBars, roundSpacing, type ColumnSection } from './rc';
import { biaxialEC, columnSteelLimitsEC, columnTiesEC, designMomentEC } from './ec-column';
import { barsOf, spreadCount, type Bars } from './bars';
import { combine, rcRules, type Combination, type RcRules } from './rules';
import type { RebarBar, RebarCheck, RebarElement } from './types';

const ends = (p: PartResult) => [p.ends.start, p.ends.end];

type Combine = ReturnType<typeof combine>;

interface BeamDesign { bars: RebarBar[]; checks: RebarCheck[]; notes: string[] }

interface BeamInput {
  parts: PartResult[]; b: number; h: number; length: number; fc: number; fy: number; cover: number; dia: number; stirrupDia: number; deep: boolean;
  /** The stretches whose shear the stirrups carry; a stretch standing on a column takes its load straight down. */
  shearParts?: PartResult[];
}

/** A rectangular beam b × h under the members' ends: bottom and top bars, stirrups, and the skin or the grid a deep member needs. */
function beamDesign(o: BeamInput, R: RcRules, B: Bars, at: Combine): BeamDesign {
  const { b, h, length, fc, fy, cover, dia, stirrupDia, deep } = o;
  const d = h - cover - stirrupDia / 1000 - dia / 2000;
  const worst = (q: PartQ, side: 1 | -1, c: Combination) => o.parts.reduce((m, p) => ends(p).reduce((n, e) => (side > 0 ? Math.max(n, at(e, q, 1, c)) : Math.min(n, at(e, q, -1, c))), m), 0);
  const pos = worst('My', 1, 'uls'), neg = worst('My', -1, 'uls');
  const ms = { pos: { char: worst('My', 1, 'char'), qp: worst('My', 1, 'qp') }, neg: { char: worst('My', -1, 'char'), qp: worst('My', -1, 'qp') } };
  const shear = o.shearParts ?? o.parts;
  const vOf = (side: 1 | -1) => shear.reduce((m, p) => ends(p).reduce((n, e) => (side > 0 ? Math.max(n, at(e, 'Vz', 1, 'uls')) : Math.min(n, at(e, 'Vz', -1, 'uls'))), m), 0);
  const vu = Math.max(Math.abs(vOf(1)), Math.abs(vOf(-1)));
  const checks: RebarCheck[] = [], bars: RebarBar[] = [], notes: string[] = [];
  const inside = b - 2 * cover - 2 * stirrupDia / 1000 - dia / 1000;
  const face = (mu: number, service: { char: number; qp: number }, role: 'bottom' | 'top') => {
    const f = R.flexure(mu, b, h, d, fc, fy, dia);
    let n = Number.isFinite(f.as) ? barCount(f.as, dia, 2) : barCount((0.04 * b * d) / 2, dia, 2);
    const fits = Math.floor((b - 2 * cover - 2 * stirrupDia / 1000 + Math.max(0.038, 1.5 * dia / 1000)) / (dia / 1000 + Math.max(0.038, 1.5 * dia / 1000)));
    let crack = R.crack(service, n * barArea(dia), b, d, h, fc, fy, 1);
    while (n < fits && inside / (n - 1) > crack.smax + 1e-9) crack = R.crack(service, ++n * barArea(dia), b, d, h, fc, fy, 1);
    if (n > fits) notes.push('bridge.rebar.note.twoLayers');
    const cap = R.capacity(n * barArea(dia), b, d, fc, fy);
    const key = role === 'bottom' ? 'beamBottom' : 'beamTop';
    checks.push({ key, clause: R.cite('flexure'), demand: f.target, capacity: cap, unit: 'kNm', ratio: Number.isFinite(f.as) ? Math.max(f.target / cap, f.as / (n * barArea(dia))) : Infinity });
    if (crack.stress > 0) checks.push({ key: `${key}Crack`, clause: R.cite('crack'), demand: (inside / (n - 1)) * 1000, capacity: crack.smax * 1000, unit: 'mm', ratio: inside / (n - 1) / Math.max(1e-9, crack.smax) });
    bars.push({ role: key, kind: 'continuous', dia, count: n, shape: B.hooked(length - 2 * cover, dia, [true, true], h - 2 * cover - 0.05) });
  };
  face(pos, ms.pos, 'bottom');
  face(neg, ms.neg, 'top');
  const least = Math.max(2, Math.ceil((b - 2 * cover) / 0.6) + 1);
  let pick = { dia: stirrupDia, legs: least, sh: R.stirrups(vu, b, d, h, fc, fy, least * barArea(stirrupDia)) };
  for (const sd of [stirrupDia, 16, 20].filter((x) => x >= stirrupDia)) {
    for (let legs = least; legs <= least + 4; legs += 2) {
      const sh = R.stirrups(vu, b, d, h, fc, fy, legs * barArea(sd));
      pick = { dia: sd, legs, sh };
      if (sh.s >= 0.1 || sh.crushes) break;
    }
    if (pick.sh.s >= 0.1 || pick.sh.crushes) break;
  }
  const sh = pick.sh, legs = pick.legs, sDia = pick.dia;
  const skin = R.skin(b, h, d, fc, fy, deep);
  const sGrid = deep && skin ? Math.min(skin.smax, (legs * barArea(sDia)) / (2 * skin.perMetre)) : Infinity;
  const s = roundSpacing(Math.min(sh.s, sGrid), 0.075);
  checks.push({ key: 'beamShear', clause: R.cite('shear'), demand: s * 1000, capacity: sh.s * 1000, unit: 'mm', ratio: sh.crushes ? Infinity : s / sh.s });
  const hoopW = b - 2 * cover - sDia / 1000, hoopH = h - 2 * cover - sDia / 1000;
  const count = spreadCount(length - 2 * cover, s);
  bars.push({ role: 'beamStirrup', kind: 'stirrup', dia: sDia, count, spacing: s, shape: B.hoop(hoopW, hoopH, sDia) });
  if (legs > 2) bars.push({ role: 'beamTie', kind: 'crossTie', dia: sDia, count: count * (legs - 2), spacing: s, shape: B.tie(hoopH, sDia) });
  if (deep && skin) checks.push({ key: 'strutGridV', clause: R.cite('deepGrid'), demand: s * 1000, capacity: sGrid * 1000, unit: 'mm', ratio: s / sGrid });
  if (skin) {
    const pickSkin = barsPerMetre(Math.max(skin.perMetre, 1e-6), skin.smax, [12, 16, 20, 25]);
    const rows = Math.max(1, Math.ceil((h - 2 * cover) / pickSkin.spacing) - 1);
    bars.push({ role: 'skin', kind: 'continuous', dia: pickSkin.dia, count: 2 * rows, spacing: pickSkin.spacing, shape: B.straight(length - 2 * cover, pickSkin.dia) });
    checks.push({ key: deep ? 'strutGrid' : 'skin', clause: R.cite(deep ? 'deepGrid' : 'skin'), demand: skin.perMetre * 1e6, capacity: pickSkin.provided * 1e6, unit: 'mm²', ratio: skin.perMetre / pickSkin.provided });
  }
  return { bars, checks, notes };
}

export interface Substructure { parts: readonly PartResult[]; memberLength: (id: number) => number; memberEnds?: (id: number) => [number, number] | null }

/** How far a pier's cap runs past its outermost bearing or column, m: the model's cap members stop at them. */
const CAP_END = 0.5;

/** Every pier's cap and columns. */
export function pierRebar(spec: BridgeSpec, r: RebarSpec, sub: Substructure): RebarElement[] {
  const fc = spec.deck.fcDeck, fy = spec.design.fy, R = rcRules(spec.code), B = barsOf(R, fy, fc), at = combine(spec);
  const out: RebarElement[] = [];
  spec.supports.forEach((sp, k) => {
    if (sp.kind !== 'pier') return;
    const caps = sub.parts.filter((p) => p.role === 'cap' && p.support === k);
    const cols = sub.parts.filter((p) => p.role === 'column' && p.support === k);
    if (caps.length) {
      const pier = sp.pier, length = caps.reduce((n, p) => n + sub.memberLength(p.member), 0) + 2 * CAP_END;
      const d = pier.capDepth - r.coverSub - 0.02;
      const deep = caps.some((p) => sub.memberLength(p.member) < 2 * d) || cols.length === 1;
      const tops = new Set(cols.flatMap((p) => sub.memberEnds?.(p.member) ?? []));
      const within = Math.max(pier.columnB, pier.columnH) / 2 + 1e-6;
      const onColumn = (p: PartResult) => sub.memberLength(p.member) <= within && (sub.memberEnds?.(p.member) ?? []).some((n) => tops.has(n));
      const dz = beamDesign({ parts: caps, shearParts: caps.filter((p) => !onColumn(p)), b: pier.capWidth, h: pier.capDepth, length, fc, fy, cover: r.coverSub, dia: r.capBar, stirrupDia: Math.max(12, r.tieBar), deep }, R, B, at);
      out.push({
        key: `cap:${k}`, kind: 'cap', family: 'beam', where: { support: k }, section: { b: pier.capWidth, h: pier.capDepth }, length,
        checks: dz.checks, bars: dz.bars, notes: [...new Set([...dz.notes, ...(deep ? ['bridge.rebar.note.capStm'] : []), 'bridge.rebar.note.capTorsion'])], members: caps.map((p) => p.member),
      });
    }
    cols.forEach((p, i) => out.push(columnRebar(spec, r, p, sub.memberLength(p.member), k, i, R, B, at)));
  });
  return out;
}

interface ColumnCase { pu: number; mx: number; my: number; dead: number; qpx: number; qpy: number }

function columnRebar(spec: BridgeSpec, r: RebarSpec, p: PartResult, height: number, k: number, i: number, R: RcRules, B: Bars, at: Combine): RebarElement {
  const pier = spec.supports[k]!.pier, fc = spec.deck.fcDeck, fy = spec.design.fy, dia = r.columnBar;
  const b = pier.columnB, h = pier.columnH, ag = b * h, ec = R.code === 'eurocode';
  const tieDia = ec ? Math.max(r.tieBar, Math.ceil(columnTiesEC(dia, b, h).dia)) : dia > 32 ? Math.max(12, r.tieBar) : r.tieBar;
  const cover = r.coverSub + tieDia / 1000 + dia / 2000;
  const lu = Math.max(0.5, height - pier.capDepth / 2);
  const cases: ColumnCase[] = [];
  for (const e of ends(p)) {
    const pMax = -at(e, 'N', -1, 'uls'), pMin = -at(e, 'N', 1, 'uls');
    const pDead = -(['DC1', 'DC2', 'DC3'] as const).reduce((n, c) => n + (e.dead[c]?.N ?? 0), 0) * (ec ? 1.35 : 1.25) - (e.dead.DW?.N ?? 0) * (ec ? 1.35 : 1.5);
    const mx = Math.max(Math.abs(at(e, 'My', 1, 'uls')), Math.abs(at(e, 'My', -1, 'uls')));
    const my = Math.max(Math.abs(at(e, 'Mz', 1, 'uls')), Math.abs(at(e, 'Mz', -1, 'uls')));
    const qpx = Math.max(Math.abs(at(e, 'My', 1, 'qp')), Math.abs(at(e, 'My', -1, 'qp'))), qpy = Math.max(Math.abs(at(e, 'Mz', 1, 'qp')), Math.abs(at(e, 'Mz', -1, 'qp')));
    cases.push({ pu: pMax, mx, my, dead: pDead, qpx, qpy }, { pu: pMin, mx, my, dead: pDead, qpx, qpy });
  }
  const nMax = Math.max(0, ...cases.map((c) => c.pu));
  const limits = ec ? columnSteelLimitsEC(ag, nMax, fy) : { min: Math.max(0.005, (0.135 * fc) / fy) * ag, max: 0.08 * ag };
  const ratioOf = ec ? ecColumn(b, h, lu, cover, fc, fy, cases) : aashtoColumn(b, h, lu, fc, fy, cases);
  let n = Math.max(4, Math.ceil(limits.min / barArea(dia) - 1e-9));
  let best: { sec: ColumnSection; ratio: number } | null = null;
  for (let guard = 0; guard < 80; guard++) {
    const per = Math.max(2, Math.ceil(n / 4) + 1);
    const nb = Math.max(2, Math.round((per * 2 * b) / (b + h))), nh = Math.max(2, Math.round((per * 2 * h) / (b + h)));
    const sec: ColumnSection = { b, h, nb, nh, dia, cover };
    const ratio = ratioOf(sec);
    best = { sec, ratio };
    const count = 2 * nb + 2 * nh - 4;
    if ((ratio <= 1 && count * barArea(dia) >= limits.min - 1e-12) || count * barArea(dia) > limits.max) break;
    n = count + 2;
  }
  const sec = best!.sec, count = 2 * sec.nb + 2 * sec.nh - 4, as = count * barArea(dia);
  const tieMax = ec ? columnTiesEC(dia, b, h).s : Math.min(b, h, 0.3);
  const s = roundSpacing(tieMax, 0.075);
  const checks: RebarCheck[] = [
    { key: 'columnPM', clause: R.cite('columnPM'), demand: best!.ratio, capacity: 1, unit: '', ratio: best!.ratio },
    { key: 'columnRhoMin', clause: R.cite('columnRho'), demand: (limits.min / ag) * 100, capacity: (as / ag) * 100, unit: '%', ratio: limits.min / as },
    { key: 'columnRhoMax', clause: R.cite('columnRho'), demand: (as / ag) * 100, capacity: (limits.max / ag) * 100, unit: '%', ratio: as / limits.max },
    { key: 'columnTies', clause: R.cite('columnTies'), demand: s * 1000, capacity: tieMax * 1000, unit: 'mm', ratio: s / tieMax },
  ];
  const vOf = (q: 'Vy' | 'Vz') => ends(p).reduce((v, e) => Math.max(v, Math.abs(at(e, q, 1, 'uls')), Math.abs(at(e, q, -1, 'uls'))), 0);
  const shZ = R.stirrups(vOf('Vz'), b, h - cover, h, fc, fy, 2 * barArea(tieDia)), shY = R.stirrups(vOf('Vy'), h, b - cover, b, fc, fy, 2 * barArea(tieDia));
  const sh = shZ.s <= shY.s ? shZ : shY, crushes = shZ.crushes || shY.crushes;
  const tieS = roundSpacing(Math.min(s, sh.s), 0.075);
  checks.push({ key: 'columnShear', clause: R.cite('columnShear'), demand: tieS * 1000, capacity: sh.s * 1000, unit: 'mm', ratio: crushes ? Infinity : tieS / sh.s });
  const embed = Math.max(0.1, pier.capDepth - r.coverSub - r.capBar / 1000 - 0.02);
  const ld = R.development(dia, fy, fc), ldh = R.hooked(dia, fy, fc, r.coverSub), hookUp = ld > embed;
  checks.push({ key: 'columnAnchorage', clause: R.cite(hookUp ? 'hook' : 'development'), demand: (hookUp ? ldh : ld) * 1000, capacity: embed * 1000, unit: 'mm', ratio: (hookUp ? ldh : ld) / embed });
  const foot = 12 * (dia / 1000) + 0.1;
  const hoopW = b - 2 * r.coverSub - tieDia / 1000, hoopH = h - 2 * r.coverSub - tieDia / 1000;
  const ties = Math.max(0, Math.floor((sec.nb - 2) / 2)) + Math.max(0, Math.floor((sec.nh - 2) / 2));
  const endZone = ec ? Math.min(lu / 2, Math.max(b, h)) : 0;
  const tieEnd = ec ? roundSpacing(Math.min(0.6 * tieMax, sh.s), 0.075) : tieS;
  const nTies = ec ? 2 * spreadCount(endZone, tieEnd) + Math.max(0, spreadCount(lu - 2 * endZone, tieS) - 2) : spreadCount(lu, tieS);
  if (ec) checks.push({ key: 'columnTiesEnd', clause: R.cite('columnTies'), demand: tieEnd * 1000, capacity: 0.6 * tieMax * 1000, unit: 'mm', ratio: tieEnd / (0.6 * tieMax) });
  const bars: RebarBar[] = [
    { role: 'columnLong', kind: 'column', dia, count, shape: B.columnBar(lu, embed, foot, dia, hookUp ? B.hookLeg(dia) : 0) },
    { role: 'columnTie', kind: 'hoop', dia: tieDia, count: nTies, spacing: tieS, shape: B.hoop(hoopW, hoopH, tieDia) },
  ];
  if (ties) bars.push({ role: 'columnCrossTie', kind: 'crossTie', dia: tieDia, count: nTies * ties, spacing: tieS, shape: B.tie(Math.max(hoopW, hoopH), tieDia) });
  return {
    key: `column:${k}:${i}`, kind: 'column', family: 'column', where: { support: k, index: i }, section: { b, h }, length: height,
    checks, bars, notes: ['bridge.rebar.note.columnFooting', ec ? 'bridge.rebar.note.columnSlendernessEC' : 'bridge.rebar.note.columnSlenderness'], members: [p.member],
    dots: columnBars(sec).map(([x, y]) => [x + b / 2, h / 2 - y]),
  };
}

/** AASHTO 5.7.4.3 and 5.7.4.5: the moments magnified with EI = Ec·Ig/2.5/(1 + βd), k = 2.0, then the reciprocal load method. */
function aashtoColumn(b: number, h: number, lu: number, fc: number, fy: number, cases: ColumnCase[]): (sec: ColumnSection) => number {
  const ec = concreteModulus(fc) * 1000;
  const magnify = (pu: number, dead: number, inertia: number) => {
    const bd = pu > 0 ? Math.max(0, Math.min(1, dead / pu)) : 0;
    const pe = (Math.PI ** 2 * ((ec * inertia) / 2.5 / (1 + bd))) / (2 * lu) ** 2;
    return pu > 0 && pu < 0.75 * pe ? 1 / (1 - pu / (0.75 * pe)) : pu <= 0 ? 1 : Infinity;
  };
  const ix = (b * h ** 3) / 12, iy = (h * b ** 3) / 12;
  return (sec) => Math.max(...cases.map((c) => biaxialRatio(sec, fc, fy, c.pu, c.mx * magnify(c.pu, c.dead, ix), c.my * magnify(c.pu, c.dead, iy))));
}

/**
 * EN 1992-1-1: each axis's moment with the imperfection, the least eccentricity and the nominal
 * curvature (l0 = 2·l, a cantilever from its footing), φef = φ(∞, 28 d)·M0Eqp/M0Ed (5.8.4(2)) at
 * RH 70 % with h0 the column's notional size, then (5.39).
 */
function ecColumn(b: number, h: number, lu: number, cover: number, fc: number, fy: number, cases: ColumnCase[]): (sec: ColumnSection) => number {
  const h0 = ((2 * b * h) / (2 * (b + h))) * 1000;
  const phi = creepShrinkage(fc, 70, h0, 28).phi;
  const l0 = 2 * lu;
  return (sec) => {
    const omega = (((2 * sec.nb + 2 * sec.nh - 4) * barArea(sec.dia)) * (fy / 1.15)) / (b * h * fcdEC(fc));
    return Math.max(...cases.map((c) => {
      if (c.pu <= 0) return biaxialEC(sec, fc, fy, c.pu, c.mx, c.my);
      const mx = designMomentEC(c.mx, c.pu, h, h - cover, b, lu, l0, fc, fy, phi * Math.min(1, c.qpx / Math.max(1e-9, c.mx)), omega).med;
      const my = designMomentEC(c.my, c.pu, b, b - cover, h, lu, l0, fc, fy, phi * Math.min(1, c.qpy / Math.max(1e-9, c.my)), omega).med;
      return biaxialEC(sec, fc, fy, c.pu, mx, my);
    }));
  };
}

/** Each diaphragm as a beam between its girders. */
export function diaphragmRebar(spec: BridgeSpec, r: RebarSpec, sub: Substructure, girderDepth: number): RebarElement[] {
  const d = spec.deck, fc = d.fcDeck, fy = spec.design.fy, R = rcRules(spec.code), B = barsOf(R, fy, fc), at = combine(spec);
  const h = 0.8 * girderDepth, b = d.diaphragmThickness;
  return sub.parts.filter((p) => p.role === 'diaphragm').map((p, i) => {
    const length = sub.memberLength(p.member);
    const dz = beamDesign({ parts: [p], b, h, length, fc, fy, cover: r.coverSub, dia: 16, stirrupDia: 12, deep: false }, R, B, at);
    return { key: `diaphragm:${p.span ?? 0}:${p.gap ?? 0}:${i}`, kind: 'diaphragm', family: 'beam', where: { span: p.span, line: p.gap, index: i }, section: { b, h }, length, checks: dz.checks, bars: dz.bars, notes: [...new Set(dz.notes)], members: [p.member] };
  });
}
