/**
 * The piers and the diaphragms, CIRSOC 802 / AASHTO LRFD 2012, from the forces the bridge's analysis
 * gives at their members' ends: the permanent cases as solved, the live load enveloped over its
 * influence surfaces, braking and uniform temperature (its range), combined for Strength I
 * (γDC 1.25 / 0.90, γDW 1.50 / 0.65, γLL and braking 1.75, γTU 0.50; Table 3.4.1-1) and Service I.
 *
 *   pier cap     flexure top and bottom with the least reinforcement (5.7.3.3.2) and the crack
 *                control (5.7.3.4, class 1), stirrups by the simplified procedure (5.8.3.4.1);
 *                where a load stands closer than 2·d to a column (5.6.3.1) the strut-and-tie grid
 *                of 5.6.3.6 on both faces
 *   column       biaxial flexure and axial load (5.7.4.5) with its moments magnified for
 *                slenderness (5.7.4.3, k = 2.0 on both axes), 0.135·f'c/fy ≤ ρ ≤ 0.08 (5.7.4.2),
 *                ties (5.10.6.3) with cross ties to every other bar, shear in each direction, its
 *                bars developed in the cap (5.11.2.1, hooked by 5.11.2.4 where the cap is too shallow)
 *   diaphragm    as a beam, mostly its least reinforcement
 */
import type { CaseKey } from '../generate';
import type { PartEnd, PartQ, PartResult } from '../analysis';
import { concreteModulus, temperatureRange } from '../codes';
import type { BridgeSpec, RebarSpec } from '../spec';
import {
  barArea, barCount, barsPerMetre, biaxialRatio, crackSpacing, development, flexureCapacity, flexureSteel, hookDevelopment, leastMoment, stirrupSpacing, roundSpacing,
  type ColumnSection,
} from './rc';
import { columnBar, hookLeg, hooked, hoop, spreadCount, straight, tie } from './bars';
import type { RebarBar, RebarCheck, RebarElement } from './types';

const DEAD: CaseKey[] = ['DC1', 'DC2', 'DC3'];

/** A force at a member's end under Strength I (or Service I with `service`), on the side `side` of it. */
export function factored(e: PartEnd, q: PartQ, side: 1 | -1, range: { rise: number; fall: number }, service = false): number {
  const v = (k: CaseKey) => e.dead[k]?.[q] ?? 0;
  const dc = DEAD.reduce((n, k) => n + v(k), 0), dw = v('DW'), ps = v('PS') + v('PSLT');
  const env = e.ll[q] ?? { max: 0, min: 0 };
  const ll = side > 0 ? Math.max(0, env.max) : Math.min(0, env.min);
  const br = side * Math.abs(v('BR'));
  const t = v('TU'), tu = side * Math.max(side * t * range.rise, -side * t * range.fall);
  if (service) return dc + dw + ps + ll + br + tu;
  return (dc * side > 0 ? 1.25 : 0.9) * dc + (dw * side > 0 ? 1.5 : 0.65) * dw + ps + 1.75 * ll + 1.75 * br + 0.5 * tu;
}

const ends = (p: PartResult) => [p.ends.start, p.ends.end];

interface BeamDesign { bars: RebarBar[]; checks: RebarCheck[]; notes: string[] }

/** A rectangular beam b × h under the members' ends: bottom and top bars, stirrups, and the skin a deep member needs. */
function beamDesign(parts: PartResult[], b: number, h: number, length: number, fc: number, fy: number, cover: number, dia: number, stirrupDia: number, range: { rise: number; fall: number }, deep: boolean): BeamDesign {
  const d = h - cover - stirrupDia / 1000 - dia / 2000;
  let pos = 0, neg = 0, vu = 0, msPos = 0, msNeg = 0;
  for (const p of parts) for (const e of ends(p)) {
    pos = Math.max(pos, factored(e, 'My', 1, range)); neg = Math.min(neg, factored(e, 'My', -1, range));
    msPos = Math.max(msPos, factored(e, 'My', 1, range, true)); msNeg = Math.min(msNeg, factored(e, 'My', -1, range, true));
    vu = Math.max(vu, Math.abs(factored(e, 'Vz', 1, range)), Math.abs(factored(e, 'Vz', -1, range)));
  }
  const checks: RebarCheck[] = [], bars: RebarBar[] = [], notes: string[] = [];
  const inside = b - 2 * cover - 2 * stirrupDia / 1000 - dia / 1000;
  const face = (mu: number, ms: number, role: 'bottom' | 'top') => {
    const target = leastMoment(Math.abs(mu), b, h, fc);
    const as = flexureSteel(target, b, d, fc, fy);
    let n = Number.isFinite(as) ? barCount(as, dia, 2) : barCount((0.04 * b * d) / 2, dia, 2);
    const fits = Math.floor((b - 2 * cover - 2 * stirrupDia / 1000 + Math.max(0.038, 1.5 * dia / 1000)) / (dia / 1000 + Math.max(0.038, 1.5 * dia / 1000)));
    let crack = crackSpacing(Math.abs(ms), n * barArea(dia), b, d, h, fc, 1);
    while (n < fits && inside / (n - 1) > crack.smax + 1e-9) crack = crackSpacing(Math.abs(ms), ++n * barArea(dia), b, d, h, fc, 1);
    if (n > fits) notes.push('bridge.rebar.note.twoLayers');
    const cap = flexureCapacity(n * barArea(dia), b, d, fc, fy);
    const key = role === 'bottom' ? 'beamBottom' : 'beamTop';
    checks.push({ key, clause: '5.7.3.2, 5.7.3.3.2', demand: target, capacity: cap, unit: 'kNm', ratio: Number.isFinite(as) ? target / cap : Infinity });
    if (crack.fss > 0) checks.push({ key: `${key}Crack`, clause: '5.7.3.4', demand: (inside / (n - 1)) * 1000, capacity: crack.smax * 1000, unit: 'mm', ratio: inside / (n - 1) / Math.max(1e-9, crack.smax) });
    bars.push({ role: key, kind: 'continuous', dia, count: n, shape: hooked(length - 2 * cover, dia, [true, true], fy, fc, h - 2 * cover - 0.05) });
  };
  face(pos, msPos, 'bottom');
  face(neg, msNeg, 'top');
  const least = Math.max(2, Math.ceil((b - 2 * cover) / 0.6) + 1);
  let pick = { dia: stirrupDia, legs: least, sh: stirrupSpacing(vu, b, 0.9 * d, fc, fy, least * barArea(stirrupDia)) };
  for (const dia of [stirrupDia, 16, 20].filter((x) => x >= stirrupDia)) {
    for (let legs = least; legs <= least + 4; legs += 2) {
      const sh = stirrupSpacing(vu, b, 0.9 * d, fc, fy, legs * barArea(dia));
      pick = { dia, legs, sh };
      if (sh.s >= 0.1 || sh.crushes) break;
    }
    if (pick.sh.s >= 0.1 || pick.sh.crushes) break;
  }
  const sh = pick.sh, legs = pick.legs, sDia = pick.dia;
  const sGrid = deep ? (legs * barArea(sDia)) / (0.003 * b) : Infinity;
  const s = roundSpacing(Math.min(sh.s, 0.3, sGrid), 0.075);
  checks.push({ key: 'beamShear', clause: '5.8.3.4.1, 5.8.2.5, 5.8.2.7', demand: s * 1000, capacity: Math.min(sh.s, 0.3) * 1000, unit: 'mm', ratio: sh.crushes ? Infinity : s / Math.min(sh.s, 0.3) });
  const hoopW = b - 2 * cover - sDia / 1000, hoopH = h - 2 * cover - sDia / 1000;
  const count = spreadCount(length - 2 * cover, s);
  bars.push({ role: 'beamStirrup', kind: 'stirrup', dia: sDia, count, spacing: s, shape: hoop(hoopW, hoopH, sDia) });
  if (legs > 2) bars.push({ role: 'beamTie', kind: 'crossTie', dia: sDia, count: count * (legs - 2), spacing: s, shape: tie(hoopH, sDia) });
  if (deep) {
    checks.push({ key: 'strutGridV', clause: '5.6.3.6', demand: s * 1000, capacity: sGrid * 1000, unit: 'mm', ratio: s / sGrid });
  }
  if (deep || h > 0.9) {
    const perMetre = deep ? 0.0015 * b : Math.max(0, 0.001 * (d * 1000 - 760)) * 1e-3;
    const pickSkin = barsPerMetre(Math.max(perMetre, 1e-6), deep ? Math.min(d / 4, 0.3) : Math.min(d / 6, 0.3), [12, 16, 20, 25]);
    const rows = Math.max(1, Math.ceil((h - 2 * cover) / pickSkin.spacing) - 1);
    bars.push({ role: 'skin', kind: 'continuous', dia: pickSkin.dia, count: 2 * rows, spacing: pickSkin.spacing, shape: straight(length - 2 * cover, pickSkin.dia, fy, fc) });
    checks.push({ key: deep ? 'strutGrid' : 'skin', clause: deep ? '5.6.3.6' : '5.7.3.4', demand: perMetre * 1e6, capacity: pickSkin.provided * 1e6, unit: 'mm²', ratio: perMetre / pickSkin.provided });
  }
  return { bars, checks, notes };
}

export interface Substructure { parts: readonly PartResult[]; memberLength: (id: number) => number }

/** Every pier's cap and columns. */
export function pierRebar(spec: BridgeSpec, r: RebarSpec, sub: Substructure): RebarElement[] {
  const fc = spec.deck.fcDeck, fy = spec.design.fy, range = temperatureRange(spec.loads.climate, spec.loads.setTemp);
  const out: RebarElement[] = [];
  spec.supports.forEach((sp, k) => {
    if (sp.kind !== 'pier') return;
    const caps = sub.parts.filter((p) => p.role === 'cap' && p.support === k);
    const cols = sub.parts.filter((p) => p.role === 'column' && p.support === k);
    if (caps.length) {
      const pier = sp.pier, length = caps.reduce((n, p) => n + sub.memberLength(p.member), 0) + 1;
      const d = pier.capDepth - r.coverSub - 0.02;
      const deep = caps.some((p) => sub.memberLength(p.member) < 2 * d) || cols.length === 1;
      const dz = beamDesign(caps, pier.capWidth, pier.capDepth, length, fc, fy, r.coverSub, r.capBar, Math.max(12, r.tieBar), range, deep);
      out.push({
        key: `cap:${k}`, kind: 'cap', family: 'beam', where: { support: k }, section: { b: pier.capWidth, h: pier.capDepth }, length,
        checks: dz.checks, bars: dz.bars, notes: [...new Set([...dz.notes, ...(deep ? ['bridge.rebar.note.capStm'] : []), 'bridge.rebar.note.capTorsion'])], members: caps.map((p) => p.member),
      });
    }
    cols.forEach((p, i) => out.push(columnRebar(spec, r, p, sub.memberLength(p.member), k, i, range)));
  });
  return out;
}

function columnRebar(spec: BridgeSpec, r: RebarSpec, p: PartResult, height: number, k: number, i: number, range: { rise: number; fall: number }): RebarElement {
  const pier = spec.supports[k]!.pier, fc = spec.deck.fcDeck, fy = spec.design.fy, dia = r.columnBar;
  const b = pier.columnB, h = pier.columnH, ag = b * h;
  const tieDia = dia > 32 ? Math.max(12, r.tieBar) : r.tieBar;
  const cover = r.coverSub + tieDia / 1000 + dia / 2000;
  const ec = concreteModulus(fc) * 1000, lu = Math.max(0.5, height - pier.capDepth / 2);
  const cases: Array<{ pu: number; mx: number; my: number; dead: number }> = [];
  for (const e of ends(p)) {
    const pMax = -factored(e, 'N', -1, range), pMin = -factored(e, 'N', 1, range);
    const pDead = -(DEAD.reduce((n, c) => n + (e.dead[c]?.N ?? 0), 0) * 1.25 + (e.dead.DW?.N ?? 0) * 1.5);
    const mx = Math.max(Math.abs(factored(e, 'My', 1, range)), Math.abs(factored(e, 'My', -1, range)));
    const my = Math.max(Math.abs(factored(e, 'Mz', 1, range)), Math.abs(factored(e, 'Mz', -1, range)));
    cases.push({ pu: pMax, mx, my, dead: pDead }, { pu: pMin, mx, my, dead: pDead });
  }
  const magnify = (pu: number, dead: number, inertia: number) => {
    const bd = pu > 0 ? Math.max(0, Math.min(1, dead / pu)) : 0;
    const ei = (ec * inertia) / 2.5 / (1 + bd);
    const pe = (Math.PI ** 2 * ei) / (2 * lu) ** 2;
    return pu > 0 && pu < 0.75 * pe ? 1 / (1 - pu / (0.75 * pe)) : pu <= 0 ? 1 : Infinity;
  };
  const ix = (b * h ** 3) / 12, iy = (h * b ** 3) / 12;
  const rhoMin = Math.max(0.01 * 0.5, (0.135 * fc) / fy);
  let n = Math.max(4, Math.ceil((rhoMin * ag) / barArea(dia) - 1e-9));
  let best: { sec: ColumnSection; ratio: number; at: (typeof cases)[number] } | null = null;
  for (let guard = 0; guard < 80; guard++) {
    const per = Math.max(2, Math.ceil(n / 4) + 1);
    const nb = Math.max(2, Math.round((per * 2 * b) / (b + h) / 1)), nh = Math.max(2, Math.round((per * 2 * h) / (b + h)));
    const sec: ColumnSection = { b, h, nb, nh, dia, cover };
    let worst = 0, at = cases[0]!;
    for (const c of cases) {
      const ratio = biaxialRatio(sec, fc, fy, c.pu, c.mx * magnify(c.pu, c.dead, ix), c.my * magnify(c.pu, c.dead, iy));
      if (ratio > worst) { worst = ratio; at = c; }
    }
    best = { sec, ratio: worst, at };
    const count = 2 * nb + 2 * nh - 4;
    if (worst <= 1 || (count * barArea(dia)) / ag > 0.04) break;
    n = count + 2;
  }
  const sec = best!.sec, count = 2 * sec.nb + 2 * sec.nh - 4, rho = (count * barArea(dia)) / ag;
  const s = roundSpacing(Math.min(b, h, 0.3), 0.075);
  const checks: RebarCheck[] = [
    { key: 'columnPM', clause: '5.7.4.5, 5.7.4.3', demand: best!.ratio, capacity: 1, unit: '', ratio: best!.ratio },
    { key: 'columnRhoMin', clause: '5.7.4.2', demand: rhoMin * 100, capacity: rho * 100, unit: '%', ratio: rhoMin / rho },
    { key: 'columnRhoMax', clause: '5.7.4.2', demand: rho * 100, capacity: 8, unit: '%', ratio: rho / 0.08 },
    { key: 'columnTies', clause: '5.10.6.3', demand: s * 1000, capacity: Math.min(b, h, 0.3) * 1000, unit: 'mm', ratio: s / Math.min(b, h, 0.3) },
  ];
  const vOf = (q: 'Vy' | 'Vz') => ends(p).reduce((v, e) => Math.max(v, Math.abs(factored(e, q, 1, range)), Math.abs(factored(e, q, -1, range))), 0);
  const shZ = stirrupSpacing(vOf('Vz'), b, 0.72 * h, fc, fy, 2 * barArea(tieDia)), shY = stirrupSpacing(vOf('Vy'), h, 0.72 * b, fc, fy, 2 * barArea(tieDia));
  const sh = shZ.s <= shY.s ? shZ : shY, crushes = shZ.crushes || shY.crushes;
  const tieS = roundSpacing(Math.min(s, sh.s), 0.075);
  checks.push({ key: 'columnShear', clause: '5.8.3.4.1', demand: tieS * 1000, capacity: sh.s * 1000, unit: 'mm', ratio: crushes ? Infinity : tieS / sh.s });
  const embed = Math.max(0.1, pier.capDepth - r.coverSub - r.capBar / 1000 - 0.02);
  const ld = development(dia, fy, fc), ldh = hookDevelopment(dia, fy, fc), hookUp = ld > embed;
  checks.push({ key: 'columnAnchorage', clause: hookUp ? '5.11.2.4.1' : '5.11.2.1.1', demand: (hookUp ? ldh : ld) * 1000, capacity: embed * 1000, unit: 'mm', ratio: (hookUp ? ldh : ld) / embed });
  const foot = 12 * (dia / 1000) + 0.1;
  const hoopW = b - 2 * r.coverSub - tieDia / 1000, hoopH = h - 2 * r.coverSub - tieDia / 1000;
  const ties = Math.max(0, Math.floor((sec.nb - 2) / 2)) + Math.max(0, Math.floor((sec.nh - 2) / 2));
  const nTies = spreadCount(lu, tieS);
  const bars: RebarBar[] = [
    { role: 'columnLong', kind: 'column', dia, count, shape: columnBar(lu, embed, foot, dia, fy, fc, hookUp ? hookLeg(dia) : 0) },
    { role: 'columnTie', kind: 'hoop', dia: tieDia, count: nTies, spacing: tieS, shape: hoop(hoopW, hoopH, tieDia) },
  ];
  if (ties) bars.push({ role: 'columnCrossTie', kind: 'crossTie', dia: tieDia, count: nTies * ties, spacing: tieS, shape: tie(Math.max(hoopW, hoopH), tieDia) });
  return {
    key: `column:${k}:${i}`, kind: 'column', family: 'column', where: { support: k, index: i }, section: { b, h }, length: height,
    checks, bars, notes: ['bridge.rebar.note.columnFooting', 'bridge.rebar.note.columnSlenderness'], members: [p.member],
  };
}

/** Each diaphragm as a beam between its girders. */
export function diaphragmRebar(spec: BridgeSpec, r: RebarSpec, sub: Substructure, girderDepth: number): RebarElement[] {
  const d = spec.deck, fc = d.fcDeck, fy = spec.design.fy, range = temperatureRange(spec.loads.climate, spec.loads.setTemp);
  const h = 0.8 * girderDepth, b = d.diaphragmThickness;
  return sub.parts.filter((p) => p.role === 'diaphragm').map((p, i) => {
    const length = sub.memberLength(p.member);
    const dz = beamDesign([p], b, h, length, fc, fy, r.coverSub, 16, 12, range, false);
    return { key: `diaphragm:${p.span ?? 0}:${p.gap ?? 0}:${i}`, kind: 'diaphragm', family: 'beam', where: { span: p.span, line: p.gap, index: i }, section: { b, h }, length, checks: dz.checks, bars: dz.bars, notes: [...new Set(dz.notes)], members: [p.member] };
  });
}
