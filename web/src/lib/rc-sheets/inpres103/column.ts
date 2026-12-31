import { PHI_103, bucklingLeg, clauses103, concreteRange, elasticText, leastShearSteel, limitedMost, stirrupShear, type Settings103 } from '../../codes/inpres103/basis';
import { beamShearSpacing } from '../../codes/inpres103/beam';
import { DUAL_CLAUSES, dualFootShear } from '../../codes/inpres103/dual';
import { COLUMN_BARS_103, CORE_RATIO_MOST, ash103, axialMost, barsApart, columnHingeLength, columnHoops103, columnOverstrength, columnRho, columnShearMost, columnShearSpacing, columnSlenderness, columnVc, headHinges, hingedShear, hoopRule, rhoSpiral, storeyReduction, STOREY_MECHANISM, type HoopRule103 } from '../../codes/inpres103/column';
import { momentAtAxial } from '../../engine/design/seismic/capacity';
import { interactionCurve, type SectionPoint } from '../../engine/codes/argentina/cirsoc201-section';
import { barArea, roundDown } from '../bars';
import { growSymmetric, layoutDias } from '../column-layout';
import type { ColumnContext, ColumnDemand, ColumnRow } from '../column-row';
import { columnArea, columnBars, confinedOptions, confinedTies } from '../column-section';
import type { Fmt } from '../format';
import { discArea, ringBars, ringChord, spiralRatio } from '../round/geometry';
import { discOutline, turned } from '../round/aci-seismic';
import { columnAxialRange } from '../seismic';
import { check, ratioOf, tieDiametersOf, tieFloorOf, type CheckLine, type ColumnAdopted, type Step } from '../types';
import { jointWidth } from '../../codes/inpres103/joint';
import { verticalSteel } from './joint';
import { barsPerLeg } from './steel';
import type { AxisActions103, ColumnActions103 } from './types';

type Axis = 'x' | 'y';
const AXES: readonly Axis[] = ['x', 'y'];
type End = 'top' | 'bottom';
const ENDS: readonly End[] = ['top', 'bottom'];

type Moments = Record<Axis, (pu: number) => number>;
/** Mn about each axis at an axial force, kN·m: of every bar, and of those inside the width its joints work with (2.4.7). */
export interface Strength103 { all: Moments; joint: Moments }

/** What of the section works: all of it, or its core alone, to the hoops' axis, where the cover is a third of it (2.3.7.3). */
function working(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): { b: number; h: number; ratio: number; core: { b: number; h: number }; alone: boolean } {
  const off = 2 * c.cover + a.tieDia / 1000, core = { b: d.b - off, h: (a.ring ? d.b : d.h) - off };
  const ratio = a.ring ? discArea(d.b) / discArea(core.b) : (d.b * d.h) / (core.b * core.h), alone = ratio >= CORE_RATIO_MOST;
  return { b: alone ? core.b : d.b, h: alone ? core.h : d.h, ratio, core, alone };
}

export function strength103(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): Strength103 {
  const mat = { fc: c.mat.fc, fy: c.mat.fy, confinement: 'ties' as const }, own = working(d, c, a);
  if (a.ring) {
    const bars = ringBars(d.b, a, c.cover), curves = [bars, turned(bars)].map((b) => interactionCurve(discOutline(own.b), b, mat, 0, 60));
    const of = (pu: number) => Math.min(...curves.map((k: SectionPoint[]) => momentAtAxial(k, 'Mny', pu)));
    return { all: { x: of, y: of }, joint: { x: of, y: of } };
  }
  const outline = { kind: 'rect' as const, b: own.b, h: own.h }, bars = columnBars(d, a, c);
  const about = (k: Axis, list: typeof bars) => { const curve = interactionCurve(outline, list, mat, k === 'x' ? Math.PI / 2 : 0, 60), of = k === 'x' ? ('Mnx' as const) : ('Mny' as const); return (pu: number) => momentAtAxial(curve, of, pu); };
  const all = { x: about('x', bars), y: about('y', bars) };
  const inside = (k: Axis) => {
    const web = c.capacity?.webs[k], [bc, hc, at] = k === 'x' ? [d.b, d.h, 'x' as const] : [d.h, d.b, 'y' as const], bj = web === undefined ? bc : jointWidth(bc, hc, web);
    const kept = bj < bc - 1e-9 ? bars.filter((p) => Math.abs(p[at]) <= bj / 2 + 1e-9) : bars;
    return kept.length === bars.length ? all[k] : about(k, kept);
  };
  return { all, joint: { x: inside('x'), y: inside('y') } };
}

const settingsOf = (c: ColumnContext): Settings103 => c.seismic!.inpres!;
const area = (d: ColumnDemand): number => (d.round ? discArea(d.b) : d.b * d.h);

interface Bending { ok: boolean; ratio: number; demand: string; capacity: string }

/** The section against each end's capacity moments, φ = 1, and against the combinations where it is let hinge, φ = 0.9. */
function bendingOf(d: ColumnDemand, cap: ColumnActions103, mn: Moments, fmt: Fmt): { capacity: Bending | null; hinge: Bending | null } {
  const worst = (list: Array<{ mu: number; mn: number; pu: number; at: string }>, phi: number): Bending | null => {
    if (!list.length) return null;
    const w = list.reduce((p, q) => (ratioOf(q.mu, phi * q.mn) > ratioOf(p.mu, phi * p.mn) ? q : p)), ratio = ratioOf(w.mu, phi * w.mn);
    return { ok: list.every((q) => q.mu <= phi * q.mn * (1 + 1e-6) + 1e-6), ratio, demand: `${w.at}: Mu = ${fmt(w.mu)} kN·m (Pu = ${fmt(w.pu)} kN)`, capacity: `${phi === 1 ? '' : `${fmt(phi)}·`}Mn = ${fmt(phi * w.mn)} kN·m` };
  };
  const elastic = AXES.flatMap((a) => ENDS.flatMap((e) => (cap[a]?.[e].points ?? []).map((p) => ({ mu: p.mu, mn: mn[a](p.pu), pu: p.pu, at: `${a} ${e === 'top' ? '↑' : '↓'}` }))));
  const names = new Set(d.inpres?.combos ?? []);
  const hinged = ENDS.flatMap((e) => (!cap.hinge[e] ? [] : d.cases.filter((k) => names.has(k.combo)).flatMap((k) => AXES.map((a) => {
    const m = Math.abs((a === 'x' ? (e === 'top' ? k.mxTop : k.mxBot) : e === 'top' ? k.myTop : k.myBot) ?? 0), pu = (e === 'top' ? k.puTop : k.puBottom) ?? k.pu;
    return { mu: (cap[a]?.raise ?? 1) * m, mn: mn[a](pu), pu, at: `${k.combo} ${a} ${e === 'top' ? '↑' : '↓'}` };
  }))));
  return { capacity: worst(elastic, PHI_103.capacity), hinge: worst(hinged, PHI_103.flexure) };
}

/** Whether the joint lacks bars between the corners about an axis its beams bend it (2.4.6). */
const uncrossed = (a: ColumnAdopted, cap: ColumnActions103, k: Axis): boolean => { const v = verticalSteel(a, k); return cap.webs[k] !== undefined && v.has < v.need - 1e-9; };

/** Whether a layout falls short of what its ends must reach in bending. */
export function short103(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted, fmt: Fmt): boolean {
  if (!c.capacity) return false;
  const b = bendingOf(d, c.capacity, strength103(d, c, a).joint, fmt);
  return b.capacity?.ok === false || b.hinge?.ok === false || AXES.some((k) => uncrossed(a, c.capacity!, k));
}

/** The bars a column chooses from: those the joints let through, 12 mm at least; the thinnest where none is. */
export function columnBars103(list: readonly number[], cap: ColumnActions103 | undefined): number[] {
  const depth = Math.min(cap?.beams.top ?? Infinity, cap?.beams.bottom ?? Infinity), own = list.filter((x) => x >= COLUMN_BARS_103.least), kept = own.filter((x) => x <= depth * 40 + 1e-9);
  return kept.length ? kept : own.length ? [Math.min(...own)] : [...list];
}

/** How far from the middle the bars of the half in tension have their centroid, m. */
export function tensionCentroid(bars: ReadonlyArray<{ at: number; area: number }>): number {
  const half = bars.filter((p) => p.at > 1e-6), area = half.reduce((t, p) => t + p.area, 0);
  return area > 0 ? half.reduce((t, p) => t + p.at * p.area, 0) / area : 0;
}

/** Moc of a section at its axial forces, kN·m: the largest its hinge can reach. */
function mocOf(mn: (pu: number) => number, axial: readonly number[], gross: number): number {
  return Math.max(...axial.map((p) => columnOverstrength(p / gross) * mn(p)));
}

/** The shear at each axial force it comes with, and what the concrete carries under that force, kN. */
interface ShearAt { ve: number; end: number; middle: number }
interface Forces { ve: number; at: ShearAt[]; most: number; depth: number; bw: number; moc?: number; capped: boolean }

export function footOverstrength103(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): { x: number; y: number } {
  const mn = strength103(d, c, a).all, gross = c.mat.fc * area(d) * 1000, axial = axialOf(d, c.capacity);
  return { x: mocOf(mn.x, axial, gross), y: mocOf(mn.y, axial, gross) };
}

const axialOf = (d: ColumnDemand, cap: ColumnActions103 | undefined): number[] => { const r = columnAxialRange(d.cases); return [...(cap ? [cap.pu.min, cap.pu.max] : []), ...(r ? [r.min, r.max] : [])]; };

export interface Column103 {
  checks: CheckLine[]; steps: Step[]; ok: boolean;
  confinement?: NonNullable<ColumnRow['confinement']>;
  /** The hoops its ends need for the core and the shear, cm² a metre about each axis. */
  needs?: { x: number; y: number };
}

const cite = (...clauses: string[]): string => [...new Set(clauses)].join(', ');
const FRAME_UNREAD = (): Column103 => ({ checks: [check('rcSheets.inpres.v.frame', false)], steps: [], ok: false });

export function columnInpres103(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted, fmt: Fmt, mn: Strength103 = strength103(d, c, a)): Column103 {
  const cap = c.capacity;
  if (!cap || ![cap.pu.min, cap.pu.max].every(Number.isFinite)) return FRAME_UNREAD();
  const s = settingsOf(c), beside = cap.x?.dual ?? cap.y?.dual, cl = { ...clauses103(s).column, ...(beside ? DUAL_CLAUSES : {}) }, { fc, fy } = c.mat, fyt = Math.min(fy, 500), Ag = area(d), ast = columnArea(a), rhoT = (ast * 1e-4) / Ag, gross = fc * Ag * 1000;
  const minDim = Math.min(d.b, d.h), maxDim = Math.max(d.b, d.h), dias = layoutDias(a), thinnest = Math.min(...dias), thickest = Math.max(...dias);
  const axial = axialOf(d, cap), usual = columnAxialRange(d.cases), nuPhi = Math.max(0, cap.pu.max / gross, (usual?.max ?? 0) / (PHI_103.flexure * gross)), nuLeast = Math.min(...axial) / gross;
  const hinges = cap.hinge.top || cap.hinge.bottom, whole = cap.whole.top || cap.whole.bottom;
  const crit = hoopRule(s, { plastic: hinges, critical: true, whole }), rest = hoopRule(s, { plastic: hinges, critical: false, whole: false });
  const lp = AXES.map((k) => columnHingeLength(maxDim, d.lu, nuPhi, cap[k]?.far ?? 0)).reduce((w, x) => (x.value > w.value ? x : w));

  const bars = a.ring ? ringBars(d.b, a, c.cover) : columnBars(d, a, c), legArea = barArea(a.tieDia);
  const ties = confinedTies(d, a, c), basic = confinedTies(d, { ...a, confined: undefined }, c);
  const legsOf = (t: typeof ties) => (a.ring ? { x: 2, y: 2 } : { x: 2 + t.x, y: 2 + t.y }), legs = { end: legsOf(ties), middle: legsOf(basic) };
  const own = working(d, c, a), core = { x: own.core.b, y: own.core.h }, coreRatio = own.ratio, confined = { fc, fy, fyt, rhoT, nuPhi, coreRatio };

  const forces = (k: Axis): Forces => {
    const o = cap[k], h = k === 'x' ? d.h : d.b, off = (p: { x: number; y: number }) => (k === 'x' ? p.y : p.x);
    const depth = a.ring ? core.x : h / 2 + tensionCentroid(bars.map((p) => ({ at: off(p), area: p.area }))), bw = a.ring ? discArea(d.b - 2 * c.cover) / depth : k === 'x' ? d.b : d.h;
    const at = (p: { x: number; y: number }) => h / 2 - off(p), first = Math.min(...bars.map(at));
    const rhoEf = bars.filter((p) => at(p) <= first + depth / 3 + 1e-9).reduce((t, p) => t + p.area, 0) / Ag;
    const vc = (nu: number, hinge: boolean) => columnVc(s, { fc, nu, rhoEf, aggregate: c.aggregate ?? 10 }, hinge) * bw * depth * 1000;
    const under = (ve: number, nu: number): ShearAt => ({ ve, end: vc(nu, true), middle: vc(nu, false) });
    const usualV = Math.max(0, ...d.cases.map((q) => Math.abs((k === 'x' ? q.vx : q.vy) ?? 0)));
    const base = { most: columnShearMost(fc, bw, depth), depth, bw };
    if (!o) return { ...base, ve: usualV, at: [under(usualV, nuLeast)], capped: false };
    const head = cap.hinge.top || (cap.storey === 1 && headHinges(s)), elastic = o.vElastic ?? Infinity;
    const own = hinges ? axial.map((p) => { const moc = mocOf(mn.all[k], [p], gross), dual = o.dual && cap.storey === 1 && !cap.hinge.top ? Math.max(o.dual.v, dualFootShear({ moc, head: o.dual.head, ln: d.lu, hb: o.dual.hb }) + o.dual.gravity) : undefined; return { nu: p / gross, moc, v: dual ?? hingedShear(head ? moc : o.top.whole, cap.hinge.bottom ? moc : o.bottom.whole, d.lu) }; }) : [{ nu: nuLeast, moc: 0, v: o.vLeast }, ...o.shears.map((x) => ({ nu: x.pu / gross, moc: 0, v: x.v }))];
    const each = own.map((x) => under(Math.min(Math.max(x.v, o.vLeast), elastic), x.nu)), ve = Math.max(...each.map((x) => x.ve));
    return { ...base, ve, at: each, capped: Math.max(o.vLeast, ...own.map((x) => x.v)) > elastic + 1e-9, ...(hinges ? { moc: Math.max(...own.map((x) => x.moc)) } : {}) };
  };
  const f = { x: forces('x'), y: forces('y') };

  /** What a set of hoops `spacing` apart reaches of what a zone asks. */
  const zone = (rule: HoopRule103, l: { x: number; y: number }, t: typeof ties, spacing: number, end: boolean) => {
    const held = (n: number, dia: number, along: readonly number[]) => (n > 0 ? barsPerLeg(n + 2, along) : 1.5) * barArea(Math.max(dia, a.corner));
    const lean = a.ring ? 0 : Math.max(held(a.nx, a.dx, t.along.b), held(a.ny, a.dy, t.along.h)), ate = rule.buckling * bucklingLeg(lean, fy, fyt, spacing, thinnest);
    const asked = a.ring ? { x: 0, y: 0 } : { x: ash103(confined, rule, core.x, spacing), y: ash103(confined, rule, core.y, spacing) }, has = { x: l.x * legArea, y: l.y * legArea };
    const volume = a.ring ? { need: rhoSpiral(confined, rule, core.x, ast, thinnest), own: spiralRatio(d.b, { ...a, tieSpacing: spacing }, c.cover) } : null;
    const shear = AXES.map((k) => {
      const vs = stirrupShear(l[k] * legArea * (a.ring ? Math.PI / 4 : 1), fyt, f[k].depth, spacing);
      const { ve, vn, ratio } = f[k].at.map((x) => { const own = Math.min(f[k].most, x[end ? 'end' : 'middle'] + vs); return { ve: x.ve, vn: own, ratio: ratioOf(x.ve, own) }; }).reduce((w, x) => (x.ratio > w.ratio ? x : w));
      const far = columnShearSpacing(nuLeast, k === 'x' ? d.h : d.b, beamShearSpacing(fc, f[k].bw, f[k].depth, vs)), least = leastShearSteel(fc, fyt, f[k].bw, spacing);
      return { ve, vn, ratio, far: far.value, least, av: l[k] * legArea };
    });
    return {
      asked, has, ate, volume, shear,
      ashOk: volume ? volume.own >= volume.need - 1e-9 : has.x >= asked.x - 1e-9 && has.y >= asked.y - 1e-9, ateOk: a.ring ? true : legArea >= ate - 1e-9,
      shearOk: shear.every((x) => x.ratio <= 1 + 1e-6), farOk: shear.every((x) => spacing <= x.far + 1e-9 && x.av >= x.least - 1e-9),
    };
  };
  const end = zone(crit, legs.end, ties, a.tieSpacing, true), so = columnHoops103(crit, minDim, thinnest, !!a.ring), normal = columnHoops103(rest, minDim, thinnest, !!a.ring);
  /** 2.2.10.3 and 2.3.11.3: one leg holds each lapped corner bar. */
  const overLap = (legArea * 48 * fyt) / (thickest * fy) / 10;
  const between = (tied: boolean) => {
    const at = (spacing: number) => zone(rest, tied ? legs.end : legs.middle, tied ? ties : basic, spacing, false), holds = (z: ReturnType<typeof zone>) => z.ashOk && z.ateOk && z.shearOk && z.farOk;
    let spacing = Math.max(a.tieSpacing, roundDown(Math.min(normal.value, overLap) + 1e-9, 0.005)), z = at(spacing);
    while (spacing > a.tieSpacing + 1e-9 && !holds(z)) z = at(spacing = Math.max(a.tieSpacing, Math.round((spacing - 0.005) * 1000) / 1000));
    const most = Math.min(normal.value, overLap, ...z.shear.map((x) => x.far));
    const cm2 = (own: number, need: number, name: string) => ({ demand: `c/${fmt(spacing * 100, 1)} · ${name} ≥ ${fmt(need)} cm²`, capacity: `${fmt(own)} cm²`, ratio: ratioOf(need, own) });
    const says = [
      { demand: `${fmt(spacing * 100, 1)} cm`, capacity: `≤ ${fmt(most * 100, 1)} cm`, ratio: ratioOf(spacing, most) },
      ...z.shear.map((x) => ({ demand: `c/${fmt(spacing * 100, 1)} · Vu = ${fmt(x.ve)} kN`, capacity: `Vn = ${fmt(x.vn)} kN`, ratio: x.ratio })),
      ...z.shear.map((x) => cm2(x.av, x.least, 'Av')),
      ...(z.volume ? [{ demand: `c/${fmt(spacing * 100, 1)} · ρs ≥ ${fmt(z.volume.need * 100, 2)} %`, capacity: `${fmt(z.volume.own * 100, 2)} %`, ratio: ratioOf(z.volume.need, z.volume.own) }] : [...AXES.map((k) => cm2(z.has[k], z.asked[k], 'Ash')), cm2(legArea, z.ate, 'Ate')]),
    ];
    const ok = holds(z) && spacing <= most + 1e-9, worst = says.reduce((w, x) => (x.ratio > w.ratio ? x : w));
    return { spacing, tied, ok, says: ok ? { ...says[0]!, ratio: worst.ratio } : worst };
  };
  const bare = between(false), rich = bare.ok || (legs.end.x === legs.middle.x && legs.end.y === legs.middle.y) ? bare : between(true), mid = rich.ok ? rich : bare, middle = mid.spacing;

  const bend = bendingOf(d, cap, mn.joint, fmt), rho = columnRho(fy), puMost = axialMost(fc, fy, own.alone ? Ag / own.ratio : Ag, ast, 1), puUsual = PHI_103.flexure * puMost;
  const slim = AXES.map((k) => columnSlenderness(k === 'x' ? { b: d.b, h: d.h, ln: d.lu } : { b: d.h, h: d.b, ln: d.lu })), limits = concreteRange(s.edition);
  const long = Math.max(...slim.map((x) => ratioOf(x.length.value, x.length.most))), thick = Math.max(...slim.map((x) => ratioOf(x.area.value, x.area.most)));
  const dimsOk = long <= 1 + 1e-9 && thick <= 1 + 1e-9 && minDim >= slim[0]!.width.least - 1e-9;
  const pitch = (side: number, n: number) => (side - 2 * (c.cover + a.tieDia / 1000 + a.corner / 2000)) / (n + 1);
  const apart = a.ring ? [{ own: ringChord(d.b, a, c.cover), most: barsApart(s.ductility, d.b) }] : [{ own: pitch(d.b, a.nx), most: barsApart(s.ductility, d.b) }, { own: pitch(d.h, a.ny), most: barsApart(s.ductility, d.h) }];
  const loosest = apart.reduce((w, x) => (x.own / x.most > w.own / w.most ? x : w)), beam = Math.min(cap.beams.top ?? Infinity, cap.beams.bottom ?? Infinity);
  const cm = (x: number, n = 0) => `${fmt(x * 100, n)} cm`, pair = (of: (k: Axis) => number, unit: string, n?: number) => `${AXES.map((k) => fmt(of(k), n)).join(' · ')} ${unit}`;
  const bent = (label: string, b: Bending | null, clause: string) => (b ? [check(label, b.ok, { clause, demand: b.demand, capacity: b.capacity, ratio: b.ratio })] : []);
  const worstV = Math.max(...end.shear.map((x) => x.ratio)), least = Math.max(...end.shear.map((x) => ratioOf(x.least, x.av)));

  const checks: CheckLine[] = [
    ...bent('rcSheets.inpres.v.columnMoment', bend.capacity, cite(cl.moment, cl.omega)),
    ...bent('rcSheets.inpres.v.hinge', bend.hinge, cl.moment),
    check('rcSheets.inpres.v.axial', cap.pu.max <= puMost + 1e-6 && (usual?.max ?? 0) <= puUsual + 1e-6, { clause: cite(cl.axial, cl.axialMost), demand: `Pu = ${fmt(cap.pu.max)} kN`, capacity: `≤ 0.70·Pn = ${fmt(puMost)} kN`, ratio: Math.max(ratioOf(cap.pu.max, puMost), ratioOf(usual?.max ?? 0, puUsual)) }),
    check('rcSheets.v.seisColDim', dimsOk, { clause: cl.dims, demand: `${d.round ? `⌀${cm(d.b)}` : `${fmt(d.b * 100, 0)} × ${cm(d.h)}`} · Ln/bc = ${fmt(Math.max(...slim.map((x) => x.length.value)), 1)} · Ln·hc/bc² = ${fmt(Math.max(...slim.map((x) => x.area.value)), 1)}`, capacity: '≥ 20 cm · ≤ 25 · ≤ 100' }),
    check('rcSheets.inpres.v.rho', rhoT >= rho.least - 1e-9 && rhoT <= rho.most + 1e-9, { clause: cl.steel, demand: `${fmt(rhoT * 100, 2)} %`, capacity: `${fmt(rho.least * 100, 1)} … ${fmt(rho.most * 100, 2)} %` }),
    check('rcSheets.inpres.v.barDias', thinnest >= COLUMN_BARS_103.least - 1e-9 && thinnest >= COLUMN_BARS_103.ratio * thickest - 1e-9, { clause: cl.steel, demand: `Ø${thinnest} · Ø${thickest}`, capacity: '≥ Ø12 · ≥ 2/3' }),
    check('rcSheets.inpres.v.apart', loosest.own <= loosest.most + 1e-6, { clause: cl.pattern, demand: cm(loosest.own, 1), capacity: `≤ ${cm(loosest.most, 1)}`, ratio: ratioOf(loosest.own, loosest.most) }),
    ...(Number.isFinite(beam) ? [check('rcSheets.inpres.v.columnThrough', thickest <= beam * 40 + 1e-9, { clause: clauses103(s).joint.through, demand: `25·db = ${cm(0.025 * thickest)}`, capacity: `hb = ${cm(beam)}`, ratio: ratioOf(0.025 * thickest, beam) })] : []),
    check('rcSheets.v.seisColSo', a.tieSpacing <= so.value + 1e-6, { clause: cl.ash, demand: cm(a.tieSpacing, 1), capacity: `≤ ${cm(so.value, 1)} (lp = ${cm(lp.value)})` }),
    end.volume
      ? check('rcSheets.round.v.confinement', end.ashOk, { clause: cl.ash, demand: `ρs ≥ ${fmt(end.volume.need * 100, 2)} %`, capacity: `${fmt(end.volume.own * 100, 2)} %`, ratio: ratioOf(end.volume.need, end.volume.own) })
      : check('rcSheets.v.seisColAsh', end.ashOk, { clause: cl.ash, demand: pair((k) => end.asked[k], 'cm²'), capacity: pair((k) => end.has[k], 'cm²'), ratio: Math.max(...AXES.map((k) => ratioOf(end.asked[k], end.has[k]))) }),
    ...(a.ring ? [] : [check('rcSheets.inpres.v.buckling', end.ateOk, { clause: cl.buckling, demand: `Ate ≥ ${fmt(end.ate)} cm²`, capacity: `${fmt(legArea)} cm²`, ratio: ratioOf(end.ate, legArea) })]),
    check('rcSheets.v.seisColVe', worstV <= 1 + 1e-6, { clause: cite(cl.shear, cl.vc), demand: `Vu = ${fmt(end.shear[0]!.ve)} · ${fmt(end.shear[1]!.ve)} kN`, capacity: `Vn = ${fmt(end.shear[0]!.vn)} · ${fmt(end.shear[1]!.vn)} kN`, ratio: worstV }),
    check('rcSheets.inpres.v.leastHoops', end.farOk && a.tieSpacing <= overLap + 1e-9, { clause: cite(cl.spacing, cl.lap), demand: cm(a.tieSpacing, 1), capacity: `≤ ${cm(Math.min(overLap, ...end.shear.map((x) => x.far)), 1)}`, ratio: Math.max(least, ratioOf(a.tieSpacing, overLap)) }),
    check('rcSheets.inpres.v.middle', mid.ok, { clause: cl.ashOut, ...mid.says }),
    check('rcSheets.e060.v.concrete', fc >= limits.min - 1e-9 && fc <= limits.max + 1e-9 && fy <= 420 + 1e-9, { clause: '1.2', demand: `f'c = ${fmt(fc, 0)} · fy = ${fmt(fy, 0)} MPa`, capacity: `${limits.min} … ${limits.max} · ≤ 420 MPa` }),
    ...AXES.filter((k) => cap.webs[k] !== undefined && !a.ring).map((k) => ({ k, v: verticalSteel(a, k) })).sort((p, q) => q.v.need - q.v.has - p.v.need + p.v.has).slice(0, 1).map(({ k, v }) => check('rcSheets.inpres.v.vertical', !uncrossed(a, cap, k), { clause: clauses103(s).joint.vertical, demand: `${k}: Avj = ${fmt(v.has)} cm²`, capacity: `≥ 0.40·As = ${fmt(v.need)} cm²`, ratio: ratioOf(v.need, v.has) })),
    ...(cap.over ? [check('rcSheets.inpres.v.jointHoops', AXES.every((k) => legs.end[k] * legArea / a.tieSpacing >= cap.over![k] - 1e-6), { clause: clauses103(s).joint.hoops, demand: pair((k) => (legs.end[k] * legArea) / a.tieSpacing, 'cm²/m'), capacity: `≥ ${pair((k) => cap.over![k], 'cm²/m')}`, ratio: Math.max(...AXES.map((k) => ratioOf(cap.over![k], (legs.end[k] * legArea) / a.tieSpacing))) })] : []),
    ...mechanismCheck(s, cap, fmt),
  ];
  const each = (o: AxisActions103 | null, of: (x: AxisActions103) => string) => (o ? of(o) : '—');
  const steps: Step[] = [
    ...(own.alone ? [{ label: 'rcSheets.inpres.s.core', formula: 'Ag/Ac ≥ 1.50 (2.3.7.3)', value: `${fmt(own.ratio, 2)} → ${a.ring ? `⌀${fmt(core.x * 100, 1)}` : `${fmt(core.x * 100, 1)} × ${fmt(core.y * 100, 1)}`} cm` }] : []),
    { label: 'rcSheets.inpres.s.beamFactor', formula: `${cap.x?.cantilever || cap.y?.cantilever ? 'φoc = Moc/ME · ' : ''}φob = ΣMob/ΣMEb (↓ · ↑)`, value: AXES.map((k) => `${k}: ${each(cap[k], (o) => `${fmt(o.bottom.phi)} · ${fmt(o.top.phi)}`)}`).join(' | ') },
    { label: 'rcSheets.inpres.s.omega', formula: `ω (↓ · ↑) (${cl.omega})`, value: AXES.map((k) => `${k}: ${each(cap[k], (o) => `${fmt(o.bottom.omega)} · ${fmt(o.top.omega)}`)}`).join(' | ') },
    { label: 'rcSheets.inpres.s.axialForce', formula: `Pu = PG ± Rv·ΣVoEb, Rv = ${fmt(cap.poe.rv, 2)} (${cl.axial})`, value: `${fmt(cap.pu.min)} … ${fmt(cap.pu.max)} kN` },
    { label: 'rcSheets.inpres.s.reducedMoment', formula: `Mu = Rm·(φob·ω·ME − 0.30·hb·Vu) (${cite(cl.moment, cl.rm)})`, value: AXES.map((k) => `${k}: ${each(cap[k], (o) => ENDS.slice().reverse().map((e) => (o[e].points ? fmt(Math.max(0, ...o[e].points!.map((p) => p.mu))) : '—')).join(' · '))}`).join(' | ') + ' kN·m' },
    ...(hinges ? [{ label: 'rcSheets.inpres.s.columnOverstrength', formula: "Moc = [1.40 + 2·(Pu/f'c·Ag − 0.10)²]·Mn", value: pair((k) => f[k].moc ?? 0, 'kN·m') }] : []),
    { label: 'rcSheets.e060.s.capacityShear', formula: `${hinges ? (cap.hinge.top || (cap.storey === 1 && headHinges(s)) ? 'Vu = (Moc + Moc)/Ln' : beside ? 'Vu = ωc·φob·VE ≥ (Moc + 1.30·φob·ME)/(Ln + 0.5·hb)' : 'Vu = (Moc + Mu)/Ln') : beside ? 'Vu = ωc·φob·VE' : 'Vu = k·φob·VE'} ≥ 1.70·VE (${cite(cl.shear, cl.shearLeast)})`, value: `${pair((k) => f[k].ve, 'kN')}${f.x.capped || f.y.capped ? ` (≤ ${elasticText(s)})` : ''}` },
    { label: 'rcSheets.s.seisColConf', formula: `lp = max(${lp.sides}·h; ${fmt(lp.share, 2)}·Hc) (${cl.length}); s ≤ min(${so.text})`, value: `${cm(lp.value)} · ${cm(so.value, 1)}` },
    { label: 'rcSheets.inpres.s.outside', formula: `s ≤ min(${normal.text}) (${cl.ashOut})`, value: cm(middle, 1), ...(mid.ok ? {} : { ok: false }) },
  ];
  const needs = (k: Axis) => Math.max((end.volume ? (end.volume.need * core.x * 1e4) / 2 : end.asked[k] / a.tieSpacing), (Math.max(0, ...f[k].at.map((x) => x.ve - x.end)) * 10) / (fyt * f[k].depth));
  return {
    checks, steps, ok: checks.every((x) => x.ok), needs: { x: needs('x'), y: needs('y') },
    confinement: { lo: Math.min(lp.value, d.lu / 2), so: so.value, middle, ...(mid.tied ? { tied: true as const } : {}), ...(hinges ? { lapRoom: Math.max(d.lu / 2, d.lu - 2 * lp.value) } : { lapAtFloor: true as const }), clauses: { end: cl.ash, middle: cl.ashOut, lap: cl.lap, joint: clauses103(s).joint.hoops } },
  };
}

/** A mechanism that hinges a storey's columns is let only in low frames with little reduction (7.3.1.2). */
function mechanismCheck(s: Settings103, cap: ColumnActions103, fmt: Fmt): CheckLine[] {
  const limited = s.ductility === 'limited', name = s.edition === '2021' ? 'R' : 'μ';
  if (s.mechanism !== 'storey') return limited && s.r !== undefined ? [check('rcSheets.inpres.v.reduction', s.r <= limitedMost(s.edition) + 1e-9, { clause: '7.1', demand: `${name} = ${fmt(s.r, 1)}`, capacity: `≤ ${fmt(limitedMost(s.edition), 1)}` })] : [];
  const { count, height, least } = cap.storeys, most = storeyReduction(s, least, height), r = s.r;
  return [check('rcSheets.inpres.v.mechanism', count <= STOREY_MECHANISM.storeys && height <= STOREY_MECHANISM.height + 1e-9 && r !== undefined && r <= most + 1e-9, {
    clause: '7.3.1.2', demand: `n = ${count} · H = ${fmt(height)} m · ${name} = ${r === undefined ? '—' : fmt(r, 1)}`, capacity: `≤ ${STOREY_MECHANISM.storeys} · ≤ ${STOREY_MECHANISM.height} m · ≤ ${fmt(most, 1)}`,
  })];
}

/** What its hoops alone can mend. */
const HOOP_CHECKS = new Set(['rcSheets.v.seisColSo', 'rcSheets.v.seisColAsh', 'rcSheets.round.v.confinement', 'rcSheets.v.seisColVe', 'rcSheets.inpres.v.buckling', 'rcSheets.inpres.v.leastHoops', 'rcSheets.inpres.v.middle', 'rcSheets.inpres.v.jointHoops']);
export const hoopsHold = (r: Column103): boolean => r.checks.every((x) => x.ok || !HOOP_CHECKS.has(x.label));

/** The hoops of the ends as they are searched: the widest spacing first, then a thicker hoop and more crossties, then a bar more a face; the last one reached where none does. */
export function confineColumn103(d: ColumnDemand, c: ColumnContext, start: ColumnAdopted, fmt: Fmt, fits: (a: ColumnAdopted) => boolean): { layout: ColumnAdopted; iterations: number; ok: boolean } {
  const s = settingsOf(c), floor = tieFloorOf(c), cap = c.capacity;
  if (!cap) return { layout: start, iterations: 0, ok: false };
  const rule = hoopRule(s, { plastic: cap.hinge.top || cap.hinge.bottom, critical: true, whole: cap.whole.top || cap.whole.bottom });
  let bars = start, last = start, iterations = 0;
  for (let more = 0; more <= 2; more++) {
    const ties = tieDiametersOf(c).filter((x) => x >= start.tieDia - 1e-9), widest = Math.max(floor, roundDown(Math.min(start.tieSpacing || 1, columnHoops103(rule, Math.min(d.b, d.h), Math.min(...layoutDias(bars))).value) + 1e-9));
    const spacings: number[] = [];
    for (let x = widest; x > floor + 1e-9; x = Math.round((x - 0.025) * 1000) / 1000) spacings.push(x);
    spacings.push(floor);
    const known = new Map<string, Strength103 | null>();
    for (const tieSpacing of spacings) for (const tieDia of ties) {
      const base = { ...bars, tieDia }, plain = confinedTies(d, { ...base, confined: undefined }, c);
      for (const o of confinedOptions(d, base, c)) {
        if (o.x < plain.x || o.y < plain.y) continue;
        const { confined: _was, ...rest } = base, a: ColumnAdopted = { ...rest, tieSpacing, ...(o.x > plain.x || o.y > plain.y ? { confined: o } : {}) }, key = `${tieDia}:${o.x}:${o.y}`;
        if (!known.has(key)) known.set(key, fits(a) ? strength103(d, c, a) : null);
        const mn = known.get(key);
        if (!mn) continue;
        iterations++; last = a;
        if (hoopsHold(columnInpres103(d, c, a, fmt, mn))) return { layout: a, iterations, ok: true };
      }
    }
    const next = growSymmetric(d, bars, (side) => side - 2 * (c.cover + bars.tieDia / 1000 + bars.corner / 2000));
    if (!fits(next)) break;
    bars = next;
  }
  return { layout: last, iterations, ok: false };
}
