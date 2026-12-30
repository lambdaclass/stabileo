import { roundDown } from '../bars';
import { CRITERION } from '../criteria';
import { growColumn, layoutDias, pickPractical } from '../column-layout';
import { barCount, columnLabel, columnBars, columnShearSummary, confinedTies, governingColumnTuple, innerCrossties, patternInner, stackPattern, tieLabel, unverifiedColumn, type ColumnContext, type ColumnDemand, type ColumnRow, type StackPlace } from '../column-row';
import { stackStep, stepCheck, stockLapBasis } from '../column-stack';
import { aciDeltaS, storeySways, swayFactor, swayMagnified } from '../column-sway';
import { columnChapter21, confineColumn21 } from '../e060-seismic/column';
import { columnLeastMn } from '../../engine/design/seismic/frame-checks';
import { columnAxialRange } from '../seismic';
import type { Fmt } from '../format';
import { COLUMN_BAR_RANGE, allowedTie, check, isGenerous, listIn, missingForceCheck, nextTie, tieDiametersOf, tieFloorOf, tieSpacingWithin, type CheckLine, type ColumnAdopted, type ComboTable, type Step, type StepGroup } from '../types';
import { aci08Mat, compressionLapOf, ldOf, materialLimit, tensionLapOf, type Aci08Mat, type Aci08Set } from './basis';
import {
  anyTension, areaOf, axis, biaxialShear, clearOk as clearWith, crosstiesOf, eccentric, evenLayout, governing, leastTies, secondOrder, sectionOf, shearRatios, tieMaxOf, tuplesOf, utilOf,
  type AxisResult, type CaseResult, type Tuple,
} from './column-design';
import { materialSteps } from './steps';

const RHO_MIN = 0.01, SWAY_LIMIT = 22, PITCH = 0.3;

const tieOf = (c: ColumnContext, set: Aci08Set, dia: number): number => allowedTie(c, set.tieDia(dia)) ?? tieDiametersOf(c).at(-1)!;

function verifiesShear(d: ColumnDemand, c: ColumnContext, t: Aci08Mat, a: ColumnAdopted): boolean {
  const ct = crosstiesOf(d, a, c), one = 1 + 1e-6;
  return shearRatios(d, c, t, a, ct).every((x) => x.x <= one && x.y <= one && (!t.set.ntc || biaxialShear(x) <= one)) && (!t.set.ntc || leastTies(d, t, a, ct) <= one);
}

function withTies(c: ColumnContext, t: Aci08Mat, a: ColumnAdopted, dia: number, minDim: number): ColumnAdopted {
  const tieDia = tieOf(c, t.set, dia);
  return { ...a, tieDia, tieSpacing: Math.max(tieFloorOf(c), roundDown(tieMaxOf(dia, tieDia, minDim))) };
}

function shearFix(d: ColumnDemand, c: ColumnContext, t: Aci08Mat, a0: ColumnAdopted): { a: ColumnAdopted; it: number } {
  let a = a0, it = 0;
  const minDim = Math.min(d.b, d.h), floor = tieFloorOf(c);
  while (it < 40 && !verifiesShear(d, c, t, a)) {
    const thicker = nextTie(c, a.tieDia);
    if (a.tieSpacing > floor + 1e-9) a = { ...a, tieSpacing: Math.max(floor, roundDown(a.tieSpacing - 0.025)) };
    else if (thicker) a = { ...a, tieDia: thicker, tieSpacing: Math.max(floor, Math.min(0.15, roundDown(tieMaxOf(Math.min(...layoutDias(a)), thicker, minDim)))) };
    else break;
    it++;
  }
  return { a, it };
}

/** 7.6.3, and 14.2.3 of the NTC with 1.5 times the aggregate. */
const clearFor = (set: Aci08Set) => (d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): boolean => clearWith(d, c, a, set.ntc ? 1.5 : 4 / 3);

function propose(d: ColumnDemand, c: ColumnContext, t: Aci08Mat, ast: number, most: number, dias: readonly number[], demands: Tuple[], pattern?: StackPlace['pattern'], short: (a: ColumnAdopted) => boolean = () => false): { layout: ColumnAdopted; iterations: number; exhausted?: true } {
  const clearOk = clearFor(t.set);
  const minDim = Math.min(d.b, d.h);
  const strong = (a: ColumnAdopted) => (!demands.length || utilOf(sectionOf(d, a, c), t, demands) <= 1 + 1e-6) && !short(a);
  const fits = (a: ColumnAdopted) => areaOf(a) >= ast - 1e-6 && areaOf(a) <= most + 1e-6 && clearOk(d, c, a) && strong(a);
  if (pattern) for (const inner of patternInner(pattern)) {
    for (const dia of [...dias].filter((x) => x <= pattern.maxDia).sort((p, q) => p - q)) {
      const a = withTies(c, t, { corner: dia, nx: pattern.nx, dx: dia, ny: pattern.ny, dy: dia, tieDia: 0, tieSpacing: 0, ...(inner ? { inner: { ...inner, dia } } : {}) }, dia, minDim);
      if (!fits(a)) continue;
      const s = shearFix(d, c, t, a);
      if (verifiesShear(d, c, t, s.a)) return { layout: s.a, iterations: s.it };
    }
  }
  let densest: ColumnAdopted | null = null;
  for (const inside of [false, true]) {
    const ok: Array<{ a: ColumnAdopted; it: number }> = [];
    for (const dia of dias) {
      let a = withTies(c, t, evenLayout(d, c, dia, tieOf(c, t.set, dia), PITCH), dia, minDim);
      if (!clearOk(d, c, a)) continue;
      const grow = (x: ColumnAdopted) => growColumn(d, x, c.cover, dia, (y) => clearOk(d, c, y) && areaOf(y) <= most + 1e-6, inside, c.aggregate);
      let it = 0;
      for (let guard = 0; guard < 40 && areaOf(a) < ast - 1e-6; guard++) { const g = grow(a); if (!g) break; a = g; }
      while (it < 24 && !strong(a)) {
        const g = grow(a);
        if (!g) break;
        a = g; it++;
      }
      if (!densest || areaOf(a) > areaOf(densest)) densest = a;
      if (!fits(a)) continue;
      const s = shearFix(d, c, t, a);
      ok.push({ a: s.a, it: it + s.it });
    }
    const pick = pickPractical(ok, (x) => areaOf(x.a), (x) => barCount(x.a), (x) => x.a.corner);
    if (pick) return { layout: pick.a, iterations: pick.it };
  }
  if (densest) return { layout: shearFix(d, c, t, densest).a, iterations: 0, exhausted: true };
  const dia = dias[dias.length - 1] ?? 25;
  return { layout: withTies(c, t, evenLayout(d, c, dia, tieOf(c, t.set, dia), 0.15), dia, minDim), iterations: 0, exhausted: true };
}

/** The least steel, cm², that carries the demands with the bars of an even layout scaled to it. */
function steelFor(d: ColumnDemand, c: ColumnContext, t: Aci08Mat, dias: readonly number[], demands: Tuple[], least: number, most: number): { ast: number; impossible: boolean } {
  const dia = dias.includes(16) ? 16 : dias[0] ?? 16, ref = evenLayout(d, c, dia, tieOf(c, t.set, dia), 0.2), sec = sectionOf(d, ref, c), area = areaOf(ref);
  const carries = (ast: number) => utilOf({ ...sec, bars: sec.bars.map((b) => ({ ...b, area: b.area * ast / area })) }, t, demands) <= 1;
  if (!demands.length || carries(least)) return { ast: least, impossible: false };
  if (!carries(most)) return { ast: most, impossible: true };
  let lo = least, hi = most;
  for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (carries(mid)) hi = mid; else lo = mid; }
  return { ast: hi, impossible: false };
}

export const columnRowForSet = (set: Aci08Set) => (d: ColumnDemand, c: ColumnContext, adopted: ColumnAdopted | undefined, fmt: Fmt, stack: StackPlace = {}): ColumnRow => {
  if (adopted?.eurocodeBends) adopted = { ...adopted, eurocodeBends: undefined };
  const { ref, ntc } = set, clearOk = clearFor(set), missing = missingForceCheck(d.missing, d.cases.length);
  if (missing) return unverifiedColumn(d, c, adopted, missing, !!adopted && clearOk(d, c, adopted), 'rcSheets.v.colSpacing');
  const t = aci08Mat(c.mat, set), Ag = d.b * d.h, minDim = Math.min(d.b, d.h);
  const sways = storeySways(d, set.swayIndex), k = swayFactor(d, 1);
  const klrSway = { x: k * d.lu / (0.3 * d.h), y: k * d.lu / (0.3 * d.b) };
  const swayFrom = ntc ? 0 : SWAY_LIMIT, swayAxes = { x: sways && klrSway.x > swayFrom, y: sways && klrSway.y > swayFrom };
  const deltaS = (combo: string) => (swayAxes.x || swayAxes.y ? aciDeltaS(d, combo).deltaS : 1);
  const unstable = d.cases.find((cs) => !Number.isFinite(deltaS(cs.combo)));
  if (unstable) return unverifiedColumn(d, c, adopted, check('rcSheets.v.swayStable', false, { clause: ref('10.10.7.4'), demand: `${unstable.combo} · ΣPu`, capacity: '< 0.75·ΣPc' }));
  const results: CaseResult[] = d.cases.map((cs) => {
    const magnified = swayMagnified(cs, deltaS(cs.combo), swayAxes);
    const x = axis(d, t, magnified, 'x'), y = axis(d, t, magnified, 'y');
    return { c: cs, magnified, x, y, tuples: eccentric(tuplesOf(magnified, x, y), d, t), ratio: 0 };
  });
  const deltaMax = Math.max(1, ...d.cases.map((cs) => deltaS(cs.combo))), second = set.secondOrder.of === 'sway' ? deltaMax : Math.max(1, ...results.map((r) => secondOrder(r)));
  const klrMost = Math.max(...(['x', 'y'] as const).map((s) => (sways ? klrSway[s] : d.lu / (0.3 * (s === 'x' ? d.h : d.b)))));
  const all = results.flatMap((r) => r.tuples), demands = governing(all), tension = !!c.seismic?.e060 || anyTension(d, all);

  const listed = listIn(c.diameters, COLUMN_BAR_RANGE), dias = listed.length ? listed : [...c.diameters].sort((p, q) => p - q);
  const lo = RHO_MIN * Ag * 1e4, cap = set.rhoMax * Ag * 1e4, most = Math.min(0.04, set.rhoMax) * Ag * 1e4;
  const { ast, impossible } = steelFor(d, c, t, dias, demands, lo, most);
  const system = set.id === 'e060' ? c.seismic?.e060 : undefined, axialRange = system && c.minMn ? columnAxialRange(d.cases) : undefined;
  const short = axialRange ? (x: ColumnAdopted) => columnLeastMn({ outline: { kind: 'rect', b: d.b, h: d.h }, bars: columnBars(d, x, c) }, t.fc, t.fy, axialRange) < c.minMn! - 1e-6 : undefined;
  let first = propose(d, c, t, ast, most, dias, demands, stack.pattern, short);
  if (system && !adopted) {
    const fits = (x: ColumnAdopted) => clearOk(d, c, x) && areaOf(x) <= most + 1e-6 && (!demands.length || utilOf(sectionOf(d, x, c), t, demands) <= 1 + 1e-6) && !short?.(x);
    let confined = confineColumn21(set, system, d, c, first.layout, fmt, fits);
    for (const dia of dias.filter((x) => x > Math.max(...layoutDias(first.layout)))) {
      if (confined.ok || first.exhausted) break;
      const thicker = propose(d, c, t, ast, most, dias.filter((x) => x >= dia), demands, stack.pattern, short);
      if (thicker.exhausted) break;
      const again = confineColumn21(set, system, d, c, thicker.layout, fmt, fits);
      if (again.ok) confined = again;
    }
    first = { ...first, layout: confined.layout, iterations: first.iterations + confined.iterations };
  }
  /** NTC 6.4.4.4.2.6 f: the hoops of the ends hold every bar past 0.3·Ag·f'c or 70 MPa. */
  const everyBar = !!ntc && (t.fc > 70 || d.cases.some((cs) => cs.pu > 0.3 * Ag * t.fc * 1000));
  const dressed = (x: ColumnAdopted): ColumnAdopted => (ntc ? { ...x, confined: everyBar && x.nx + x.ny > 0 ? { x: x.nx, y: x.ny } : undefined } : x);
  const proposed = dressed(first.layout), a = adopted ? dressed(adopted) : proposed, sec = sectionOf(d, a, c);
  const quake = system ? columnChapter21(set, system, d, c, a, fmt) : null;
  const evaluated = results.map((r) => governingColumnTuple(r.tuples, (q) => utilOf(sec, t, [q])));
  results.forEach((r, i) => { r.ratio = evaluated[i]!.ratio; });
  const ratio = Math.max(0, ...results.map((r) => r.ratio)), gov = results.reduce<CaseResult | undefined>((w, r) => (!w || r.ratio > w.ratio ? r : w), undefined);
  const area = areaOf(a);
  const rhoOk = area >= lo - 1e-6 && area <= cap + 1e-6;
  const spacingOk = clearOk(d, c, a), longest = Math.max(...layoutDias(a)), thinnest = Math.min(...layoutDias(a));
  const tieMax = tieMaxOf(thinnest, a.tieDia, minDim), tieLeast = set.tieDia(longest), tieDiaOk = a.tieDia >= tieLeast - 1e-9;
  const tiesSpaced = tieSpacingWithin(a.tieSpacing, tieFloorOf(c), tieMax), tieOk = tiesSpaced && tieDiaOk;
  const ct = crosstiesOf(d, a, c), ict = innerCrossties(d, a, c);
  const ctText = `${ct.x} (b) · ${ct.y} (h)${ict.x + ict.y ? ` · ${ict.x} (b, 2) · ${ict.y} (h, 2)` : ''}`;
  const sh = shearRatios(d, c, t, a, ct), shearX = Math.max(0, ...sh.map((x) => x.x)), shearY = Math.max(0, ...sh.map((x) => x.y));
  const well = (dia: number) => (c.cover * 1000 + a.tieDia >= dia), tensionLap = (dia: number) => tensionLapOf(ldOf(t, dia, false, well(dia)));
  const spliceOf = (dia: number) => (tension ? Math.max(tensionLap(dia), compressionLapOf(t, dia)) : compressionLapOf(t, dia));
  const mixed = stack.belowDia !== undefined && stack.belowDia > longest, splice = spliceOf(Math.max(longest, stack.belowDia ?? longest));
  const step = stackStep(stack.offset, stack.pattern, stackPattern(a)), stepLine = stepCheck(step, fmt, CRITERION);
  const spliceLabel = tension ? 'rcSheets.v.colSpliceT' : 'rcSheets.v.colSpliceC', spliceClause = ref(tension ? '12.15, 12.17' : '12.16, 12.17');

  const ends = ntc?.ends({ b: d.b, h: d.h, clear: d.lu, thinnest, fy: t.fy, ground: !!stack.onFooting || !stack.fromBelow });
  const hx = ends ? confinedTies(d, a, c).hx : 0, hxMost = everyBar ? 0.3 : 0.5, sides = [d.b, d.h].sort((p, q) => p - q) as [number, number];
  const both = ntc ? Math.max(0, ...sh.map(biaxialShear)) : 0, tiesLeast = ntc ? leastTies(d, t, a, ct) : 0;

  const verifications: CheckLine[] = [
    ...materialLimit(t, fmt),
    ...(ntc ? [check('rcSheets.aci08.v.size', sides[0] >= ntc.column.sideMin - 1e-9 && sides[1] / sides[0] <= ntc.column.aspect + 1e-9, { clause: '6.4.2.1.1', demand: `${fmt(sides[0] * 100, 0)} cm; ${fmt(sides[1] / sides[0], 1)}`, capacity: `≥ ${fmt(ntc.column.sideMin * 100, 0)} cm; ≤ ${ntc.column.aspect}` })] : []),
    check('rcSheets.v.biaxial', ratio <= 1 + 1e-6, { clause: ref('10.2, 10.3.6'), demand: gov?.c.combo ?? '', capacity: '', ratio }),
    ...(second > 1 + 1e-6 && Number.isFinite(set.secondOrder.most) ? [check(set.secondOrder.of === 'sway' ? 'rcSheets.aci08.v.swayLimit' : 'rcSheets.v.secondOrderLimit', second <= set.secondOrder.most + 1e-6, { clause: ref(set.secondOrder.clause), demand: `${set.secondOrder.of === 'sway' ? 'δs' : 'M₂/M₁'} = ${fmt(second, 2)}`, capacity: `≤ ${fmt(set.secondOrder.most, 1)}`, ratio: second / set.secondOrder.most })] : []),
    ...(set.slendernessMax ? [check('rcSheets.aci08.v.slenderness', klrMost <= set.slendernessMax + 1e-9, { clause: set.slendernessClause ?? '10.11.5', demand: `k·ℓu/r = ${fmt(klrMost, 1)}`, capacity: `≤ ${set.slendernessMax}`, ratio: klrMost / set.slendernessMax })] : []),
    check('rcSheets.v.rhoMin', area >= lo - 1e-6, { clause: ref('10.9.1'), demand: `${fmt(lo)} cm²`, capacity: `${fmt(area)} cm²`, ratio: area > 0 ? lo / area : Infinity }),
    check('rcSheets.v.rhoMax', area <= cap + 1e-6, { clause: ref('10.9.1'), demand: `${fmt(area / (Ag * 1e4) * 100)} %`, capacity: `≤ ${fmt(set.rhoMax * 100, 0)} %` }),
    ...(stack.fromBelow && set.rhoMax > 0.04 ? [check('rcSheets.aci08.v.rhoSplice', 2 * area <= cap + 1e-6, { clause: ref('10.9.1'), demand: `2 × ${fmt(area / (Ag * 1e4) * 100)} %`, capacity: `≤ ${fmt(set.rhoMax * 100, 0)} %` })] : []),
    check('rcSheets.v.colSpacing', spacingOk, { clause: ref('7.6.3'), capacity: ntc ? '≥ max(1.5·db; 40 mm; 1.5·dagg)' : '≥ max(1.5·db; 40 mm)' }),
    ...(!adopted && first.exhausted ? [check('rcSheets.v.colNoLayout', false, { clause: ref('10.9.1'), demand: `${fmt(Math.max(ast, lo))} cm²`, capacity: `≤ ${fmt(area)} cm²` })] : []),
    columnShearSummary(d.cases, sh, 'x', fmt, ref('11.2, 11.4')),
    columnShearSummary(d.cases, sh, 'y', fmt, ref('11.2, 11.4')),
    ...(both > 0 ? [check('rcSheets.aci08.v.shearBoth', both <= 1 + 1e-6, { clause: '5.5.3.9', demand: `Vux/φVnx + Vuy/φVny = ${fmt(both * 1.5, 2)}`, capacity: '≤ 1.5', ratio: both })] : []),
    ...(ntc ? [check('rcSheets.aci08.v.leastTies', tiesLeast <= 1 + 1e-6, { clause: '6.4.3.2.1', demand: "Av/s ≥ max(0.062·√f'c; 0.35)·bw/fyt", capacity: tieLabel(a), ratio: tiesLeast })] : []),
    check('rcSheets.v.tieDia', tieDiaOk, { clause: ref('7.10.5.1'), demand: `Ø${a.tieDia}`, capacity: `≥ Ø${tieLeast} (${set.tieText})` }),
    ...(!tieDiaOk && allowedTie(c, tieLeast) === null ? [check('rcSheets.v.tieList', false, { clause: ref('7.10.5.1'), demand: `≥ Ø${tieLeast}`, capacity: tieDiametersOf(c).map((x) => `Ø${x}`).join(' ') })] : []),
    check('rcSheets.v.tieSpacing', tiesSpaced, { clause: ref('7.10.5.2'), demand: `${fmt(a.tieSpacing * 100, 1)} cm`, capacity: `${fmt(tieFloorOf(c) * 100, 1)} ≤ s ≤ ${fmt(tieMax * 100, 1)} cm` }),
    check('rcSheets.v.crossties', true, { clause: ref('7.10.5.3'), demand: '≤ 150 mm', capacity: ctText }),
    ...(ends ? [check('rcSheets.aci08.v.endHoops', hx <= hxMost + 1e-6, { clause: '6.4.4.4.2.4, 6.4.4.4.2.6', demand: `Lo = ${fmt(ends.lo * 100, 0)} cm; so = ${fmt(Math.min(ends.so, a.tieSpacing) * 100, 1)} cm; hx = ${fmt(hx * 100, 0)} cm`, capacity: `hx ≤ ${fmt(hxMost * 100, 0)} cm` })] : []),
    ...(stack.fromBelow ? [check(spliceLabel, true, { clause: spliceClause, capacity: `${fmt(splice * 100, 0)} cm (Ø${mixed ? `${stack.belowDia}/` : ''}${longest})` })] : []),
    ...(stepLine ? [stepLine] : []),
    ...(quake?.checks ?? []),
  ];
  const ok = verifications.every((v) => v.ok), generous = isGenerous(verifications);

  const combos: ComboTable = {
    headers: ['Pu', 'Mux', 'Muy', 'Vx', 'Vy'],
    rows: results.map((r, i) => {
      const { tuple } = evaluated[i]!, worst = Math.max(r.ratio, sh[i]?.x ?? 0, sh[i]?.y ?? 0);
      return { combo: r.c.combo, values: [fmt(tuple.pu, 1), fmt(tuple.mx, 1), fmt(tuple.my, 1), fmt(r.c.vx ?? 0, 1), fmt(r.c.vy ?? 0, 1)], ratio: worst, ok: worst <= 1 + 1e-6, state: { n: tuple.pu, mx: tuple.mx, my: tuple.my, ratio: r.ratio } };
    }),
  };

  const swayStep: Step = !d.sway ? { label: 'rcSheets.s.nonSway', value: '' }
    : !sways ? { label: 'rcSheets.s.storeyBraced', formula: `Q = ΣPu·Δo/(Vus·ℓc) ≤ ${fmt(set.swayIndex)} (${ref('10.10.5.2')})`, value: `Q = ${fmt(d.sway.Q, 3)}`, ok: true }
    : d.sway.secondOrder ? { label: 'rcSheets.s.storeySecondOrder', formula: `Q > ${fmt(set.swayIndex)} (${ref('10.10.5.2')}); P-Delta (${ref('10.10.4')})`, value: `Q = ${fmt(d.sway.Q, 3)}` }
    : { label: 'rcSheets.s.storeySway', formula: `Q = ${fmt(d.sway.Q, 3)} > ${fmt(set.swayIndex)}; k = ${fmt(k, 2)}; k·ℓu/r = ${fmt(klrSway.x, 1)} · ${fmt(klrSway.y, 1)} > ${swayFrom} → M = Mns + δs·Ms (${ref('10.10.7')})`, value: `δs = ${fmt(deltaMax, 3)}`, ok: true };

  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.data',
      steps: [
        { label: 'rcSheets.s.section', formula: 'b × h', value: `${fmt(d.b * 100, 0)} × ${fmt(d.h * 100, 0)} cm` },
        ...materialSteps(t, fmt),
        { label: 'rcSheets.s.height', formula: 'ℓ · ℓu', value: `${fmt(d.length)} · ${fmt(d.lu)} m` },
        swayStep,
      ],
    },
    ...(gov ? [slenderSteps(gov, set, fmt)] : []),
    {
      title: 'rcSheets.g.interaction',
      steps: [
        ntc ? { label: 'rcSheets.aci08.s.leastEccentricity', formula: `e ≥ max(0.05·h; 20 mm) (${ref('10.3.6.2')})`, value: `${fmt(ntc.eccentricity(d.h) * 1000, 0)} · ${fmt(ntc.eccentricity(d.b) * 1000, 0)} mm` } : { label: 'rcSheets.aci08.s.axialCap', formula: `φPn,max = ${set.axialCap}·${fmt(set.phiTies)}·(0.85·f'c·(Ag − Ast) + fy·Ast) (${ref('10.3.6.2')})`, value: '' },
        { label: 'rcSheets.s.tuples', formula: gov?.x.slender || gov?.y.slender ? '(Pu, Mc,x, Mc,y)' : '(Pu, Mux, Muy) i · j', value: String(all.length) },
        { label: 'rcSheets.s.rhoReq', formula: 'ρ = As/Ag (Pu, Mux, Muy)', value: `${fmt(ast / (Ag * 1e4) * 100, 2)} % → ${fmt(ast)} cm²`, ok: !impossible },
        { label: 'rcSheets.s.rhoLimits', formula: `1 % ≤ ρ ≤ ${fmt(set.rhoMax * 100, 0)} % (${ref('10.9.1')})`, value: `${fmt(area / (Ag * 1e4) * 100, 2)} %`, ok: rhoOk },
        { label: 'rcSheets.s.adopted', formula: columnLabel(a), value: `${fmt(area)} cm²`, ok: rhoOk && ratio <= 1 + 1e-6 },
        { label: 'rcSheets.s.colSpacing', formula: ntc ? 'max(1.5·db; 40 mm; 1.5·dagg)' : 'max(1.5·db; 40 mm)', value: '', ok: spacingOk },
        { label: 'rcSheets.s.biaxial', formula: gov ? `${gov.c.combo}: Pu = ${fmt(evaluated[results.indexOf(gov)]!.tuple.pu, 1)} kN` : '—', value: fmt(ratio, 3), ok: ratio <= 1 + 1e-6 },
      ],
    },
    {
      title: 'rcSheets.g.ties',
      steps: [
        { label: 'rcSheets.s.tieDia', formula: `${set.tieText} (${ref('7.10.5.1')})`, value: `Ø${a.tieDia}`, ok: tieDiaOk },
        { label: 'rcSheets.s.tieSpacing', formula: `s ≤ min(16·db; 48·dbe; b) (${ref('7.10.5.2')})`, value: `${tieLabel(a)} ≤ ${fmt(tieMax * 100, 0)} cm`, ok: tiesSpaced },
        { label: 'rcSheets.s.crossties', formula: `≤ 150 mm (${ref('7.10.5.3')})`, value: ctText },
        { label: 'rcSheets.s.colShear', formula: 'φ·(Vc + Av·fyt·d/s) ≥ Vu', value: fmt(Math.max(shearX, shearY), 3), ok: shearX <= 1 + 1e-6 && shearY <= 1 + 1e-6 },
        { label: spliceLabel, formula: `${tension ? '1.3·ℓd' : '0.071·fy·db'} ≥ 300 mm (${spliceClause})`, value: `${fmt(splice * 100, 0)} cm` },
      ],
    },
    ...(quake ? [{ title: 'rcSheets.g.seismic21', steps: quake.steps }] : []),
    { title: 'rcSheets.g.proposal', steps: [...(ntc ? [{ label: 'rcSheets.aci08.s.ntcColumnScope', value: '' }] : []), adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'ρ → nØ → (Pu, Mux, Muy) ≤ 1; Vu ≤ φVn', value: String(first.iterations) }] },
  ];

  return {
    family: 'column', key: d.key, mat: c.mat, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, cover: c.cover, demand: d,
    req: { rho: ast / (Ag * 1e4), ast, impossible, governing: gov?.c.combo ?? '', compressionDominated: !tension, barsTension: tension },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : first.iterations,
    checks: { ratio, ok, area, spacingOk, tieOk, tieMax, crossties: { x: ct.x, y: ct.y, ...(a.confined && (system || a.confined.x > ct.x || a.confined.y > ct.y) ? { confined: a.confined } : {}), ...(ict.x + ict.y ? { inner: { x: ict.x, y: ict.y } } : {}) }, rhoOk, shearX, shearY },
    verifications, combos, status: ok ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    ...stockLapBasis([...c.diameters, ...layoutDias(a)], longest, spliceOf, tensionLap),
    ...(stack.fromBelow ? { lap: { length: splice, tension } } : {}),
    ...(ends ? { endHoops: { ...ends, so: Math.min(roundDown(ends.so, 0.005), a.tieSpacing) } } : {}),
    ...(stack.onFooting ? { onFooting: true as const } : {}),
    ...(step ? { step } : {}),
    ...(quake && 'confinement' in quake ? { confinement: quake.confinement } : {}),
    tieFloor: tieFloorOf(c),
    ...(c.aggregate !== undefined ? { aggregate: c.aggregate } : {}),
  };
};

function slenderSteps(g: CaseResult, set: Aci08Set, f: Fmt): StepGroup {
  const ax = (name: string, r: AxisResult): Step[] => [
    { label: 'rcSheets.s.slenderness', formula: `${name}: k = 1; ℓu/r ≤ 34 − 12·M1/M2${set.ntc ? '' : ' ≤ 40'} (${set.ref('10.10.1')})`, value: `${f(r.klr, 1)} ≤ ${f(r.lim, 1)}?`, ok: !r.slender },
    ...(r.slender ? [
      { label: 'rcSheets.aci08.s.euler', formula: `Pc = π²·EI/ℓu²; EI = 0.4·Ec·Ig/(1 + βdns) (${set.ref('10.10.6')})`, value: `${f(r.pc, 0)} kN · Cm = ${f(r.cm, 2)}` },
      { label: 'rcSheets.s.magnifier', formula: 'δns = Cm/(1 − Pu/(0.75·Pc)); Mc = δns·max(M2; Pu·' + (set.ntc ? 'max(0.05·h; 20 mm))' : '(15 + 0.03·h))'), value: `${f(r.delta, 3)} → ${f(r.total)} kN·m`, ok: Number.isFinite(r.delta) },
    ] : []),
  ];
  return { title: 'rcSheets.g.slenderness', steps: [{ label: 'rcSheets.s.governs', formula: '', value: g.c.combo }, ...ax('x', g.x), ...ax('y', g.y)] };
}
