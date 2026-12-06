/**
 * The checks of a slab or box deck line, EN 1992-1-1:2004 and EN 1992-2:2005 with the recommended
 * values, from the analysis (LM1 characteristic and frequent; the tendons in the model):
 *
 *   post-tensioned   at stressing 0.6·fck(t) (5.10.2.2(5), fck(t) = 0.8·fck) and tension against
 *                    fctm(t) (7.1(2)); 0.45·fck quasi-permanent (7.2(3)), 0.6·fck characteristic
 *                    (EN 1992-2 7.2(102)); Table 7.101N at the fibre each region precompresses:
 *                    decompression under the frequent combination for XD/XS, under the
 *                    quasi-permanent with the frequent within fctm for XC; flexure by strain
 *                    compatibility with the bonded tendons (fpd = 0.9·fpk/1.15 on a horizontal
 *                    branch, prestrained by the force after losses) and the bars, the secondary
 *                    moment at γP 1.0 (5.10.8); shear by 6.2.2 (6.2a, σcp = P/A) without stirrups in
 *                    a slab and with them in a box's webs (6.2.3), the tendons' Vtd added (6.2.1(1))
 *   reinforced       MRd of the bars at the Rebar step's covers (6.1) and shear by 6.2.2 or 6.2.3
 *
 * The tendons' losses are those `tendons.ts` gives (friction μ·α + k·x, wedge set, elastic
 * shortening and the long-term loss stated). Tension positive; kN, kN·m, MPa.
 */
import type { LineResult, Resp, StationResult } from './analysis';
import { LIVE_LOAD } from './codes';
import { fctm, nu1 } from './ec2';
import { boxProps, rectProps } from './girders';
import type { CheckKey, CheckRow, GirderCheck, StationCheck } from './checks';
import { deckBarDepths, forcesAlong, shearSection } from './checks-deck';
import { deckCentroid, deckDepth, type BridgeSpec } from './spec';
import { tendonArea, tendonHeight } from './tendons';

const GC = 1.5, GS = 1.15, ECU = 0.0035, EP = 195000;
const ALL = ['DC1', 'DC2', 'DC3', 'DW', 'PS', 'PSLT'] as const;
const sum = (st: StationResult, r: Resp, keys: readonly (typeof ALL[number])[]) => keys.reduce((n, k) => n + (st.dead[k]?.[r] ?? 0), 0);
const env = (st: StationResult, r: Resp) => st.ll[r] ?? { max: 0, min: 0 };

function rowsOf() {
  const rows: CheckRow[] = [];
  const worst = (key: CheckKey, demand: number, capacity: number, s: number, unit: CheckRow['unit']) => {
    const ratio = capacity === 0 ? (demand <= 1e-9 ? 0 : Infinity) : demand / capacity;
    const prev = rows.find((r) => r.key === key);
    if (!prev) rows.push({ key, demand, capacity, ratio, s, unit });
    else if (ratio > prev.ratio) Object.assign(prev, { demand, capacity, ratio, s });
  };
  return { rows, worst };
}

const f = LIVE_LOAD.eurocode.factors.strengthI;
const factor = (dc: number, dw: number, side: 1 | -1) => (dc * side > 0 ? f.dcMax : f.dcMin) * dc + (dw * side > 0 ? f.dwMax : f.dwMin) * dw;

/** VRd of a section of web `bw` and depth `d` with σcp and ρl, kN: VRd,c (6.2a) alone, or with stirrups `av` at `s` the variable strut of 6.2.3 (VRd,c where it is larger), plus Vtd. */
function shearRd(fck: number, fyk: number, bw: number, d: number, rhoL: number, scp: number, ved: number, vtd: number, stirrups: { av: number; s: number } | null): { vr: number; cot: number } {
  const fcd = (0.85 * fck) / GC, z = 0.9 * d, sc = Math.min(Math.max(0, scp), 0.2 * fcd);
  const k = Math.min(2, 1 + Math.sqrt(200 / (d * 1000)));
  const vrdc = Math.max((0.18 / GC) * k * (100 * Math.min(0.02, rhoL) * fck) ** (1 / 3) + 0.15 * sc, 0.035 * k ** 1.5 * Math.sqrt(fck) + 0.15 * sc) * bw * d;
  if (!stirrups) return { vr: (vrdc + vtd) * 1000, cot: 1 };
  const acw = sc <= 0 ? 1 : sc <= 0.25 * fcd ? 1 + sc / fcd : sc <= 0.5 * fcd ? 1.25 : 2.5 * (1 - sc / fcd);
  const vmax = (cot: number) => (acw * bw * z * nu1(fck) * fcd) / (cot + 1 / cot);
  const need = Math.max(0, ved / 1000 - vtd);
  let cot = 2.5;
  while (cot > 1 && vmax(cot) < need) cot -= 0.05;
  cot = Math.max(1, cot);
  const vrds = (stirrups.av / stirrups.s) * z * (fyk / GS) * cot;
  return { vr: (Math.max(vrdc, Math.min(vrds, vmax(cot))) + vtd) * 1000, cot };
}

/** MRd with bonded tendons `ap` at `dp` (prestrained to `fpe`) and bars `as` at `ds`, the block in a flange `b` wide and `hf` deep over a web `bw`, kN·m. */
function strengthEC(fck: number, fpk: number, fyk: number, ap: number, dp: number, fpe: number, as: number, ds: number, b: number, hf: number, bw: number, h: number): number {
  if (ap <= 0 && as <= 0) return 0;
  const fcd = (0.85 * fck) / GC, fpd = (0.9 * fpk) / GS, fyd = fyk / GS;
  const at = (x: number) => {
    const a = Math.min(h, 0.8 * x);
    const c = fcd * (b * Math.min(a, hf) + (a > hf ? bw * (a - hf) : 0));
    const tp = ap > 0 && dp > 0 ? ap * Math.max(0, Math.min(fpd, EP * (fpe / EP + (ECU * (dp - x)) / x))) : 0;
    const ts = as * Math.max(-fyd, Math.min(fyd, 200000 * (ECU * (ds - x)) / x));
    return { a, c, t: tp + ts, tp, ts };
  };
  let lo = 1e-4, hi = h;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (at(m).c > at(m).t) hi = m; else lo = m; }
  const r = at((lo + hi) / 2);
  const a1 = Math.min(r.a, hf), a2 = Math.max(0, r.a - hf);
  const yc = (b * a1 * (a1 / 2) + bw * a2 * (hf + a2 / 2)) / Math.max(1e-12, b * a1 + bw * a2);
  return Math.max(0, r.tp * (dp - yc) + r.ts * (ds - yc)) * 1000;
}

export function checkLineEC(spec: BridgeSpec, line: LineResult, li: number): GirderCheck {
  const d = spec.deck, t = spec.tendons, box = d.type === 'box';
  const fck = d.fcDeck, fci = 0.8 * fck, fy = spec.design.fy;
  const g = box ? boxProps({ ...d.box, top: d.width }) : rectProps(line.width, d.slab);
  const share = box ? 1 : line.width / d.width;
  const depth = deckBarDepths(spec);
  const yc = deckCentroid(d), h = deckDepth(d);
  const aps = tendonArea(t) * share;
  const P = forcesAlong(spec, line, share, box ? g : rectProps(d.width, d.slab));
  const severe = spec.prestress.corrosion === 'severe';
  const lim = { transferComp: -0.6 * fci, transferTension: fctm(fci), perm: -0.45 * fck, total: -0.6 * fck, deck: -0.6 * fck, tension: severe ? 0 : fctm(fck) };
  const { rows, worst } = rowsOf();
  const ds = spec.design;
  const av = (ds.stirrupLegs * Math.PI * (ds.stirrupBar / 1000) ** 2) / 4;
  const bv = box ? 2 * d.box.tWeb : line.width;
  const asBottom = ds.slabSteelBottom * 1e-4 * (box ? d.box.bottom : line.width), asTop = ds.slabSteelTop * 1e-4 * (box ? d.width : line.width);
  const stations: StationCheck[] = line.stations.map((st, i) => {
    const yt = tendonHeight(t.profile, st.s), e = yc - yt;
    const tr = { top: sum(st, 'st', ['DC1', 'PS']), bot: sum(st, 'sb', ['DC1', 'PS']) };
    const perm = { top: sum(st, 'st', ALL), bot: sum(st, 'sb', ALL) };
    const total = {
      topMin: perm.top + Math.min(0, env(st, 'st').min), botMin: perm.bot + Math.min(0, env(st, 'sb').min),
      botMax: perm.bot + Math.max(0, env(st, 'sb').max), deckMin: perm.top + Math.min(0, env(st, 'st').min),
    };
    const freqBot = perm.bot + Math.max(0, env(st, 'sb').freqMax ?? env(st, 'sb').max), freqTop = perm.top + Math.max(0, env(st, 'st').freqMax ?? env(st, 'st').max);
    const below = yt < yc;
    const frequent = below ? freqBot : freqTop, quasi = below ? perm.bot : perm.top;
    worst('transferComp', Math.min(tr.top, tr.bot), lim.transferComp, st.s, 'MPa');
    worst('transferTension', Math.max(tr.top, tr.bot, 0), lim.transferTension, st.s, 'MPa');
    worst('servicePerm', Math.min(perm.top, perm.bot), lim.perm, st.s, 'MPa');
    worst('serviceTotal', Math.min(total.topMin, total.botMin), lim.total, st.s, 'MPa');
    if (severe) worst('decompression', Math.max(frequent, 0), 0, st.s, 'MPa');
    else {
      worst('decompression', Math.max(quasi, 0), 0, st.s, 'MPa');
      worst('crackFrequent', Math.max(frequent, 0), lim.tension, st.s, 'MPa');
    }
    const fpe = aps > 0 ? P.final[i]! / 1000 / aps : 0;
    const m2 = sum(st, 'm', ['PS', 'PSLT']) + P.final[i]! * e;
    const dcM = sum(st, 'm', ['DC1', 'DC2', 'DC3']), dwM = sum(st, 'm', ['DW']);
    const mu = { pos: factor(dcM, dwM, 1) + m2 + f.ll * Math.max(0, env(st, 'm').max), neg: factor(dcM, dwM, -1) + m2 + f.ll * Math.min(0, env(st, 'm').min) };
    const mrPos = box ? strengthEC(fck, t.fpu, fy, aps, h - yt, fpe, asBottom, depth.bottom, d.width, d.box.tTop, bv, h) : strengthEC(fck, t.fpu, fy, aps, h - yt, fpe, asBottom, depth.bottom, line.width, h, line.width, h);
    const mrNeg = box ? strengthEC(fck, t.fpu, fy, aps, yt, fpe, asTop, depth.top, d.box.bottom, d.box.tBottom, bv, h) : strengthEC(fck, t.fpu, fy, aps, yt, fpe, asTop, depth.top, line.width, h, line.width, h);
    if (mu.pos > 0) worst('flexure', mu.pos, mrPos, st.s, 'kNm');
    if (mu.neg < 0) worst('flexureNeg', -mu.neg, mrNeg, st.s, 'kNm');
    const dp = Math.max(h - yt, yt);
    const at = shearSection(line, i, dp);
    const vdc = at((s) => sum(s, 'v', ['DC1', 'DC2', 'DC3'])), vdw = at((s) => sum(s, 'v', ['DW']));
    const vu = Math.max(Math.abs(factor(vdc, vdw, 1) + f.ll * at((s) => env(s, 'v').max)), Math.abs(factor(vdc, vdw, -1) + f.ll * at((s) => env(s, 'v').min)));
    const side = st.x === 1 ? -1 : 1;
    const slope = Math.abs(tendonHeight(t.profile, st.s + side * 0.1) - tendonHeight(t.profile, st.s)) / 0.1;
    const vtd = (P.final[i]! / 1000) * Math.sin(Math.atan(slope));
    const sh = shearRd(fck, fy, bv, dp, (aps + (below ? asBottom : asTop)) / (bv * dp), P.final[i]! / 1000 / g.a, vu, vtd, box ? { av, s: ds.stirrupSpacing } : null);
    worst('shear', vu, sh.vr, st.s, 'kN');
    if (box) {
      worst('minStirrups', ((0.08 * Math.sqrt(fck)) / fy) * ds.stirrupSpacing * bv * 1e6, av * 1e6, st.s, 'mm²');
      worst('stirrupSpacing', ds.stirrupSpacing * 1000, 0.75 * dp * 1000, st.s, 'mm');
    }
    return { s: st.s, x: st.s, pe: P.final[i]!, e, transfer: tr, perm, total, serviceIII: frequent, mu, mr: { pos: mrPos, neg: mrNeg }, vu, vr: sh.vr };
  });
  const length = (line.stations.at(-1)?.s ?? 0) - (line.stations[0]?.s ?? 0);
  return { code: 'eurocode', kind: line.kind, prestressed: true, line: li, span: -1, t: line.t, length, losses: null, camber: null, stations, rows, limits: lim, rating: null };
}

export function checkReinforcedLineEC(spec: BridgeSpec, line: LineResult, li: number): GirderCheck {
  const d = spec.deck, box = d.type === 'box', ds = spec.design, fck = d.fcDeck, fy = ds.fy;
  const h = deckDepth(d), depth = deckBarDepths(spec), dd = Math.min(depth.top, depth.bottom);
  const bot = ds.slabSteelBottom * 1e-4 * (box ? d.box.bottom : line.width), top = ds.slabSteelTop * 1e-4 * (box ? d.width : line.width);
  const mrPos = strengthEC(fck, 1860, fy, 0, 0, 0, bot, depth.bottom, box ? d.width : line.width, box ? d.box.tTop : h, box ? 2 * d.box.tWeb : line.width, h);
  const mrNeg = strengthEC(fck, 1860, fy, 0, 0, 0, top, depth.top, box ? d.box.bottom : line.width, box ? d.box.tBottom : h, box ? 2 * d.box.tWeb : line.width, h);
  const bv = box ? 2 * d.box.tWeb : line.width;
  const av = (ds.stirrupLegs * Math.PI * (ds.stirrupBar / 1000) ** 2) / 4;
  const { rows, worst } = rowsOf();
  const zero = { top: 0, bot: 0 };
  const stations: StationCheck[] = line.stations.map((st, i) => {
    const dcM = sum(st, 'm', ['DC1', 'DC2', 'DC3']), dwM = sum(st, 'm', ['DW']);
    const mu = { pos: factor(dcM, dwM, 1) + f.ll * Math.max(0, env(st, 'm').max), neg: factor(dcM, dwM, -1) + f.ll * Math.min(0, env(st, 'm').min) };
    if (mu.pos > 0) worst('flexure', mu.pos, mrPos, st.s, 'kNm');
    if (mu.neg < 0) worst('flexureNeg', -mu.neg, mrNeg, st.s, 'kNm');
    const at = shearSection(line, i, dd);
    const vdc = at((x) => sum(x, 'v', ['DC1', 'DC2', 'DC3'])), vdw = at((x) => sum(x, 'v', ['DW']));
    const vu = Math.max(Math.abs(factor(vdc, vdw, 1) + f.ll * at((x) => env(x, 'v').max)), Math.abs(factor(vdc, vdw, -1) + f.ll * at((x) => env(x, 'v').min)));
    const sh = shearRd(fck, fy, bv, dd, Math.min(bot, top) / (bv * dd), 0, vu, 0, box ? { av, s: ds.stirrupSpacing } : null);
    worst('shear', vu, sh.vr, st.s, 'kN');
    if (box) {
      worst('minStirrups', ((0.08 * Math.sqrt(fck)) / fy) * ds.stirrupSpacing * bv * 1e6, av * 1e6, st.s, 'mm²');
      worst('stirrupSpacing', ds.stirrupSpacing * 1000, 0.75 * dd * 1000, st.s, 'mm');
    }
    return { s: st.s, x: st.s, pe: 0, e: 0, transfer: zero, perm: zero, total: { topMin: 0, botMin: 0, botMax: 0, deckMin: 0 }, serviceIII: 0, mu, mr: { pos: mrPos, neg: mrNeg }, vu, vr: sh.vr };
  });
  const length = (line.stations.at(-1)?.s ?? 0) - (line.stations[0]?.s ?? 0);
  return { code: 'eurocode', kind: line.kind, prestressed: false, line: li, span: -1, t: line.t, length, losses: null, camber: null, stations, rows, limits: { transferComp: 0, transferTension: 0, perm: 0, total: 0, deck: 0, tension: 0 }, rating: null };
}
