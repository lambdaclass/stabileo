import { roundDown } from '../bars';
import { CRITERION } from '../criteria';
import { growColumn, layoutDias, pickPractical } from '../column-layout';
import { governingColumnTuple, columnShearSummary, stackPattern, unverifiedColumn, barCount, columnLabel, innerCrossties, patternInner, tieLabel, type ColumnContext, type ColumnDemand, type ColumnRow, type StackPlace } from '../column-row';
import type { Fmt } from '../format';
import { allowedTie, check, missingForceCheck, nextTie, tieDiametersOf, tieFloorOf, tieSpacingWithin, type CheckLine, type ColumnAdopted, type ComboTable, type Step, type StepGroup, isGenerous } from '../types';
import { lapOf, nbrMat, toConfirm as U, type NbrMat } from './basis';
import { stockLapBasis, stackStep, stepCheck } from '../column-stack';
import {
  anyTension, areaOf, axis, barPitchMax, clearOk, crosstiesOf, evenLayout, gammaN, governing, sectionOf, shearRatios, tieDiaFor, tieMaxOf, tuplesOf, utilOf,
  type AxisResult, type CaseResult, type Tuple,
} from './column-design';
import { materialSteps } from './steps';
import { storeySways, swayMagnified } from '../column-sway';

/** 15.5.3: nodes are fixed while γz ≤ 1.1; γz read as 1/(1 − Q) from the storey's stability index. Past it the sway moments take 0.95·γz (15.7.2), up to γz = 1.3. */
const GAMMA_Z_FIXED = 1.1, GAMMA_Z_MAX = 1.3;
const gammaZOf = (q: number): number => (q < 1 ? 1 / (1 - q) : Number.POSITIVE_INFINITY);

/** 17.3.5.3: As ≥ max(0.15·Nd/fyd; 0.4 %·Ac), at most 8 % with the laps, the sheets proposing no more than 4 %; bars of 10 mm or more and at most b/8 (18.4.2.1). */
const RHO_MIN = 0.004, RHO_MAX = 0.08, RHO_PROPOSE = 0.04, MIN_DIA = 10;

const tieOf = (c: ColumnContext, dia: number): number => allowedTie(c, tieDiaFor(dia)) ?? tieDiametersOf(c).at(-1)!;

function withTies(c: ColumnContext, a: ColumnAdopted, dia: number, minDim: number): ColumnAdopted {
  return { ...a, tieDia: tieOf(c, dia), tieSpacing: Math.max(tieFloorOf(c), roundDown(tieMaxOf(dia, minDim, c.mat.fy))) };
}

function shearFix(d: ColumnDemand, c: ColumnContext, t: NbrMat, a0: ColumnAdopted): { a: ColumnAdopted; it: number } {
  let a = a0, it = 0;
  const minDim = Math.min(d.b, d.h);
  for (let guard = 0; guard < 40; guard++) {
    const sh = shearRatios(d, c, t, a, crosstiesOf(d, a, c));
    if (sh.every((x) => x.x <= 1 + 1e-6 && x.y <= 1 + 1e-6)) break;
    it++;
    const floor = tieFloorOf(c), thicker = nextTie(c, a.tieDia);
    if (a.tieSpacing > floor + 1e-9) a = { ...a, tieSpacing: Math.max(floor, roundDown(a.tieSpacing - 0.025)) };
    else if (thicker) a = { ...a, tieDia: thicker, tieSpacing: Math.max(floor, Math.min(0.15, roundDown(tieMaxOf(Math.min(a.corner, a.dx, a.dy), minDim, c.mat.fy)))) };
    else break;
  }
  return { a, it };
}

function propose(d: ColumnDemand, c: ColumnContext, t: NbrMat, ast: number, rhoMax: number, dias: readonly number[], demands: Tuple[], pattern?: StackPlace['pattern']): { layout: ColumnAdopted; iterations: number; exhausted?: true } {
  const minDim = Math.min(d.b, d.h);
  const fits = (a: ColumnAdopted) => areaOf(a) >= ast - 1e-6 && areaOf(a) <= rhoMax + 1e-6 && clearOk(d, c, a) && crosstiesOf(d, a, c).ok && (!demands.length || utilOf(sectionOf(d, a, c), t, demands) <= 1 + 1e-6);
  if (pattern) for (const inner of patternInner(pattern)) {
    for (const dia of [...dias].filter((x) => x <= pattern.maxDia).sort((p, q) => p - q)) {
      const a = withTies(c, { corner: dia, nx: pattern.nx, dx: dia, ny: pattern.ny, dy: dia, tieDia: 0, tieSpacing: 0, ...(inner ? { inner: { ...inner, dia } } : {}) }, dia, minDim);
      if (!fits(a)) continue;
      const s = shearFix(d, c, t, a);
      if (shearRatios(d, c, t, s.a, crosstiesOf(d, s.a, c)).every((x) => x.x <= 1 + 1e-6 && x.y <= 1 + 1e-6)) return { layout: s.a, iterations: s.it };
    }
  }
  let densest: ColumnAdopted | null = null;
  for (const inside of [false, true]) {
    const ok: Array<{ a: ColumnAdopted; it: number }> = [];
    for (const dia of dias) {
      let a = withTies(c, evenLayout(d, c, dia, tieOf(c, dia), Math.min(0.3, barPitchMax(minDim))), dia, minDim);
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
  return { layout: withTies(c, evenLayout(d, c, dia, tieOf(c, dia), 0.15), dia, minDim), iterations: 0, exhausted: true };
}

export function columnRow(d: ColumnDemand, c: ColumnContext, adopted: ColumnAdopted | undefined, fmt: Fmt, stack: StackPlace = {}): ColumnRow {
  if (adopted?.eurocodeBends) adopted = { ...adopted, eurocodeBends: undefined };
  const missing = missingForceCheck(d.missing, d.cases.length);
  if (missing) return unverifiedColumn(d, c, adopted, missing, !!adopted && clearOk(d, c, adopted), U('rcSheets.v.colSpacing'));
  const t = nbrMat(c.mat);
  const Ag = d.b * d.h;
  const minDim = Math.min(d.b, d.h);
  const gn = gammaN(d.b, d.h);
  const sways = storeySways(d, 1 - 1 / GAMMA_Z_FIXED);
  const gammaZ = (combo: string) => {
    const s = d.sway?.byCombo[combo];
    return sways && s && !d.sway!.secondOrder ? gammaZOf(s.Q) : 1;
  };
  const tooFlexible = d.cases.find((cs) => gammaZ(cs.combo) > GAMMA_Z_MAX + 1e-9);
  if (tooFlexible) return unverifiedColumn(d, c, adopted, check(U('rcSheets.v.swayStable'), false, { clause: '15.7.2', demand: `${tooFlexible.combo} · γz = ${fmt(gammaZ(tooFlexible.combo), 3)}`, capacity: `≤ ${fmt(GAMMA_Z_MAX, 1)}` }));
  const results: CaseResult[] = d.cases.map((cs0) => {
    const gz = gammaZ(cs0.combo);
    const cs = gz > 1 + 1e-12 ? swayMagnified(cs0, 0.95 * gz, { x: true, y: true }) : cs0;
    const x = axis(d, t, cs, 'x'), y = axis(d, t, cs, 'y');
    return { c: cs0, x, y, tuples: tuplesOf(cs, x, y, gn), ratio: 0 };
  });
  const gammaZMax = Math.max(1, ...d.cases.map((cs) => gammaZ(cs.combo)));
  const all = results.flatMap((r) => r.tuples);
  const demands = governing(all);
  const puMax = Math.max(0, ...d.cases.map((cs) => cs.pu));
  const lambdaMax = Math.max(0, ...results.flatMap((r) => [r.x.lambda, r.y.lambda]));
  const tension = anyTension(d, all);

  const pool = c.diameters.filter((x) => x >= MIN_DIA && x <= Math.min(32, minDim * 1000 / 8));
  const dias = pool.length ? pool : c.diameters.filter((x) => x >= MIN_DIA && x <= 32);
  const refDia = dias.includes(16) ? 16 : dias[0] ?? 16;
  const ref = evenLayout(d, c, refDia, tieOf(c, refDia), 0.2);
  const refArea = areaOf(ref);
  const ratioAt = (ast: number) => {
    const sec = sectionOf(d, ref, c);
    return utilOf({ ...sec, bars: sec.bars.map((b) => ({ ...b, area: b.area * ast / refArea })) }, t, demands);
  };
  const lo0 = Math.max(RHO_MIN * Ag, 0.15 * gn * puMax / (t.fyd * 1000)) * 1e4, hi0 = RHO_PROPOSE * Ag * 1e4, cap = RHO_MAX * Ag * 1e4;
  let ast = lo0, impossible = false;
  if (demands.length && ratioAt(lo0) > 1) {
    if (ratioAt(hi0) > 1) { impossible = true; ast = hi0; }
    else {
      let lo = lo0, hi = hi0;
      for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (ratioAt(mid) <= 1) hi = mid; else lo = mid; }
      ast = hi;
    }
  }
  const first = propose(d, c, t, ast, hi0, dias, demands, stack.pattern);
  const proposed = first.layout;
  const a = adopted ?? proposed;
  const sec = sectionOf(d, a, c);
  const evaluated = results.map(r => governingColumnTuple(r.tuples, q => utilOf(sec, t, [q])));
  results.forEach((r, i) => { r.ratio = evaluated[i]!.ratio; });
  const ratio = Math.max(0, ...results.map((r) => r.ratio));
  const gov = results.reduce<CaseResult | undefined>((w, r) => (!w || r.ratio > w.ratio ? r : w), undefined);
  const area = areaOf(a);
  const rhoOk = area >= lo0 - 1e-6 && area <= cap + 1e-6;
  const spacingOk = clearOk(d, c, a);
  const longest = Math.max(...layoutDias(a)), thinnest = Math.min(...layoutDias(a));
  const tieMax = tieMaxOf(thinnest, minDim, c.mat.fy);
  const tieDiaOk = a.tieDia >= tieDiaFor(longest) - 1e-9;
  const tiesSpaced = tieSpacingWithin(a.tieSpacing, tieFloorOf(c), tieMax);
  const tieOk = tiesSpaced && tieDiaOk;
  const ct = crosstiesOf(d, a, c), ict = innerCrossties(d, a, c);
  const ctText = `${ct.x} (b) · ${ct.y} (h)${ict.x + ict.y ? ` · ${ict.x} (b, 2) · ${ict.y} (h, 2)` : ''}`;
  const sh = shearRatios(d, c, t, a, ct);
  const shearX = Math.max(0, ...sh.map((x) => x.x)), shearY = Math.max(0, ...sh.map((x) => x.y));
  /** 17.3.5.3.2 counts the bars of the splice: where the column laps with the one below, that section holds both. */
  const lapped = stack.fromBelow ? 2 : 1;
  const spliceOf = (dia: number) => (tension ? lapOf(t, dia, true, true, 1) : lapOf(t, dia, false));
  const mixed = stack.belowDia !== undefined && stack.belowDia > longest;
  const splice = spliceOf(Math.max(longest, stack.belowDia ?? longest));
  const step = stackStep(stack.offset, stack.pattern, stackPattern(a));
  const maxDia = minDim * 1000 / 8;

  const verifications: CheckLine[] = [
    check('rcSheets.v.biaxial', ratio <= 1 + 1e-6, { clause: '17.2.5', demand: gov?.c.combo ?? '', capacity: '', ratio }),
    check('rcSheets.nbr6118.v.colSize', minDim >= 0.14 - 1e-9 && Ag >= 0.036 - 1e-9, { clause: '13.2.3', demand: `${fmt(minDim * 100, 0)} cm · ${fmt(Ag * 1e4, 0)} cm²`, capacity: gn > 1 ? `≥ 14 cm · ≥ 360 cm²; γn = ${fmt(gn, 2)}` : '≥ 19 cm' }),
    check('rcSheets.v.rhoMin', area >= lo0 - 1e-6, { clause: '17.3.5.3.1', demand: `${fmt(lo0)} cm²`, capacity: `${fmt(area)} cm²`, ratio: area > 0 ? lo0 / area : Infinity }),
    check('rcSheets.v.rhoMax', lapped * area <= cap + 1e-6, { clause: '17.3.5.3.2', demand: `${stack.fromBelow ? '2 × ' : ''}${fmt(area / (Ag * 1e4) * 100)} %`, capacity: '≤ 8 %' }),
    check(U('rcSheets.v.barDia'), thinnest >= MIN_DIA && longest <= maxDia + 1e-9, { clause: '18.4.2.1', demand: `Ø${thinnest} … Ø${longest}`, capacity: `Ø${MIN_DIA} ≤ Ø ≤ b/8 = ${fmt(maxDia, 1)} mm` }),
    check(U('rcSheets.v.colSpacing'), spacingOk, { clause: '18.4.2.2', capacity: '≥ max(20 mm; Ø; 1.2·dmáx)' }),
    ...(!adopted && first.exhausted ? [check('rcSheets.v.colNoLayout', false, { clause: '17.3.5.3', demand: `${fmt(Math.max(ast, lo0))} cm²`, capacity: `≤ ${fmt(area)} cm²` })] : []),
    check('rcSheets.nbr6118.v.slender90', lambdaMax <= 90 + 1e-9, { clause: '15.8.3', demand: `λ = ${fmt(lambdaMax, 1)}`, capacity: '≤ 90' }),
    columnShearSummary(d.cases, sh, 'x', fmt, '17.4.2.2'),
    columnShearSummary(d.cases, sh, 'y', fmt, '17.4.2.2'),
    check('rcSheets.v.tieDia', tieDiaOk, { clause: '18.4.3', demand: `Ø${a.tieDia}`, capacity: `≥ max(5 mm; Ø${longest}/4) → Ø${tieDiaFor(longest)}` }),
    ...(!tieDiaOk && allowedTie(c, tieDiaFor(longest)) === null ? [check('rcSheets.v.tieList', false, { clause: '18.4.3', demand: `≥ Ø${tieDiaFor(longest)}`, capacity: tieDiametersOf(c).map((x) => `Ø${x}`).join(' ') })] : []),
    check('rcSheets.v.tieSpacing', tiesSpaced, { clause: '18.4.3', demand: `${fmt(a.tieSpacing * 100, 1)} cm`, capacity: `${fmt(tieFloorOf(c) * 100, 1)} ≤ s ≤ ${fmt(tieMax * 100, 1)} cm` }),
    check('rcSheets.v.crossties', ct.ok, { clause: '18.2.4, 18.4.2.2', demand: `≤ 20·Øt; ≤ ${fmt(barPitchMax(minDim) * 100, 0)} cm`, capacity: ctText }),
    ...(stack.fromBelow ? [check(U(tension ? 'rcSheets.v.colSpliceT' : 'rcSheets.v.colSpliceC'), true, { clause: '9.5.2', capacity: `${fmt(splice * 100, 0)} cm (Ø${mixed ? `${stack.belowDia}/` : ''}${longest})` })] : []),
    ...((x) => (x ? [x] : []))(stepCheck(step, fmt, CRITERION)),
  ];
  const ok = verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);

  const combos: ComboTable = {
    headers: ['NSd', 'MSd,x', 'MSd,y', 'Vx', 'Vy'],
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
        { label: 'rcSheets.s.height', formula: 'ℓ · ℓ0', value: `${fmt(d.length)} · ${fmt(d.lu)} m` },
        ...(gn > 1 ? [{ label: 'rcSheets.nbr6118.s.gammaN', formula: 'γn = 1.95 − 0.05·b (13.2.3)', value: fmt(gn, 2) }] : []),
        !d.sway ? { label: 'rcSheets.s.nonSway', value: '' }
          : !sways ? { label: 'rcSheets.nbr6118.s.fixedNodes', formula: 'γz = 1/(1 − Q) ≤ 1.1 (15.5.3)', value: `Q = ${fmt(d.sway.Q, 3)}`, ok: true }
          : d.sway.secondOrder ? { label: 'rcSheets.s.storeySecondOrder', formula: 'γz > 1.1; P-Δ', value: `Q = ${fmt(d.sway.Q, 3)}` }
          : { label: 'rcSheets.nbr6118.s.movingNodes', formula: 'γz > 1.1: M = Mns + 0.95·γz·Ms (15.7.2)', value: `γz = ${fmt(gammaZMax, 3)}`, ok: true },
      ],
    },
    ...(gov ? [slenderSteps(gov, fmt)] : []),
    {
      title: 'rcSheets.g.interaction',
      steps: [
        { label: 'rcSheets.nbr6118.s.method', formula: `εcu = ${fmt(t.ecu * 1000, 1)} ‰, εc2 = ${fmt(t.ec2 * 1000, 2)} ‰; C = ∫σc dA, σc = 0.85·ηc·fcd·[1 − (1 − εc/εc2)ⁿ] (8.2.10.1); σsd = Es·εs ≤ fyd (17.2.2)`, value: '' },
        { label: 'rcSheets.s.tuples', formula: (gov?.x.slender || gov?.y.slender) ? '(NSd, Md,tot,x, Md,tot,y), M ≥ M1d,mín' : '(NSd, MSd,x, MSd,y) i · j, M ≥ M1d,mín', value: String(all.length) },
        { label: U('rcSheets.s.emin'), formula: 'M1d,mín = NSd·(0.015 + 0.03·h) (11.3.3.4.3)', value: `${fmt((gov?.x.e ?? 0) * 1000, 0)} · ${fmt((gov?.y.e ?? 0) * 1000, 0)} mm` },
        { label: 'rcSheets.s.rhoReq', formula: 'ρ = As/Ac (NSd, MSd,x, MSd,y)', value: `${fmt(ast / (Ag * 1e4) * 100, 2)} % → ${fmt(ast)} cm²`, ok: !impossible },
        { label: 'rcSheets.s.rhoLimits', formula: 'max(0.15·NSd/fyd; 0.4 %·Ac) ≤ As ≤ 8 %·Ac; 4 % (17.3.5.3)', value: `${fmt(area / (Ag * 1e4) * 100, 2)} %`, ok: rhoOk },
        { label: 'rcSheets.s.adopted', formula: columnLabel(a), value: `${fmt(area)} cm²`, ok: rhoOk && ratio <= 1 + 1e-6 },
        { label: U('rcSheets.s.colSpacing'), formula: 'max(20 mm; Ø; 1.2·dmáx)', value: '', ok: spacingOk },
        { label: 'rcSheets.s.biaxial', formula: gov ? `${gov.c.combo}: NSd = ${fmt(evaluated[results.indexOf(gov)]!.tuple.pu, 1)} kN` : '—', value: `${fmt(ratio, 3)}`, ok: ratio <= 1 + 1e-6 },
      ],
    },
    {
      title: 'rcSheets.g.ties',
      steps: [
        { label: U('rcSheets.s.tieDia'), formula: 'Øt ≥ max(5 mm; Øℓ/4) (18.4.3)', value: `Ø${a.tieDia}`, ok: tieDiaOk },
        { label: U('rcSheets.s.tieSpacing'), formula: `s ≤ min(200 mm; b; ${c.mat.fy <= 300 ? 24 : 12}·Øℓ) (18.4.3)`, value: `${tieLabel(a)} ≤ ${fmt(tieMax * 100, 0)} cm`, ok: a.tieSpacing <= tieMax + 1e-6 },
        { label: U('rcSheets.s.crossties'), formula: '20·Øt (18.2.4)', value: ctText, ok: ct.ok },
        { label: 'rcSheets.s.colShear', formula: 'VRd3 = Vc0 + (Asw/s)·0.9·d·fywd ≤ VRd2', value: `${fmt(Math.max(shearX, shearY), 3)}`, ok: shearX <= 1 + 1e-6 && shearY <= 1 + 1e-6 },
        { label: U(tension ? 'rcSheets.v.colSpliceT' : 'rcSheets.v.colSpliceC'), formula: tension ? 'ℓ0t = α0t·ℓb,nec, α0t = 2.0 (9.5.2.2)' : 'ℓ0c = ℓb,nec ≥ max(0.6·ℓb; 15·Ø; 200 mm) (9.5.2.3)', value: `${fmt(splice * 100, 0)} cm` },
      ],
    },
    {
      title: 'rcSheets.g.proposal',
      steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'ρ → nØ → (NSd, MSd,x, MSd,y) ≤ 1; VSd ≤ VRd3', value: String(first.iterations) }],
    },
  ];

  return {
    family: 'column', key: d.key, mat: c.mat, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, cover: c.cover, demand: d,
    req: { rho: ast / (Ag * 1e4), ast, impossible, governing: gov?.c.combo ?? '', compressionDominated: !tension, barsTension: tension },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : first.iterations,
    checks: { ratio, ok, area, spacingOk, tieOk, tieMax, crossties: { x: ct.x, y: ct.y, ...(ict.x + ict.y ? { inner: { x: ict.x, y: ict.y } } : {}) }, rhoOk, shearX, shearY },
    verifications, combos,
    status: ok ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    ...stockLapBasis([...c.diameters, ...layoutDias(a)], longest, spliceOf, dia => lapOf(t, dia, true, true, 1)),
    ...(stack.fromBelow ? { lap: { length: splice, tension } } : {}),
    ...(stack.onFooting ? { onFooting: true as const } : {}),
    ...(step ? { step } : {}),
    tieFloor: tieFloorOf(c),
    ...(c.aggregate !== undefined ? { aggregate: c.aggregate } : {}),
  };
}

function slenderSteps(g: CaseResult, f: Fmt): StepGroup {
  const ax = (name: string, r: AxisResult): Step[] => [
    { label: 'rcSheets.s.slenderness', formula: `${name}: ℓe = min(ℓ0 + h; ℓ) = ${f(r.le, 2)} m; λ = ℓe/i`, value: `${f(r.lambda, 1)} ≤ λ1 = ${f(r.lambda1, 1)}?`, ok: !r.slender },
    { label: 'rcSheets.nbr6118.s.lambda1', formula: 'λ1 = (25 + 12.5·e1/h)/αb, 35 ≤ λ1 ≤ 90; αb = 0.6 + 0.4·MB/MA ≥ 0.4 (15.8.2)', value: `αb = ${f(r.alphaB, 2)} · M1d,A = ${f(Math.max(r.m2, r.m1min))} kN·m` },
    ...(r.slender ? [{ label: 'rcSheets.nbr6118.s.curvature', formula: 'Md,tot = αb·M1d,A + NSd·ℓe²/10·(1/r) ≥ M1d,A; 1/r = 0.005/(h·(ν + 0.5)) ≤ 0.005/h (15.8.3.3.2)', value: `1/r = ${f(r.curvature, 5)} m⁻¹ · Md,tot = ${f(r.total)} kN·m` }] : []),
  ];
  return { title: 'rcSheets.g.slenderness', steps: [{ label: 'rcSheets.s.governs', formula: '', value: g.c.combo }, ...ax('x', g.x), ...ax('y', g.y)] };
}

