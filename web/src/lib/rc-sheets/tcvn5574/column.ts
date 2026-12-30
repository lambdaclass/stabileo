import { roundDown } from '../bars';
import { CRITERION, withCriterion } from '../criteria';
import { growColumn, layoutDias, pickPractical } from '../column-layout';
import { barCount, columnArea, columnLabel, columnShearSummary, governingColumnTuple, innerCrossties, patternInner, stackPattern, tieLabel, unverifiedColumn, type ColumnContext, type ColumnDemand, type ColumnRow, type StackPlace } from '../column-row';
import { stackStep, stepCheck, stockLapBasis } from '../column-stack';
import { storeySways } from '../column-sway';
import type { Fmt } from '../format';
import { anyTension, evenLayout, sectionOf, utilOf } from '../nbr6118/column-design';
import { allowedTie, check, isGenerous, missingForceCheck, nextTie, tieDiametersOf, tieFloorOf, tieSpacingWithin, type CheckLine, type ColumnAdopted, type ComboTable, type Step, type StepGroup } from '../types';
import { lapOf, tcvnMat, type TcvnMat } from './basis';
import {
  clearOk, crosstiesOf, lambdaOf, layoutUtil, leastBars, lengthFactor, MAX_PITCH, resultsOf, shearRatios, SWAY_Q, SWAY_Q_MAX, tieDiaFor, tieMaxOf,
  type CaseResult, type Sway, type TcvnAxis,
} from './column-design';
import { materialSteps } from './steps';

/** The sheets' criteria: 5 % of steel at most, proposals up to 4 %, bars of 12 mm or more. */
const RHO_MAX = 0.05, RHO_PROPOSE = 0.04, MIN_DIA = 12;
/** 10.2.2: ℓ0/i of a building's column. */
const LAMBDA_MAX = 120;

const tieOf = (c: ColumnContext, dia: number): number => allowedTie(c, tieDiaFor(dia)) ?? tieDiametersOf(c).at(-1)!;

const withTies = (d: ColumnDemand, c: ColumnContext, a: ColumnAdopted, dia: number): ColumnAdopted =>
  ({ ...a, tieDia: tieOf(c, dia), tieSpacing: Math.max(tieFloorOf(c), roundDown(Math.min(0.3, tieMaxOf(d, a).s))) });

const shearHolds = (d: ColumnDemand, c: ColumnContext, t: TcvnMat, a: ColumnAdopted) =>
  shearRatios(d, c, t, a, crosstiesOf(d, a, c)).every((x) => x.x <= 1 + 1e-6 && x.y <= 1 + 1e-6);

function shearFix(d: ColumnDemand, c: ColumnContext, t: TcvnMat, a0: ColumnAdopted): { a: ColumnAdopted; it: number } {
  let a: ColumnAdopted = { ...a0, tieSpacing: Math.max(tieFloorOf(c), Math.min(a0.tieSpacing, roundDown(tieMaxOf(d, a0).s))) }, it = 0;
  for (let guard = 0; guard < 40 && !shearHolds(d, c, t, a); guard++) {
    it++;
    const floor = tieFloorOf(c), thicker = nextTie(c, a.tieDia);
    if (a.tieSpacing > floor + 1e-9) a = { ...a, tieSpacing: Math.max(floor, roundDown(a.tieSpacing - 0.025)) };
    else if (thicker) a = { ...a, tieDia: thicker, tieSpacing: Math.max(floor, Math.min(0.15, roundDown(tieMaxOf(d, a).s))) };
    else break;
  }
  return { a, it };
}

interface Need { ast: number; most: number; dias: readonly number[]; loaded: boolean }

function propose(d: ColumnDemand, c: ColumnContext, t: TcvnMat, sway: Sway, need: Need, pattern?: StackPlace['pattern']): { layout: ColumnAdopted; iterations: number; exhausted?: true } {
  const { ast, most, dias, loaded } = need;
  const strong = (a: ColumnAdopted) => !loaded || layoutUtil(d, c, t, a, sway) <= 1 + 1e-6;
  const fits = (a: ColumnAdopted) => columnArea(a) >= ast - 1e-6 && columnArea(a) <= most + 1e-6 && clearOk(d, c, a) && crosstiesOf(d, a, c).ok && strong(a);
  if (pattern) for (const inner of patternInner(pattern)) {
    for (const dia of [...dias].filter((x) => x <= pattern.maxDia).sort((p, q) => p - q)) {
      const a = withTies(d, c, { corner: dia, nx: pattern.nx, dx: dia, ny: pattern.ny, dy: dia, tieDia: 0, tieSpacing: 0, ...(inner ? { inner: { ...inner, dia } } : {}) }, dia);
      if (!fits(a)) continue;
      const s = shearFix(d, c, t, a);
      if (shearHolds(d, c, t, s.a)) return { layout: s.a, iterations: s.it };
    }
  }
  let densest: ColumnAdopted | null = null;
  for (const inside of [false, true]) {
    const ok: Array<{ a: ColumnAdopted; it: number }> = [];
    for (const dia of dias) {
      let a = withTies(d, c, evenLayout(d, c, dia, tieOf(c, dia), 0.3), dia);
      if (!clearOk(d, c, a)) continue;
      const grow = (x: ColumnAdopted) => growColumn(d, x, c.cover, dia, (y) => clearOk(d, c, y) && columnArea(y) <= most + 1e-6, inside, c.aggregate);
      let it = 0;
      for (let guard = 0; guard < 40 && columnArea(a) < ast - 1e-6; guard++) { const g = grow(a); if (!g) break; a = g; }
      while (!strong(a) && it < 24) { const g = grow(a); if (!g) break; a = g; it++; }
      if (!densest || columnArea(a) > columnArea(densest)) densest = a;
      if (!fits(a)) continue;
      let s = shearFix(d, c, t, a);
      for (; !strong(s.a) && it < 24; it++) { const g = grow(s.a); if (!g) break; s = shearFix(d, c, t, g); }
      ok.push({ a: s.a, it: it + s.it });
    }
    const pick = pickPractical(ok, (x) => columnArea(x.a), (x) => barCount(x.a), (x) => x.a.corner);
    if (pick) return { layout: pick.a, iterations: pick.it };
  }
  const dia = dias.at(-1) ?? 25;
  return { layout: shearFix(d, c, t, densest ?? withTies(d, c, evenLayout(d, c, dia, tieOf(c, dia), 0.15), dia)).a, iterations: 0, exhausted: true };
}

export function columnRow(d: ColumnDemand, c: ColumnContext, adopted: ColumnAdopted | undefined, fmt: Fmt, stack: StackPlace = {}): ColumnRow {
  if (adopted?.eurocodeBends) adopted = { ...adopted, eurocodeBends: undefined };
  const missing = missingForceCheck(d.missing, d.cases.length);
  if (missing) return unverifiedColumn(d, c, adopted, missing, !!adopted && clearOk(d, c, adopted), 'rcSheets.v.colSpacing');
  const sways = storeySways(d, SWAY_Q) && !d.sway?.secondOrder;
  const sway: Sway = { sways, factor: (combo) => (sways ? 1 / (1 - Math.min(SWAY_Q_MAX, d.sway!.byCombo[combo]?.Q ?? 0)) : 1) };
  if (sways && d.sway!.Q > SWAY_Q_MAX + 1e-9) return unverifiedColumn(d, c, adopted, check('rcSheets.v.swayStable', false, { clause: withCriterion('8.1.2.4'), demand: `Q = ${fmt(d.sway!.Q, 3)}`, capacity: '≤ 1/3' }));
  const t = tcvnMat(c.mat, true);
  const Ag = d.b * d.h;
  const lambda = lambdaOf(d, sways);

  const pool = c.diameters.filter((x) => x >= MIN_DIA && x <= 40), dias = pool.length ? pool : c.diameters;
  const refDia = dias.includes(16) ? 16 : dias[0] ?? 16;
  const ref = evenLayout(d, c, refDia, tieOf(c, refDia), 0.2), refArea = columnArea(ref);
  const ratioAt = (ast: number) => layoutUtil(d, c, t, ref, sway, ast / refArea);
  const lo0 = leastBars(d, lambda), hi0 = RHO_PROPOSE * Ag * 1e4, cap = RHO_MAX * Ag * 1e4;
  let ast = lo0, impossible = false;
  if (ratioAt(lo0) > 1) {
    if (ratioAt(hi0) > 1) { impossible = true; ast = hi0; }
    else {
      let lo = lo0, hi = hi0;
      for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (ratioAt(mid) <= 1) hi = mid; else lo = mid; }
      ast = hi;
    }
  }
  const first = propose(d, c, t, sway, { ast, most: hi0, dias, loaded: d.cases.length > 0 }, stack.pattern);
  const proposed = first.layout, a = adopted ?? proposed;
  const sec = sectionOf(d, a, c), results = resultsOf(d, t, sec.bars, sway);
  const stable = results.every((r) => r.x.stable && r.y.stable);
  const evaluated = results.map((r) => (r.x.stable && r.y.stable ? governingColumnTuple(r.tuples, (q) => utilOf(sec, t, [q])) : { tuple: { pu: r.c.pu, mx: Math.max(Math.abs(r.c.mxTop), Math.abs(r.c.mxBot)), my: Math.max(Math.abs(r.c.myTop), Math.abs(r.c.myBot)) }, ratio: Infinity }));
  const ratio = Math.max(0, ...evaluated.map((x) => x.ratio));
  const govAt = evaluated.reduce((w, x, i) => (w < 0 || x.ratio > evaluated[w]!.ratio ? i : w), -1);
  const gov = govAt >= 0 ? results[govAt] : undefined;
  const tension = anyTension(d, results.flatMap((r) => r.tuples).filter((q) => Number.isFinite(q.mx) && Number.isFinite(q.my))) || !stable;
  const area = columnArea(a), rhoOk = area >= lo0 - 1e-6 && area <= cap + 1e-6;
  const spacingOk = clearOk(d, c, a);
  const longest = Math.max(...layoutDias(a)), thinnest = Math.min(...layoutDias(a));
  const tieMax = tieMaxOf(d, a), tieDiaOk = a.tieDia >= tieDiaFor(longest) - 1e-9;
  const tiesSpaced = tieSpacingWithin(a.tieSpacing, tieFloorOf(c), tieMax.s);
  const ct = crosstiesOf(d, a, c), ict = innerCrossties(d, a, c);
  const ctText = `${ct.x} (b) · ${ct.y} (h)${ict.x + ict.y ? ` · ${ict.x} (b, 2) · ${ict.y} (h, 2)` : ''}`;
  const sh = shearRatios(d, c, t, a, ct);
  const shearX = Math.max(0, ...sh.map((x) => x.x)), shearY = Math.max(0, ...sh.map((x) => x.y));
  const spliceOf = (dia: number) => lapOf(t, dia, tension, 1);
  const mixed = stack.belowDia !== undefined && stack.belowDia > longest;
  const splice = spliceOf(Math.max(longest, stack.belowDia ?? longest));
  const step = stackStep(stack.offset, stack.pattern, stackPattern(a));
  const pct = (x: number) => fmt(x / (Ag * 1e4) * 100, 2);

  const verifications: CheckLine[] = [
    check('rcSheets.v.biaxial', ratio <= 1 + 1e-6, { clause: '8.1.2', demand: gov?.c.combo ?? '', capacity: '', ratio }),
    ...(stable ? [] : [check('rcSheets.tcvn5574.v.ncr', false, { clause: '8.1.2.4', demand: results.filter((r) => !r.x.stable || !r.y.stable).map((r) => r.c.combo).join(', '), capacity: 'N < Ncr' })]),
    check('rcSheets.tcvn5574.v.slenderness', lambda <= LAMBDA_MAX + 1e-9, { clause: '10.2.2', demand: `ℓ0/i = ${fmt(lambda, 1)}`, capacity: `≤ ${LAMBDA_MAX}`, ratio: lambda / LAMBDA_MAX }),
    check('rcSheets.v.rhoMin', area >= lo0 - 1e-6, { clause: '10.3.3', demand: `${fmt(lo0)} cm²`, capacity: `${fmt(area)} cm²`, ratio: area > 0 ? lo0 / area : Infinity }),
    check('rcSheets.v.rhoMax', area <= cap + 1e-6, { clause: withCriterion(), demand: `${pct(area)} %`, capacity: `≤ ${fmt(RHO_MAX * 100, 0)} %` }),
    check('rcSheets.is456.v.barDia', thinnest >= MIN_DIA, { clause: withCriterion(), demand: `Ø${thinnest}`, capacity: `≥ Ø${MIN_DIA}` }),
    check('rcSheets.v.colSpacing', spacingOk, { clause: '10.3.2', capacity: '≥ max(50 mm; Ø)' }),
    ...(!adopted && first.exhausted ? [check('rcSheets.v.colNoLayout', false, { clause: '10.3', demand: `${fmt(Math.max(ast, lo0))} cm²`, capacity: `≤ ${fmt(area)} cm²` })] : []),
    columnShearSummary(d.cases, sh, 'x', fmt, '8.1.3'),
    columnShearSummary(d.cases, sh, 'y', fmt, '8.1.3'),
    check('rcSheets.v.tieDia', tieDiaOk, { clause: '10.3.4', demand: `Ø${a.tieDia}`, capacity: `≥ max(6 mm; Ø${longest}/4) → Ø${tieDiaFor(longest)}` }),
    ...(!tieDiaOk && allowedTie(c, tieDiaFor(longest)) === null ? [check('rcSheets.v.tieList', false, { clause: '10.3.4', demand: `≥ Ø${tieDiaFor(longest)}`, capacity: tieDiametersOf(c).map((x) => `Ø${x}`).join(' ') })] : []),
    check('rcSheets.v.tieSpacing', tiesSpaced, { clause: '10.3.4', demand: `${fmt(a.tieSpacing * 100, 1)} cm`, capacity: `${fmt(tieFloorOf(c) * 100, 1)} ≤ s ≤ ${fmt(tieMax.s * 100, 1)} cm` }),
    check('rcSheets.v.crossties', ct.ok, { clause: '10.3.3, 10.3.4', demand: `≤ ${fmt(MAX_PITCH * 100, 0)} cm`, capacity: ctText }),
    ...(stack.fromBelow ? [check(tension ? 'rcSheets.v.colSpliceT' : 'rcSheets.v.colSpliceC', true, { clause: '10.3.6', capacity: `${fmt(splice * 100, 0)} cm (Ø${mixed ? `${stack.belowDia}/` : ''}${longest})` })] : []),
    ...((x) => (x ? [x] : []))(stepCheck(step, fmt, CRITERION)),
  ];
  const ok = verifications.every((v) => v.ok), generous = isGenerous(verifications);

  const combos: ComboTable = {
    headers: ['N', 'η·Mx', 'η·My', 'Qx', 'Qy'],
    rows: results.map((r, i) => {
      const { tuple: q, ratio: own } = evaluated[i]!, rr = Math.max(own, sh[i]?.x ?? 0, sh[i]?.y ?? 0);
      return { combo: r.c.combo, values: [fmt(q.pu, 1), fmt(q.mx, 1), fmt(q.my, 1), fmt(r.c.vx ?? 0, 1), fmt(r.c.vy ?? 0, 1)], ratio: rr, ok: rr <= 1 + 1e-6, state: { n: q.pu, mx: q.mx, my: q.my, ratio: own } };
    }),
  };

  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.data',
      steps: [
        { label: 'rcSheets.s.section', formula: 'b × h', value: `${fmt(d.b * 100, 0)} × ${fmt(d.h * 100, 0)} cm` },
        ...materialSteps(t, fmt, true),
        { label: 'rcSheets.s.height', formula: 'ℓ', value: `${fmt(Math.max(d.length, d.lu))} m` },
        !d.sway ? { label: 'rcSheets.s.nonSway', value: '' }
          : d.sway.secondOrder ? { label: 'rcSheets.s.storeySecondOrder', formula: 'P-Δ', value: `Q = ${fmt(d.sway.Q, 3)}` }
          : sways ? { label: 'rcSheets.is456.s.storeySway', formula: withCriterion('M = Mns + Ms/(1 − Q), Q > 0.05'), value: `Q = ${fmt(d.sway.Q, 3)}`, ok: true }
          : { label: 'rcSheets.nbr6118.s.fixedNodes', formula: withCriterion('Q ≤ 0.05'), value: `Q = ${fmt(d.sway.Q, 3)}`, ok: true },
      ],
    },
    ...(gov ? [slenderSteps(gov, lengthFactor(d, sways), fmt)] : []),
    {
      title: 'rcSheets.g.interaction',
      steps: [
        { label: 'rcSheets.nbr6118.s.method', formula: `εb2 = ${fmt(t.ecu * 1000, 1)} ‰; C = ∫σb dA, σb = Rb·εb/1.5 ‰ ≤ Rb (6.1.4); −Rs ≤ σs = Es·εs ≤ Rsc (8.1.2)`, value: '' },
        { label: 'rcSheets.s.tuples', formula: '(N, η·Mx, η·My), e0 ≥ ea', value: String(results.reduce((s, r) => s + r.tuples.length, 0)) },
        { label: 'rcSheets.is456.s.emin', formula: 'ea = max(ℓ/600; h/30; 10 mm) (8.1.2.2)', value: `${fmt((gov?.x.ea ?? 0) * 1000, 0)} · ${fmt((gov?.y.ea ?? 0) * 1000, 0)} mm` },
        { label: 'rcSheets.s.rhoReq', formula: 'μ = As,tot/(b·h)', value: `${pct(ast)} % → ${fmt(ast)} cm²`, ok: !impossible },
        { label: 'rcSheets.s.rhoLimits', formula: '2·(0.1 … 0.25 %)·b·h ≤ As,tot ≤ 5 % (10.3.3)', value: `${pct(area)} %`, ok: rhoOk },
        { label: 'rcSheets.s.adopted', formula: columnLabel(a), value: `${fmt(area)} cm²`, ok: rhoOk && ratio <= 1 + 1e-6 },
        { label: 'rcSheets.s.colSpacing', formula: 'max(50 mm; Ø)', value: '', ok: spacingOk },
        { label: 'rcSheets.s.biaxial', formula: gov ? `${gov.c.combo}: N = ${fmt(evaluated[govAt]!.tuple.pu, 1)} kN` : '—', value: fmt(ratio, 3), ok: ratio <= 1 + 1e-6 },
      ],
    },
    {
      title: 'rcSheets.g.ties',
      steps: [
        { label: 'rcSheets.s.tieDia', formula: 'Øw ≥ max(6 mm; 0.25·Ø) (10.3.4)', value: `Ø${a.tieDia}`, ok: tieDiaOk },
        { label: 'rcSheets.s.tieSpacing', formula: tieMax.dense ? 'μ > 1.5 %: s ≤ min(10·Ø; 300 mm) (10.3.4)' : 's ≤ min(15·Ø; 500 mm) (10.3.4)', value: `${tieLabel(a)} ≤ ${fmt(tieMax.s * 100, 0)} cm`, ok: a.tieSpacing <= tieMax.s + 1e-6 },
        { label: 'rcSheets.s.crossties', formula: '≤ 400 mm (10.3.4)', value: ctText, ok: ct.ok },
        { label: 'rcSheets.s.colShear', formula: 'Q ≤ min C (φn·Qb + Qsw) ≤ 0.3·φn·Rb·b·h0 (8.1.3); σ = N/(b·h + α·As) (SP 63 8.1.34)', value: fmt(Math.max(shearX, shearY), 3), ok: shearX <= 1 + 1e-6 && shearY <= 1 + 1e-6 },
        { label: tension ? 'rcSheets.v.colSpliceT' : 'rcSheets.v.colSpliceC', formula: `Llap = α2·L0,an, α2 = ${tension ? '2.0' : '1.2'} (10.3.6)`, value: `${fmt(splice * 100, 0)} cm` },
      ],
    },
    { title: 'rcSheets.g.proposal', steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'μ → nØ → Ncr → (N, η·Mx, η·My) ≤ 1', value: String(first.iterations) }] },
  ];

  return {
    family: 'column', key: d.key, mat: c.mat, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, cover: c.cover, demand: d,
    req: { rho: ast / (Ag * 1e4), ast, impossible, governing: gov?.c.combo ?? '', compressionDominated: !tension, barsTension: tension },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : first.iterations,
    checks: { ratio, ok, area, spacingOk, tieOk: tiesSpaced && tieDiaOk, tieMax: tieMax.s, crossties: { x: ct.x, y: ct.y, ...(ict.x + ict.y ? { inner: { x: ict.x, y: ict.y } } : {}) }, rhoOk, shearX, shearY },
    verifications, combos, status: ok ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    ...stockLapBasis([...c.diameters, ...layoutDias(a)], longest, spliceOf, (dia) => lapOf(t, dia, true, 1)),
    ...(stack.fromBelow ? { lap: { length: splice, tension } } : {}),
    ...(stack.onFooting ? { onFooting: true as const } : {}),
    ...(step ? { step } : {}),
    tieFloor: tieFloorOf(c),
    ...(c.aggregate !== undefined ? { aggregate: c.aggregate } : {}),
  };
}

function slenderSteps(g: CaseResult, factor: number, f: Fmt): StepGroup {
  const axis = (name: string, r: TcvnAxis): Step[] => [
    { label: 'rcSheets.s.slenderness', formula: `${name}: ℓ0 = ${f(factor, 1)}·ℓ = ${f(r.l0, 2)} m; ℓ0/i (8.1.2.4)`, value: `${f(r.lambda, 1)} ${r.slender ? '>' : '≤'} 14` },
    ...(r.slender ? [
      { label: 'rcSheets.tcvn5574.s.ncr', formula: 'π²·(0.15·Eb·I/(φl·(0.3 + δe)) + 0.7·Es·Is)/ℓ0², φl = 2', value: `${f(r.ncr, 0)} kN`, ok: r.stable },
      { label: 'rcSheets.tcvn5574.s.eta', formula: 'η = 1/(1 − N/Ncr); M = N·e0·η, e0 = max(M/N; ea)', value: `e0 = ${f(r.e0 * 1000, 0)} mm · η = ${r.stable ? f(r.eta, 3) : '∞'}`, ok: r.stable },
    ] : []),
  ];
  return { title: 'rcSheets.g.slenderness', steps: [{ label: 'rcSheets.s.governs', formula: '', value: g.c.combo }, ...axis('x', g.x), ...axis('y', g.y)] };
}
