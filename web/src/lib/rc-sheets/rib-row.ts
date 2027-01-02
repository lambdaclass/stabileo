import { barArea, roundDown } from './bars';
import type { SlabRow } from './slab-row';
import type { Fmt } from './format';
import { ribRules, ribSteel, type RibShape } from './rib-codes';
import type { RibDemand } from './rib-demands';
import { stairRules } from './stair-codes';
import { check, governingRatio, missingForceCheck, ratioOf, type CheckLine, type RowStatus, type SheetCode, type StepGroup } from './types';

/** The bars of every rib of a way: bottom bars and top bars over its supports, each a count and a diameter (mm); stirrups where the shear asks; the topping's mesh, given with the slab's first way. */
export interface RibAdopted {
  bottom: { count: number; dia: number };
  top: { count: number; dia: number };
  stirrups?: { dia: number; spacing: number; legs: 1 | 2 };
  topping?: { dia: number; spacing: number };
  /** Top mesh over the solid heads round the columns. */
  heads?: { dia: number; spacing: number };
  /** The mesh of the solid strips over the beams and walls: both ways, at the top and at the bottom. */
  strips?: { dia: number; spacing: number };
}

export interface RibContext {
  fc: number; fy: number; cover: number;
  diameters: readonly number[]; meshDiameters: readonly number[]; stirrupDia: number;
  /** The topping's own moment between ribs, kN·m/m, from its shells; given with the way that designs the topping. */
  topping?: { m: number };
  /** A waffle's solid heads: their depth, m, and the hogging moment over them, kN·m/m. */
  heads?: { h: number; m: number };
}

export interface RibRow {
  family: 'rib'; key: string; name: string; level?: string;
  demand: RibDemand;
  proposed: RibAdopted; adopted: RibAdopted; isAdopted: boolean;
  /** Steel each rib asks below and above, m²; Av/s, m²/m; null where no ductile rib carries it. */
  req: { bottom: number | null; top: number | null; avs: number | null; topping?: number; heads?: number | null; strips?: number | null };
  /** Development of the bottom and top bars past where they are needed, m; their cover, m. */
  ld: { bottom: number; top: number }; cover: number;
  verifications: CheckLine[]; status: RowStatus; utilization: number; steps: StepGroup[];
}

const LONG_RANGE = [10, 25] as const;

/** The fewest bars, then the smallest, that give `as` and fit side by side across `width` with `cover` each side. */
function barsFor(as: number, width: number, cover: number, diameters: readonly number[], most: number): { count: number; dia: number } {
  const list = [...diameters].filter((d) => d >= LONG_RANGE[0] && d <= LONG_RANGE[1]).sort((a, b) => a - b);
  const all = list.length ? list : [12];
  const fits = (n: number, dia: number) => 2 * cover + n * dia / 1000 + (n - 1) * Math.max(0.025, dia / 1000) <= width + 1e-9;
  for (let n = 1; n <= most; n++) for (const dia of all) if (n * barArea(dia) * 1e-4 >= as - 1e-12 && fits(n, dia)) return { count: n, dia };
  const dia = all[all.length - 1]!;
  return { count: Math.max(1, Math.min(most, Math.ceil(as / (barArea(dia) * 1e-4)))), dia };
}

/** A mesh for `as` m²/m within `sMax`: the smallest bar at the widest spacing in 2.5 cm steps. */
function meshFor(as: number, sMax: number, diameters: readonly number[]): { dia: number; spacing: number } {
  const list = [...diameters].filter((d) => d >= 6).sort((a, b) => a - b);
  for (const dia of list.length ? list : [6, 8, 10]) {
    const s = roundDown(Math.min(sMax, (barArea(dia) * 1e-4) / Math.max(as, 1e-9)));
    if (s >= 0.1 - 1e-9) return { dia, spacing: s };
  }
  const dia = list[list.length - 1] ?? 10;
  return { dia, spacing: Math.max(0.05, roundDown(Math.min(sMax, (barArea(dia) * 1e-4) / Math.max(as, 1e-9)))) };
}

/** The solid slab as stiff as the ribbed one, m: (12·I/s)^(1/3), I the T's about its centroid, s its flange. */
export function equivalentDepth(s: RibShape): number {
  const af = s.bf * s.hf, aw = s.bw * (s.h - s.hf), yf = s.hf / 2, yw = s.hf + (s.h - s.hf) / 2;
  const yc = (af * yf + aw * yw) / (af + aw);
  const I = (s.bf * s.hf ** 3) / 12 + af * (yf - yc) ** 2 + (s.bw * (s.h - s.hf) ** 3) / 12 + aw * (yw - yc) ** 2;
  return Math.cbrt((12 * I) / s.bf);
}

const area = (b: { count: number; dia: number }) => b.count * barArea(b.dia) * 1e-4;

/**
 * The ribs of one way of a ribbed slab, every one barred as the most loaded asks: a T with the
 * topping as its flange in sagging, the web alone in hogging with its top bars in the topping, its
 * shear on the web without stirrups where the code allows it and with them past that, its
 * proportions and depth by the code; and with the slab's first way, the topping's mesh.
 */
export function ribRow(d: RibDemand, given: RibContext, adopted: RibAdopted | undefined, fmt: Fmt, code: SheetCode): RibRow {
  const z = d.zones, c = { ...given, ...(z && given.topping ? { topping: { m: z.topping } } : {}), ...(z && given.heads ? { heads: { h: given.heads.h, m: z.heads } } : {}), ...(z ? { strips: { h: d.h, m: z.strips } } : {}) };
  const R = ribRules(code), m = { fc: c.fc, fy: c.fy };
  const shape: RibShape = { bw: d.bw, h: d.h, hf: d.hf, bf: d.spacing };
  const guess = 12, mesh0 = c.meshDiameters[0] ?? 6;
  const dBot = (dia: number) => d.h - c.cover - dia / 2000;
  const dTop = (dia: number) => d.h - c.cover - mesh0 / 1000 - dia / 2000;
  const bottomReq = ribSteel(R, d.mPos.value, shape, dBot(guess), true, m);
  const topReq = d.mNeg.value > 1e-6 ? ribSteel(R, d.mNeg.value, shape, dTop(guess), false, m) : 0;
  const minB = R.asMin(d.bw, dBot(guess), m, { shape, sagging: true }), minT = d.mNeg.value > 1e-6 ? R.asMin(d.bw, dTop(guess), m, { shape, sagging: false }) : 0;
  const bottom = barsFor(Math.max(bottomReq ?? minB, minB), d.bw, c.cover, c.diameters, 3);
  const over = d.mSolid?.value ?? 0, whole: RibShape = { bw: d.spacing, h: d.h, hf: d.h, bf: d.spacing };
  const overReq = over > 1e-6 ? ribSteel(R, over, whole, dTop(guess), false, m) : 0;
  const top = barsFor(Math.max(topReq ?? 0, overReq ?? 0, minT, barArea(10) * 1e-4), d.spacing, c.cover, c.diameters, 4);
  const avsReq = R.stirrups(d.vu.value, d.bw, dBot(bottom.dia), area(bottom), m);
  const legs: 1 | 2 = d.bw >= 0.12 ? 2 : 1;
  const sMaxSt = R.stirrupSpacing(dBot(bottom.dia));
  const stirrups = avsReq && avsReq > 0 ? { dia: c.stirrupDia, legs, spacing: Math.max(0.05, roundDown(Math.min(sMaxSt, (legs * barArea(c.stirrupDia) * 1e-4) / avsReq))) } : undefined;
  const tp = c.topping ? R.topping(d.hf, m) : null;
  const toppingReq = tp && c.topping ? Math.max(tp.asMin, ribSteel(R, Math.abs(c.topping.m), { bw: 1, h: d.hf, hf: d.hf, bf: 1 }, d.hf / 2, false, m) ?? tp.asMin) : undefined;
  const head = c.heads ? { tp: R.topping(c.heads.h, m), dh: c.heads.h - c.cover - 0.006 } : null;
  const headsReq = head && c.heads ? ribSteel(R, c.heads.m, { bw: 1, h: c.heads.h, hf: c.heads.h, bf: 1 }, head.dh, false, m) : undefined;
  const strip = c.strips ? { tp: R.topping(c.strips.h, m), d: c.strips.h - c.cover - 0.012 } : null;
  const stripsReq = strip && c.strips ? ribSteel(R, c.strips.m, { bw: 1, h: c.strips.h, hf: c.strips.h, bf: 1 }, strip.d, false, m) : undefined;
  const proposed: RibAdopted = { bottom, top, ...(stirrups ? { stirrups } : {}), ...(tp && toppingReq !== undefined ? { topping: meshFor(toppingReq, tp.sMax, c.meshDiameters) } : {}),
    ...(head && headsReq !== undefined ? { heads: meshFor(Math.max(headsReq ?? head.tp.asMin, head.tp.asMin), Math.min(head.tp.sMax, 0.25), c.meshDiameters) } : {}),
    ...(strip && stripsReq !== undefined ? { strips: meshFor(Math.max(stripsReq ?? strip.tp.asMin, strip.tp.asMin), Math.min(strip.tp.sMax, 0.25), c.meshDiameters) } : {}) };
  const a = adopted ?? proposed;

  const db = dBot(a.bottom.dia), dt = dTop(a.top.dia);
  const asB = area(a.bottom), asT = area(a.top);
  const pos = R.flexure(asB, shape, db, true, m), neg = R.flexure(asT, shape, dt, false, m), solid = R.flexure(asT, whole, dt, false, m);
  const asMin = R.asMin(d.bw, db, m, { shape, sagging: true });
  const vc = R.vc(d.bw, db, asB, m);
  const avs = R.stirrups(d.vu.value, d.bw, db, asB, m);
  const avsProv = a.stirrups ? (a.stirrups.legs * barArea(a.stirrups.dia) * 1e-4) / a.stirrups.spacing : 0;
  const S = stairRules(code);
  const ld = { bottom: S.ld(a.bottom.dia, false, d.h, m, { cover: c.cover, spacing: d.spacing }), top: S.ld(a.top.dia, true, d.h, m, { cover: c.cover, spacing: d.spacing }) };
  const cm2 = (v: number) => `${fmt(v * 1e4, 2)} cm²`, knm = (v: number) => `${fmt(v, 1)} kN·m`, kn = (v: number) => `${fmt(v, 1)} kN`;
  const bars = (b: { count: number; dia: number }) => `${b.count}Ø${b.dia}`;
  const limits = R.limits({ bw: d.bw, h: d.h, hf: d.hf, spacing: d.spacing, clear: d.clear, waffle: d.typology === 'waffle' });
  const depth = R.depth({ span: d.span.length, ends: d.span.ends, h: d.h, d: db, bw: d.bw, bf: d.spacing, asReq: Math.max(bottomReq ?? asB, asMin), asProv: asB, m, ...(d.otherSpan !== undefined ? { other: d.otherSpan } : {}), heq: equivalentDepth(shape) });
  const shearOk = avs !== null && avsProv >= avs - 1e-12 && (!a.stirrups || a.stirrups.spacing <= R.stirrupSpacing(db) + 1e-9);
  const v: CheckLine[] = [
    ...limits.map((l) => check(l.label, l.ok, { clause: l.clause, demand: l.demand, capacity: l.capacity })),
    check('rcSheets.v.ribFlexPos', d.mPos.value <= pos.phiMn + 1e-6 && pos.ductile, { clause: R.clause.flexure, demand: knm(d.mPos.value), capacity: `${bars(a.bottom)} · φMn = ${knm(pos.phiMn)}`, ratio: ratioOf(d.mPos.value, pos.phiMn) }),
    ...(d.mNeg.value > 1e-6 ? [check('rcSheets.v.ribFlexNeg', d.mNeg.value <= neg.phiMn + 1e-6 && neg.ductile, { clause: R.clause.flexure, demand: knm(d.mNeg.value), capacity: `${bars(a.top)} · φMn = ${knm(neg.phiMn)}`, ratio: ratioOf(d.mNeg.value, neg.phiMn) })] : []),
    ...(over > 1e-6 ? [check('rcSheets.v.ribFlexSolid', over <= solid.phiMn + 1e-6 && solid.ductile, { clause: R.clause.flexure, demand: knm(over), capacity: `${bars(a.top)} · φMn = ${knm(solid.phiMn)}`, ratio: ratioOf(over, solid.phiMn) })] : []),
    check('rcSheets.v.ribMin', asB >= asMin - 1e-12, { clause: R.clause.min, demand: cm2(asMin), capacity: cm2(asB), ratio: ratioOf(asMin, asB) }),
    check('rcSheets.v.ribShear', shearOk, avs === null
      ? { clause: R.clause.stirrups, demand: kn(d.vu.value), capacity: '—' }
      : avs <= 1e-12 ? { clause: R.clause.shear, demand: kn(d.vu.value), capacity: `φVc = ${kn(vc)}`, ratio: ratioOf(d.vu.value, vc) }
        : { clause: R.clause.stirrups, demand: `Av/s ≥ ${fmt(avs * 1e4, 2)} cm²/m`, capacity: a.stirrups ? `${a.stirrups.legs}·Ø${a.stirrups.dia} c/${fmt(a.stirrups.spacing * 100, 1)} (${fmt(avsProv * 1e4, 2)} cm²/m)` : '—', ratio: ratioOf(avs, avsProv) }),
    ...(depth ? [check('rcSheets.v.ribDepthSpan', depth.ok, { clause: depth.clause, demand: depth.demand, capacity: depth.capacity, ratio: depth.ratio })] : []),
    ...(tp && toppingReq !== undefined ? [check('rcSheets.v.ribToppingMesh', !!a.topping && (barArea(a.topping.dia) * 1e-4) / a.topping.spacing >= toppingReq - 1e-12 && a.topping.spacing <= tp.sMax + 1e-9, { clause: tp.clause, demand: `${fmt(toppingReq * 1e4, 2)} cm²/m · ≤ ${fmt(tp.sMax * 100, 0)} cm`, capacity: a.topping ? `Ø${a.topping.dia} c/${fmt(a.topping.spacing * 100, 1)}` : '—' })] : []),
    ...(head && headsReq !== undefined && c.heads ? [((need: number | null, hm) => {
      const cap = hm ? R.flexure((barArea(hm.dia) * 1e-4) / hm.spacing, { bw: 1, h: c.heads!.h, hf: c.heads!.h, bf: 1 }, head.dh, false, m) : { phiMn: 0, ductile: false };
      return check('rcSheets.v.ribHeads', !!hm && need !== null && c.heads!.m <= cap.phiMn + 1e-6 && cap.ductile, { clause: R.clause.flexure, demand: `${fmt(c.heads!.m, 1)} kN·m/m`, capacity: hm ? `Ø${hm.dia} c/${fmt(hm.spacing * 100, 1)} · φMn = ${fmt(cap.phiMn, 1)} kN·m/m` : '—', ratio: ratioOf(c.heads!.m, cap.phiMn) });
    })(headsReq, a.heads)] : []),
    ...(strip && c.strips ? [((need, sm) => {
      const as = sm ? (barArea(sm.dia) * 1e-4) / sm.spacing : 0, cap = sm ? R.flexure(as, { bw: 1, h: need.h, hf: need.h, bf: 1 }, strip.d, false, m) : { phiMn: 0, ductile: false };
      return check('rcSheets.v.ribStrips', !!sm && need.m <= cap.phiMn + 1e-6 && cap.ductile && as >= strip.tp.asMin - 1e-12 && sm.spacing <= strip.tp.sMax + 1e-9, { clause: R.clause.flexure, demand: `${fmt(need.m, 1)} kN·m/m · ≥ ${fmt(strip.tp.asMin * 1e4, 2)} cm²/m`, capacity: sm ? `Ø${sm.dia} c/${fmt(sm.spacing * 100, 1)} · φMn = ${fmt(cap.phiMn, 1)} kN·m/m` : '—', ratio: Math.max(ratioOf(need.m, cap.phiMn), ratioOf(strip.tp.asMin, as)) });
    })(c.strips, a.strips)] : []),
  ];
  const missing = missingForceCheck(d.missing, 1);
  if (missing) v.unshift(missing);
  const steps: StepGroup[] = [{
    title: 'rcSheets.g.ribs',
    steps: [
      { label: 'rcSheets.s.ribSection', formula: 'bw × h · hf · s', value: `${fmt(d.bw * 100, 0)} × ${fmt(d.h * 100, 0)} cm · ${fmt(d.hf * 100, 0)} cm · c/${fmt(d.spacing * 100, 0)} cm` },
      { label: 'rcSheets.s.ribCount', value: `${d.lines.length} · ${fmt(d.span.length, 2)} m (${d.span.ends})` },
      { label: 'rcSheets.s.ribMoment', formula: 'Mu = Mrib + Nrib·e', value: `${knm(d.mPos.value)} · −${knm(d.mNeg.value)}` },
      { label: 'rcSheets.s.ribSteel', formula: 'As,req', value: `${bottomReq === null ? '—' : cm2(bottomReq)} · ${topReq === null ? '—' : cm2(topReq)}` },
      { label: 'rcSheets.s.ribShear', formula: 'Vu · Vc', value: `${kn(d.vu.value)} · ${kn(vc)}` },
    ],
  }];
  const status: RowStatus = v.every((l) => l.ok) ? 'ok' : 'fail';
  return {
    family: 'rib', key: d.key, name: d.name, ...(d.level !== undefined ? { level: d.level } : {}), demand: d,
    proposed, adopted: a, isAdopted: !!adopted, req: { bottom: bottomReq, top: topReq, avs, ...(toppingReq !== undefined ? { topping: toppingReq } : {}), ...(headsReq !== undefined ? { heads: headsReq } : {}), ...(stripsReq !== undefined ? { strips: stripsReq } : {}) },
    ld, cover: c.cover, verifications: v, status, utilization: governingRatio(v), steps,
  };
}

/**
 * A ribbed slab's row with its ribs in it: its own checks give way to one line per way of ribs and
 * the topping's mesh, which becomes the panel's bars; a rib that does not verify fails the slab.
 * The topping's shells take their moments into the ribs as the T's flange, so a solid slab's
 * checks of their thickness against the span do not apply to them.
 */
export function withRibs(r: SlabRow, ribs: readonly RibRow[]): SlabRow {
  const topping = ribs.find((x) => x.adopted.topping)?.adopted.topping;
  const none = { dia: 0, spacing: 0 };
  const heads = ribs.find((x) => x.adopted.heads)?.adopted.heads ?? none;
  const bars = topping ? { bottomX: topping, bottomY: topping, topX: heads, topY: heads } : r.adopted;
  const lines = ribs.map((x) => check('rcSheets.v.ribs', x.status === 'ok', { demand: x.name, capacity: `${x.adopted.bottom.count}Ø${x.adopted.bottom.dia} · ${x.adopted.top.count}Ø${x.adopted.top.dia}`, ratio: x.utilization }));
  const kept = r.verifications.filter((v) => v.label === 'rcSheets.v.forcesMissing' || v.label === 'rcSheets.v.noForceCombos' || v.label === 'rcSheets.v.obliqueRoll');
  const v = [...kept, ...lines, ...ribs.flatMap((x) => x.verifications.filter((l) => l.label === 'rcSheets.v.ribToppingMesh' || l.label === 'rcSheets.v.ribHeads' || l.label === 'rcSheets.v.ribStrips'))];
  return { ...r, adopted: { ...r.adopted, ...bars }, proposed: { ...r.proposed, ...bars }, verifications: v, status: v.every((l) => l.ok) ? 'ok' : 'fail', ribs: [...ribs] };
}

/** A row with the rows it holds (a wall's lintels): one line for each that does not verify, so the row fails with it. */
export function withHeld<T extends { verifications: CheckLine[]; status: RowStatus }>(r: T, held: ReadonlyArray<{ name: string; status: RowStatus; verifications: readonly CheckLine[] }>, label: string): T {
  const failing = held.filter((x) => x.status === 'fail');
  if (!failing.length) return r;
  return { ...r, verifications: [...r.verifications, ...failing.map((x) => check(label, false, { demand: x.name, ratio: governingRatio([...x.verifications]) }))], status: 'fail' };
}
