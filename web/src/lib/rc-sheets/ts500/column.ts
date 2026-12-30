import { roundDown } from '../bars';
import { CRITERION } from '../criteria';
import { growColumn, layoutDias, pickPractical } from '../column-layout';
import { governingColumnTuple, columnShearSummary, stackPattern, unverifiedColumn, barCount, columnLabel, innerCrossties, patternInner, tieLabel, type ColumnContext, type ColumnDemand, type ColumnRow, type StackPlace } from '../column-row';
import type { Fmt } from '../format';
import { allowedTie, check, missingForceCheck, nextTie, ratioOf, tieDiametersOf, tieFloorOf, tieSpacingWithin, type CheckLine, type ColumnAdopted, type ComboTable, type Step, type StepGroup, isGenerous } from '../types';
import { columnLapOf, LAP_MAX_DIA, ts500Mat, type Ts500Mat } from './basis';
import { stockLapBasis, stackStep, stepCheck } from '../column-stack';
import {
  anyTension, areaOf, axis, betaSOf, clearOk, crosstiesOf, evenLayout, governing, MIN_DIA, RHO_LAPPED, RHO_MAX, RHO_MIN, sectionOf, shearRatios, SLENDER_MAX, SWAY_INDEX, SWAY_SHARE, tieDiaFor, tieMaxOf,
  tuplesOf, utilOf, wholeTension,
  type AxisResult, type CaseResult, type Tuple,
} from './column-design';
import { materialSteps } from './steps';
import { storeySways } from '../column-sway';

/** The smallest allowed tie the bars ask, or the thickest allowed. */
const tieOf = (c: ColumnContext, dia: number, lapped: boolean): number => allowedTie(c, tieDiaFor(dia, lapped)) ?? tieDiametersOf(c).at(-1)!;

function withTies(c: ColumnContext, a: ColumnAdopted, dia: number, lapped: boolean): ColumnAdopted {
  return { ...a, tieDia: tieOf(c, dia, lapped), tieSpacing: Math.max(tieFloorOf(c), roundDown(tieMaxOf(dia))) };
}

function shearFix(d: ColumnDemand, c: ColumnContext, t: Ts500Mat, a0: ColumnAdopted): { a: ColumnAdopted; it: number } {
  let a = a0, it = 0;
  for (let guard = 0; guard < 40; guard++) {
    const sh = shearRatios(d, c, t, a, crosstiesOf(d, a, c));
    if (sh.every((x) => x.x <= 1 + 1e-6 && x.y <= 1 + 1e-6)) break;
    it++;
    const floor = tieFloorOf(c), thicker = nextTie(c, a.tieDia);
    if (a.tieSpacing > floor + 1e-9) a = { ...a, tieSpacing: Math.max(floor, roundDown(a.tieSpacing - 0.025)) };
    else if (thicker) a = { ...a, tieDia: thicker, tieSpacing: Math.max(floor, Math.min(0.15, roundDown(tieMaxOf(Math.min(a.corner, a.dx, a.dy))))) };
    else break;
  }
  return { a, it };
}

function propose(d: ColumnDemand, c: ColumnContext, t: Ts500Mat, ast: number, rhoMax: number, dias: readonly number[], demands: Tuple[], lapped: boolean, pattern?: StackPlace['pattern']): { layout: ColumnAdopted; iterations: number; exhausted?: true } {
  const fits = (a: ColumnAdopted) => areaOf(a) >= ast - 1e-6 && areaOf(a) <= rhoMax + 1e-6 && clearOk(d, c, a) && crosstiesOf(d, a, c).ok && (!demands.length || utilOf(sectionOf(d, a, c), t, demands) <= 1 + 1e-6);
  if (pattern) for (const inner of patternInner(pattern)) {
    for (const dia of [...dias].filter((x) => x <= pattern.maxDia).sort((p, q) => p - q)) {
      const a = withTies(c, { corner: dia, nx: pattern.nx, dx: dia, ny: pattern.ny, dy: dia, tieDia: 0, tieSpacing: 0, ...(inner ? { inner: { ...inner, dia } } : {}) }, dia, lapped);
      if (!fits(a)) continue;
      const s = shearFix(d, c, t, a);
      if (shearRatios(d, c, t, s.a, crosstiesOf(d, s.a, c)).every((x) => x.x <= 1 + 1e-6 && x.y <= 1 + 1e-6)) return { layout: s.a, iterations: s.it };
    }
  }
  let densest: ColumnAdopted | null = null;
  for (const inside of [false, true]) {
    const ok: Array<{ a: ColumnAdopted; it: number }> = [];
    for (const dia of dias) {
      let a = withTies(c, evenLayout(d, c, dia, tieOf(c, dia, lapped), 0.3), dia, lapped);
      if (!clearOk(d, c, a)) continue;
      const grow = (x: ColumnAdopted) => growColumn(d, x, c.cover, dia, (y) => clearOk(d, c, y) && areaOf(y) <= rhoMax + 1e-6, inside, c.aggregate);
      let it = 0;
      for (let guard = 0; guard < 40 && areaOf(a) < ast - 1e-6; guard++) { const g = grow(a); if (!g) break; a = g; }
      while (demands.length && utilOf(sectionOf(d, a, c), t, demands) > 1 + 1e-6 && it < 24) {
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
  return { layout: withTies(c, evenLayout(d, c, dia, tieOf(c, dia, lapped), 0.15), dia, lapped), iterations: 0, exhausted: true };
}

export function columnRow(d: ColumnDemand, c: ColumnContext, adopted: ColumnAdopted | undefined, fmt: Fmt, stack: StackPlace = {}): ColumnRow {
  if (adopted?.eurocodeBends) adopted = { ...adopted, eurocodeBends: undefined };
  const missing = missingForceCheck(d.missing, d.cases.length);
  if (missing) return unverifiedColumn(d, c, adopted, missing, !!adopted && clearOk(d, c, adopted), 'rcSheets.v.colSpacing');
  const t = ts500Mat(c.mat);
  const Ag = d.b * d.h;
  const sways = storeySways(d, SWAY_INDEX);
  const moves = sways && !d.sway!.secondOrder, lapped = !!stack.fromBelow;
  const share = (combo: string): number => {
    const s = moves ? d.sway!.byCombo[combo] : undefined;
    return !s ? 0 : s.sumPc > 0 ? s.sumPu / s.sumPc : Infinity;
  };
  const betaS = (combo: string): number => betaSOf(share(combo));
  const unstable = d.cases.find(cs => !Number.isFinite(betaS(cs.combo)));
  if (unstable) return unverifiedColumn(d, c, adopted, check('rcSheets.ts500.v.swayStable', false, { clause: '7.6.2.5', demand: `${unstable.combo} · 1.3·ΣNd`, capacity: '< ΣNk' }));
  const results: CaseResult[] = d.cases.map((cs) => {
    const storey = { sway: moves, betaS: betaS(cs.combo) }, x = axis(d, t, cs, 'x', storey), y = axis(d, t, cs, 'y', storey);
    return { c: cs, x, y, tuples: tuplesOf(cs, x, y), ratio: 0 };
  });
  const swayest = d.cases.reduce<string | undefined>((w, cs) => (w === undefined || share(cs.combo) > share(w) ? cs.combo : w), undefined), shareMost = swayest === undefined ? 0 : share(swayest);
  const betaMax = Math.max(1, ...d.cases.map((cs) => betaS(cs.combo)));
  const all = results.flatMap((r) => r.tuples);
  const demands = governing(all);
  const puMax = Math.max(0, ...d.cases.map((cs) => cs.pu));
  const nLimit = 0.9 * t.fcd * Ag * 1000;
  const lambdaMax = Math.max(0, ...results.flatMap((r) => [r.x.lambda, r.y.lambda]));
  const tension = anyTension(d, all);

  const pool = c.diameters.filter((x) => x >= MIN_DIA && x <= LAP_MAX_DIA);
  const dias = pool.length ? pool : c.diameters.filter((x) => x >= 12 && x <= 32);
  const refDia = dias.includes(16) ? 16 : dias[0] ?? 16;
  const ref = evenLayout(d, c, refDia, tieOf(c, refDia, lapped), 0.2);
  const refArea = areaOf(ref);
  const ratioAt = (ast: number) => {
    const sec = sectionOf(d, ref, c);
    return utilOf({ ...sec, bars: sec.bars.map((b) => ({ ...b, area: b.area * ast / refArea })) }, t, demands);
  };
  const rhoLeast = Math.max(RHO_MIN, wholeTension(d, all) ? (1.5 * t.fctd) / t.fyd : 0);
  const lo0 = rhoLeast * Ag * 1e4, cap = RHO_MAX * Ag * 1e4, lapCap = RHO_LAPPED * Ag * 1e4, hi0 = lapped ? Math.min(cap, lapCap / 2) : cap;
  let ast = lo0, impossible = false;
  if (demands.length && ratioAt(lo0) > 1) {
    if (ratioAt(hi0) > 1) { impossible = true; ast = hi0; }
    else {
      let lo = lo0, hi = hi0;
      for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (ratioAt(mid) <= 1) hi = mid; else lo = mid; }
      ast = hi;
    }
  }
  const first = propose(d, c, t, ast, hi0, dias, demands, lapped, stack.pattern);
  const proposed = first.layout;
  const a = adopted ?? proposed;
  const sec = sectionOf(d, a, c);
  const evaluated = results.map(r => governingColumnTuple(r.tuples, q => utilOf(sec, t, [q])));
  results.forEach((r, i) => { r.ratio = evaluated[i]!.ratio; });
  const ratio = Math.max(0, ...results.map((r) => r.ratio));
  const gov = results.reduce<CaseResult | undefined>((w, r) => (!w || r.ratio > w.ratio ? r : w), undefined);
  const area = areaOf(a);
  const rhoOk = area >= lo0 - 1e-6 && area <= cap + 1e-6 && (!lapped || 2 * area <= lapCap + 1e-6);
  const spacingOk = clearOk(d, c, a);
  const longest = Math.max(...layoutDias(a)), thinnest = Math.min(...layoutDias(a));
  const tieMax = tieMaxOf(thinnest);
  const tieLeast = tieDiaFor(longest, lapped), tieClause = lapped ? '7.4.1, 9.2.5a' : '7.4.1', tieDiaOk = a.tieDia >= tieLeast;
  const tiesSpaced = tieSpacingWithin(a.tieSpacing, tieFloorOf(c), tieMax);
  const tieOk = tiesSpaced && tieDiaOk;
  const ct = crosstiesOf(d, a, c), ict = innerCrossties(d, a, c);
  const ctText = `${ct.x} (b) · ${ct.y} (h)${ict.x + ict.y ? ` · ${ict.x} (b, 2) · ${ict.y} (h, 2)` : ''}`;
  const sh = shearRatios(d, c, t, a, ct);
  const shearX = Math.max(0, ...sh.map((x) => x.x)), shearY = Math.max(0, ...sh.map((x) => x.y));
  const spliceOf = (dia: number) => columnLapOf(t, dia, tension), lapDia = Math.max(longest, stack.belowDia ?? longest);
  const mixed = stack.belowDia !== undefined && stack.belowDia > longest;
  const splice = spliceOf(lapDia);
  const step = stackStep(stack.offset, stack.pattern, stackPattern(a));
  const minDim = Math.min(d.b, d.h);

  const verifications: CheckLine[] = [
    check('rcSheets.v.biaxial', ratio <= 1 + 1e-6, { clause: '7.1', demand: gov?.c.combo ?? '', capacity: '', ratio }),
    check('rcSheets.ts500.v.axialLimit', puMax <= nLimit + 1e-6, { clause: '7.4.1', demand: `${fmt(puMax)} kN`, capacity: `${fmt(nLimit)} kN`, ratio: ratioOf(puMax, nLimit) }),
    check('rcSheets.ts500.v.colSize', minDim >= 0.25 - 1e-6, { clause: '7.4.1', demand: `${fmt(minDim * 100, 0)} cm`, capacity: '≥ 25 cm' }),
    check('rcSheets.v.rhoMin', area >= lo0 - 1e-6, { clause: rhoLeast > RHO_MIN ? '7.4.2' : '7.4.1', demand: `${fmt(lo0)} cm²`, capacity: `${fmt(area)} cm²`, ratio: ratioOf(lo0, area) }),
    check('rcSheets.v.rhoMax', area <= cap + 1e-6, { clause: '7.4.1', demand: `${fmt(area / (Ag * 1e4) * 100)} %`, capacity: '≤ 4 %' }),
    ...(lapped ? [check('rcSheets.aci08.v.rhoSplice', 2 * area <= lapCap + 1e-6, { clause: '7.4.1', demand: `2 × ${fmt(area / (Ag * 1e4) * 100)} %`, capacity: '≤ 6 %' })] : []),
    check('rcSheets.v.colMinBar', thinnest >= MIN_DIA, { clause: '7.4.1', demand: `Ø${thinnest}`, capacity: `≥ Ø${MIN_DIA}` }),
    check('rcSheets.v.colSpacing', spacingOk, { clause: '9.5.2', capacity: '≥ max(1.5·Ø; 40 mm; 4/3·dagg)' }),
    ...(!adopted && first.exhausted ? [check('rcSheets.v.colNoLayout', false, { clause: '7.4, 7.4.1', demand: `${fmt(Math.max(ast, lo0))} cm²`, capacity: `≤ ${fmt(area)} cm²` })] : []),
    ...(moves ? [check('rcSheets.ts500.v.swayStable', shareMost <= SWAY_SHARE + 1e-9, { clause: '7.6.2.5', demand: `${swayest} · ΣNd/ΣNk = ${fmt(shareMost, 3)}`, capacity: `≤ ${SWAY_SHARE}`, ratio: shareMost / SWAY_SHARE })] : []),
    check('rcSheets.v.slenderMax', lambdaMax <= SLENDER_MAX + 1e-9, { clause: '7.6.1', demand: `ℓk/i = ${fmt(lambdaMax, 1)}`, capacity: `≤ ${SLENDER_MAX}` }),
    columnShearSummary(d.cases, sh, 'x', fmt, '8.1'),
    columnShearSummary(d.cases, sh, 'y', fmt, '8.1'),
    check('rcSheets.v.tieDia', tieDiaOk, { clause: tieClause, demand: `Ø${a.tieDia}`, capacity: `≥ Ø${longest}/3 → Ø${tieLeast}` }),
    ...(!tieDiaOk && allowedTie(c, tieLeast) === null ? [check('rcSheets.v.tieList', false, { clause: tieClause, demand: `≥ Ø${tieLeast}`, capacity: tieDiametersOf(c).map((x) => `Ø${x}`).join(' ') })] : []),
    check('rcSheets.v.tieSpacing', tiesSpaced, { clause: '7.4.1', demand: `${fmt(a.tieSpacing * 100, 1)} cm`, capacity: `${fmt(tieFloorOf(c) * 100, 1)} ≤ s ≤ ${fmt(tieMax * 100, 1)} cm` }),
    check('rcSheets.v.crossties', ct.ok, { clause: '7.4.1', demand: '≤ 30 cm', capacity: ctText }),
    ...(lapped && lapDia > LAP_MAX_DIA ? [check('rcSheets.ts500.v.lapDia', false, { clause: '9.2.6a', demand: `Ø${lapDia}`, capacity: `≤ Ø${LAP_MAX_DIA}` })] : []),
    ...(lapped ? [check(tension ? 'rcSheets.v.colSpliceTension' : 'rcSheets.v.colSpliceC', true, { clause: '9.2.7', capacity: `${fmt(splice * 100, 0)} cm (Ø${mixed ? `${stack.belowDia}/` : ''}${longest})` })] : []),
    ...((x) => (x ? [x] : []))(stepCheck(step, fmt, CRITERION)),
  ];
  const ok = verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);

  const combos: ComboTable = {
    headers: ['Nd', 'Mx', 'My', 'Vx', 'Vy'],
    rows: results.map((r, i) => {
      const tu = evaluated[i]!.tuple;
      const rr = Math.max(r.ratio, sh[i]?.x ?? 0, sh[i]?.y ?? 0);
      return { combo: r.c.combo, values: [fmt(tu.pu, 1), fmt(tu.mx, 1), fmt(tu.my, 1), fmt(r.c.vx ?? 0, 1), fmt(r.c.vy ?? 0, 1)], ratio: rr, ok: rr <= 1 + 1e-6, state: { n: tu.pu, mx: tu.mx, my: tu.my, ratio: r.ratio } };
    }),
  };

  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.data',
      steps: [
        { label: 'rcSheets.s.section', formula: 'b × h', value: `${fmt(d.b * 100, 0)} × ${fmt(d.h * 100, 0)} cm` },
        ...materialSteps(t, fmt),
        { label: 'rcSheets.s.height', formula: 'L · ℓn', value: `${fmt(d.length)} · ${fmt(d.lu)} m` },
        { label: 'rcSheets.s.psi', formula: 'α1 · α2', value: `${fmt(d.psiTop)} · ${fmt(d.psiBot)}` },
        { label: 'rcSheets.ts500.v.axialLimit', formula: 'Nd ≤ 0.9·fcd·Ac (7.4.1)', value: `${fmt(puMax, 1)} ≤ ${fmt(nLimit, 1)} kN`, ok: puMax <= nLimit + 1e-6 },
        !d.sway ? { label: 'rcSheets.s.nonSway', value: '' }
          : !sways ? { label: 'rcSheets.s.storeyBraced', formula: 'φ = 1.5·ΣNd·Δi/(Vfi·ℓi) ≤ 0.05 (7.13)', value: `φ = ${fmt(1.5 * d.sway.Q, 3)}`, ok: true }
          : d.sway.secondOrder ? { label: 'rcSheets.s.storeySecondOrder', formula: '7.6.1; P-Delta', value: `φ = ${fmt(1.5 * d.sway.Q, 3)}` }
          : { label: 'rcSheets.ts500.s.storeySway', formula: `φ = 1.5·ΣNd·Δi/(Vfi·ℓi) = ${fmt(1.5 * d.sway.Q, 3)} > 0.05 (7.13); βs = 1/(1 − 1.3·ΣNd/ΣNk) (7.27)`, value: `βs = ${fmt(betaMax, 3)}`, ok: true },
      ],
    },
    ...(gov ? [slenderSteps(gov, moves, fmt)] : []),
    {
      title: 'rcSheets.g.interaction',
      steps: [
        { label: 'rcSheets.ts500.s.method', formula: 'εcu = 3 ‰; 0.85·fcd (a = k1·c); σs = Es·εs ≤ fyd (7.1)', value: '' },
        { label: 'rcSheets.s.tuples', formula: (gov?.x.slender || gov?.y.slender) ? '(Nd, β·Mx, β·My), M ≥ Nd·emin' : '(Nd, Mx, My) i · j, M ≥ Nd·emin', value: String(all.length) },
        { label: 'rcSheets.ts500.s.emin', formula: 'emin = 15 mm + 0.03·h', value: `${fmt((gov?.x.emin ?? 0) * 1000, 0)} · ${fmt((gov?.y.emin ?? 0) * 1000, 0)} mm` },
        { label: 'rcSheets.s.rhoReq', formula: 'ρ = Ast/Ac (Nd, Mx, My)', value: `${fmt(ast / (Ag * 1e4) * 100, 2)} % → ${fmt(ast)} cm²`, ok: !impossible },
        { label: 'rcSheets.s.rhoLimits', formula: '0.01 ≤ ρ ≤ 0.04', value: `${fmt(area / (Ag * 1e4) * 100, 2)} %`, ok: rhoOk },
        { label: 'rcSheets.s.adopted', formula: columnLabel(a), value: `${fmt(area)} cm²`, ok: rhoOk && ratio <= 1 + 1e-6 },
        { label: 'rcSheets.s.colSpacing', formula: 'max(1.5·Ø; 40 mm; 4/3·dagg) (9.5.2)', value: '', ok: spacingOk },
        { label: 'rcSheets.s.biaxial', formula: gov ? `${gov.c.combo}: Nd = ${fmt(evaluated[results.indexOf(gov)]!.tuple.pu, 1)} kN` : '—', value: `${fmt(ratio, 3)}`, ok: ratio <= 1 + 1e-6 },
      ],
    },
    {
      title: 'rcSheets.g.ties',
      steps: [
        { label: 'rcSheets.s.tieDia', formula: lapped ? 'Øt ≥ max(Øl,max/3; Ø8) (7.4.1, 9.2.5a)' : 'Øt ≥ Øl,max/3 (7.4.1)', value: `Ø${a.tieDia}`, ok: tieDiaOk },
        { label: 'rcSheets.s.tieSpacing', formula: 's ≤ min(12·Øl,min; 200 mm) (7.4.1)', value: `${tieLabel(a)} ≤ ${fmt(tieMax * 100, 0)} cm`, ok: a.tieSpacing <= tieMax + 1e-6 },
        { label: 'rcSheets.s.crossties', formula: 's ≤ 300 mm (7.4.1)', value: ctText, ok: ct.ok },
        { label: 'rcSheets.s.colShear', formula: 'Vr = 0.8·Vcr(Nd) + Asw·fywd·d/s ≤ 0.22·fcd·bw·d', value: `${fmt(Math.max(shearX, shearY), 3)}`, ok: shearX <= 1 + 1e-6 && shearY <= 1 + 1e-6 },
        { label: tension ? 'rcSheets.v.colSpliceTension' : 'rcSheets.v.colSpliceC', formula: tension ? 'ℓo = 1.5·lb (9.2.7c)' : 'ℓo = max(lb; 300 mm) (9.2.7b)', value: `${fmt(splice * 100, 0)} cm` },
      ],
    },
    {
      title: 'rcSheets.g.proposal',
      steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'ρ → nØ → (Nd, Mx, My) ≤ 1; Vd ≤ Vr', value: String(first.iterations) }],
    },
  ];

  return {
    family: 'column', key: d.key, mat: c.mat, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, cover: c.cover, demand: d,
    req: { rho: ast / (Ag * 1e4), ast, impossible, governing: gov?.c.combo ?? '', compressionDominated: !tension, barsTension: tension },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : first.iterations,
    checks: { ratio, ok, area, spacingOk, tieOk, tieMax, crossties: { x: ct.x, y: ct.y, ...(ict.x + ict.y ? { inner: { x: ict.x, y: ict.y } } : {}) }, rhoOk, shearX, shearY },
    verifications, combos,
    status: ok ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    ...stockLapBasis([...c.diameters, ...layoutDias(a)], longest, spliceOf, dia => columnLapOf(t, dia, true)),
    ...(stack.fromBelow ? { lap: { length: splice, tension } } : {}),
    ...(stack.onFooting ? { onFooting: true as const } : {}),
    ...(step ? { step } : {}),
    tieFloor: tieFloorOf(c),
    ...(c.aggregate !== undefined ? { aggregate: c.aggregate } : {}),
  };
}

function slenderSteps(g: CaseResult, moves: boolean, f: Fmt): StepGroup {
  const ax = (name: string, r: AxisResult): Step[] => [
    { label: 'rcSheets.s.slenderness', formula: `${name}: k = ${f(r.k, 2)} (${moves ? '7.15' : '7.14'}); ℓk/i = ℓk/(0.3·h) (7.6.2.3)`, value: `${f(r.lambda, 1)} ≤ ${f(r.lim, 1)}?`, ok: !r.slender },
    { label: 'rcSheets.ts500.s.limit', formula: moves ? 'λ ≤ 22 (7.18)' : 'λ ≤ 34 − 12·M1/M2 ≤ 40 (7.17)', value: `M1 = ${f(r.m1)} · M2 = ${f(r.m2)} kN·m` },
    ...(r.slender ? [{ label: 'rcSheets.s.magnifier', formula: `β = Cm/(1 − 1.3·Nd/Nk) ≥ 1 (7.24); Nk = π²·0.4·Ec·Ic/((1 + Rm)·ℓk²)${moves ? `; Md = ${r.both ? 'β·βs·M2' : 'max(β; βs)·M2'} (7.6.2.5)` : ''}`, value: `Cm = ${f(r.cm, 2)} · Nk = ${f(r.nk, 0)} kN · β = ${f(r.beta, 3)}` }] : []),
  ];
  return { title: 'rcSheets.g.slenderness', steps: [{ label: 'rcSheets.s.governs', formula: '', value: g.c.combo }, ...ax('x', g.x), ...ax('y', g.y)] };
}
