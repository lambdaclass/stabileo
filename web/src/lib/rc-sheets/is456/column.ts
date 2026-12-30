import { roundDown } from '../bars';
import { CRITERION } from '../criteria';
import { growColumn, layoutDias, pickPractical } from '../column-layout';
import { governingColumnTuple, columnShearSummary, stackPattern, unverifiedColumn, barCount, columnLabel, innerCrossties, patternInner, tieLabel, type ColumnContext, type ColumnDemand, type ColumnRow, type StackPlace } from '../column-row';
import type { Fmt } from '../format';
import { allowedTie, check, missingForceCheck, nextTie, tieDiametersOf, tieFloorOf, tieSpacingWithin, type CheckLine, type ColumnAdopted, type ComboTable, type Step, type StepGroup, isGenerous } from '../types';
import { is456Mat, lapOf, type Is456Mat } from './basis';
import { stockLapBasis, stackStep, stepCheck } from '../column-stack';
import {
  anyTension, areaOf, axis, clearOk, crosstiesOf, evenLayout, governing, sectionOf, shearRatios, tieDiaFor, tieMaxOf, tuplesOf, utilOf,
  type AxisResult, type CaseResult, type Tuple,
} from './column-design';
import { materialSteps } from './steps';
import { storeySways } from '../column-sway';

/** E-2: a storey sways where Q = ΣPu·Δu/(Hu·hs) passes 0.04. */
const SWAY_INDEX = 0.04;

/** 26.5.3.1(a): 0.8 % … 6 % of the gross section, the sheets proposing no more than the 4 % its note recommends; bars of 12 mm or more (d). */
const RHO_MIN = 0.008, RHO_MAX = 0.06, RHO_PROPOSE = 0.04, MIN_DIA = 12;

const tieOf = (c: ColumnContext, dia: number): number => allowedTie(c, tieDiaFor(dia)) ?? tieDiametersOf(c).at(-1)!;

function withTies(c: ColumnContext, a: ColumnAdopted, dia: number, minDim: number): ColumnAdopted {
  return { ...a, tieDia: tieOf(c, dia), tieSpacing: Math.max(tieFloorOf(c), roundDown(tieMaxOf(dia, minDim))) };
}

function shearFix(d: ColumnDemand, c: ColumnContext, t: Is456Mat, a0: ColumnAdopted): { a: ColumnAdopted; it: number } {
  let a = a0, it = 0;
  const minDim = Math.min(d.b, d.h);
  for (let guard = 0; guard < 40; guard++) {
    const sh = shearRatios(d, c, t, a, crosstiesOf(d, a, c));
    if (sh.every((x) => x.x <= 1 + 1e-6 && x.y <= 1 + 1e-6)) break;
    it++;
    const floor = tieFloorOf(c), thicker = nextTie(c, a.tieDia);
    if (a.tieSpacing > floor + 1e-9) a = { ...a, tieSpacing: Math.max(floor, roundDown(a.tieSpacing - 0.025)) };
    else if (thicker) a = { ...a, tieDia: thicker, tieSpacing: Math.max(floor, Math.min(0.15, roundDown(tieMaxOf(Math.min(a.corner, a.dx, a.dy), minDim)))) };
    else break;
  }
  return { a, it };
}

function propose(d: ColumnDemand, c: ColumnContext, t: Is456Mat, ast: number, rhoMax: number, dias: readonly number[], demands: Tuple[], pattern?: StackPlace['pattern']): { layout: ColumnAdopted; iterations: number; exhausted?: true } {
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
      let a = withTies(c, evenLayout(d, c, dia, tieOf(c, dia), 0.3), dia, minDim);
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
  if (missing) return unverifiedColumn(d, c, adopted, missing, !!adopted && clearOk(d, c, adopted), 'rcSheets.v.colSpacing');
  const t = is456Mat(c.mat);
  const Ag = d.b * d.h;
  const minDim = Math.min(d.b, d.h);
  const sways = storeySways(d, SWAY_INDEX);
  const results: CaseResult[] = d.cases.map((cs) => {
    const x = axis(d, cs, 'x', sways), y = axis(d, cs, 'y', sways);
    return { c: cs, x, y, tuples: tuplesOf(cs, x, y), ratio: 0 };
  });
  const all = results.flatMap((r) => r.tuples);
  const demands = governing(all);
  const lMax = 60 * minDim;
  const tension = anyTension(d, all);

  const pool = c.diameters.filter((x) => x >= MIN_DIA && x <= 32);
  const dias = pool.length ? pool : c.diameters.length ? [...c.diameters] : [16];
  const refDia = dias.includes(16) ? 16 : dias[0] ?? 16;
  const ref = evenLayout(d, c, refDia, tieOf(c, refDia), 0.2);
  const refArea = areaOf(ref);
  const ratioAt = (ast: number) => {
    const sec = sectionOf(d, ref, c);
    return utilOf({ ...sec, bars: sec.bars.map((b) => ({ ...b, area: b.area * ast / refArea })) }, t, demands);
  };
  const lo0 = RHO_MIN * Ag * 1e4, hi0 = RHO_PROPOSE * Ag * 1e4, cap = RHO_MAX * Ag * 1e4;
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
  const tieMax = tieMaxOf(thinnest, minDim);
  const tieDiaOk = a.tieDia >= tieDiaFor(longest);
  const tiesSpaced = tieSpacingWithin(a.tieSpacing, tieFloorOf(c), tieMax);
  const tieOk = tiesSpaced && tieDiaOk;
  const ct = crosstiesOf(d, a, c), ict = innerCrossties(d, a, c);
  const ctText = `${ct.x} (b) · ${ct.y} (h)${ict.x + ict.y ? ` · ${ict.x} (b, 2) · ${ict.y} (h, 2)` : ''}`;
  const sh = shearRatios(d, c, t, a, ct);
  const shearX = Math.max(0, ...sh.map((x) => x.x)), shearY = Math.max(0, ...sh.map((x) => x.y));
  const spliceOf = (dia: number) => lapOf(t, dia, tension, { cover: c.cover });
  const mixed = stack.belowDia !== undefined && stack.belowDia > longest;
  const splice = spliceOf(Math.min(longest, stack.belowDia ?? longest));
  const step = stackStep(stack.offset, stack.pattern, stackPattern(a));

  const verifications: CheckLine[] = [
    check('rcSheets.v.biaxial', ratio <= 1 + 1e-6, { clause: '39.6', demand: gov?.c.combo ?? '', capacity: '', ratio }),
    check('rcSheets.is456.v.unsupported', d.lu <= lMax + 1e-6, { clause: '25.3.1', demand: `ℓ = ${fmt(d.lu)} m`, capacity: `≤ 60·b = ${fmt(lMax)} m`, ratio: d.lu / lMax }),
    check('rcSheets.v.rhoMin', area >= lo0 - 1e-6, { clause: '26.5.3.1(a)', demand: `${fmt(lo0)} cm²`, capacity: `${fmt(area)} cm²`, ratio: area > 0 ? lo0 / area : Infinity }),
    check('rcSheets.v.rhoMax', area <= cap + 1e-6, { clause: '26.5.3.1(a)', demand: `${fmt(area / (Ag * 1e4) * 100)} %`, capacity: '≤ 6 %' }),
    check('rcSheets.is456.v.barDia', thinnest >= MIN_DIA, { clause: '26.5.3.1(d)', demand: `Ø${thinnest}`, capacity: `≥ Ø${MIN_DIA}` }),
    check('rcSheets.v.colSpacing', spacingOk, { clause: '26.3.2', capacity: '≥ max(Ø; dagg + 5 mm)' }),
    ...(!adopted && first.exhausted ? [check('rcSheets.v.colNoLayout', false, { clause: '26.5.3.1', demand: `${fmt(Math.max(ast, lo0))} cm²`, capacity: `≤ ${fmt(area)} cm²` })] : []),
    columnShearSummary(d.cases, sh, 'x', fmt, '40.2.2, 40.4'),
    columnShearSummary(d.cases, sh, 'y', fmt, '40.2.2, 40.4'),
    check('rcSheets.v.tieDia', tieDiaOk, { clause: '26.5.3.2(c)(2)', demand: `Ø${a.tieDia}`, capacity: `≥ max(Ø${longest}/4; Ø6) → Ø${tieDiaFor(longest)}` }),
    ...(!tieDiaOk && allowedTie(c, tieDiaFor(longest)) === null ? [check('rcSheets.v.tieList', false, { clause: '26.5.3.2(c)(2)', demand: `≥ Ø${tieDiaFor(longest)}`, capacity: tieDiametersOf(c).map((x) => `Ø${x}`).join(' ') })] : []),
    check('rcSheets.v.tieSpacing', tiesSpaced, { clause: '26.5.3.2(c)(1)', demand: `${fmt(a.tieSpacing * 100, 1)} cm`, capacity: `${fmt(tieFloorOf(c) * 100, 1)} ≤ s ≤ ${fmt(tieMax * 100, 1)} cm` }),
    check('rcSheets.v.crossties', ct.ok, { clause: '26.5.3.1(g), 26.5.3.2(b)', demand: '≤ 30 cm; 75 mm', capacity: ctText }),
    ...(stack.fromBelow ? [check(tension ? 'rcSheets.v.colSpliceTension' : 'rcSheets.v.colSpliceC', true, { clause: '26.2.5.1', capacity: `${fmt(splice * 100, 0)} cm (Ø${mixed ? `${stack.belowDia}/` : ''}${longest})` })] : []),
    ...((x) => (x ? [x] : []))(stepCheck(step, fmt, CRITERION)),
  ];
  const ok = verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);

  const combos: ComboTable = {
    headers: ['Pu', 'Mux', 'Muy', 'Vx', 'Vy'],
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
        { label: 'rcSheets.s.section', formula: 'b × D', value: `${fmt(d.b * 100, 0)} × ${fmt(d.h * 100, 0)} cm` },
        ...materialSteps(t, fmt),
        { label: 'rcSheets.s.height', formula: 'L · ℓ', value: `${fmt(d.length)} · ${fmt(d.lu)} m` },
        { label: 'rcSheets.s.psi', formula: 'β = ΣKc/(ΣKc + ΣKb)', value: `${fmt(d.psiTop)} · ${fmt(d.psiBot)} (ψ)` },
        !d.sway ? { label: 'rcSheets.s.nonSway', value: '' }
          : !sways ? { label: 'rcSheets.s.storeyBraced', formula: 'Q = ΣPu·Δu/(Hu·hs) ≤ 0.04 (E-2)', value: `Q = ${fmt(d.sway.Q, 3)}`, ok: true }
          : { label: 'rcSheets.is456.s.storeySway', formula: 'Q > 0.04 (E-2); ℓef/ℓ ≥ 1.2 (Fig. 27); M = M2 + Ma (39.7.1)', value: `Q = ${fmt(d.sway.Q, 3)}` },
      ],
    },
    ...(gov ? [slenderSteps(gov, sways, fmt)] : []),
    {
      title: 'rcSheets.g.interaction',
      steps: [
        { label: 'rcSheets.is456.s.method', formula: 'εcu = 3.5 ‰ − 0.75·εmin (39.1); C = ∫σc dA (Fig. 21); σs by Fig. 23', value: '' },
        { label: 'rcSheets.s.tuples', formula: (gov?.x.slender || gov?.y.slender) ? '(Pu, Mx + Max, My + May), M ≥ Pu·emin' : '(Pu, Mx, My) i · j, M ≥ Pu·emin', value: String(all.length) },
        { label: 'rcSheets.is456.s.emin', formula: 'emin = ℓ/500 + D/30 ≥ 20 mm (25.4)', value: `${fmt((gov?.x.emin ?? 0) * 1000, 0)} · ${fmt((gov?.y.emin ?? 0) * 1000, 0)} mm` },
        { label: 'rcSheets.s.rhoReq', formula: 'ρ = Asc/Ag (Pu, Mux, Muy)', value: `${fmt(ast / (Ag * 1e4) * 100, 2)} % → ${fmt(ast)} cm²`, ok: !impossible },
        { label: 'rcSheets.s.rhoLimits', formula: '0.8 % ≤ ρ ≤ 6 %; ρ ≤ 4 % (26.5.3.1(a))', value: `${fmt(area / (Ag * 1e4) * 100, 2)} %`, ok: rhoOk },
        { label: 'rcSheets.s.adopted', formula: columnLabel(a), value: `${fmt(area)} cm²`, ok: rhoOk && ratio <= 1 + 1e-6 },
        { label: 'rcSheets.s.colSpacing', formula: 'max(Ø; dagg + 5 mm)', value: '', ok: spacingOk },
        { label: 'rcSheets.s.biaxial', formula: gov ? `${gov.c.combo}: Pu = ${fmt(evaluated[results.indexOf(gov)]!.tuple.pu, 1)} kN` : '—', value: `${fmt(ratio, 3)}`, ok: ratio <= 1 + 1e-6 },
      ],
    },
    {
      title: 'rcSheets.g.ties',
      steps: [
        { label: 'rcSheets.s.tieDia', formula: 'Øt ≥ max(Øl,max/4; 6 mm) (26.5.3.2(c)(2))', value: `Ø${a.tieDia}`, ok: tieDiaOk },
        { label: 'rcSheets.s.tieSpacing', formula: 's ≤ min(b; 16·Øl,min; 300 mm) (26.5.3.2(c)(1))', value: `${tieLabel(a)} ≤ ${fmt(tieMax * 100, 0)} cm`, ok: a.tieSpacing <= tieMax + 1e-6 },
        { label: 'rcSheets.s.crossties', formula: 'sℓ ≤ 75 mm → ½; sℓ > 75 mm → 1 (26.5.3.2(b))', value: ctText, ok: ct.ok },
        { label: 'rcSheets.s.colShear', formula: 'Vu,r = τc·δ·b·d + 0.87·fy·Asv·d/sv ≤ τc,max·b·d', value: `${fmt(Math.max(shearX, shearY), 3)}`, ok: shearX <= 1 + 1e-6 && shearY <= 1 + 1e-6 },
        { label: tension ? 'rcSheets.v.colSpliceTension' : 'rcSheets.v.colSpliceC', formula: tension ? 'max(Ld; 30·Ø) (26.2.5.1(c))' : 'max(Ld,c; 24·Ø) (26.2.5.1(d))', value: `${fmt(splice * 100, 0)} cm` },
      ],
    },
    {
      title: 'rcSheets.g.proposal',
      steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'ρ → nØ → (Pu, Mux, Muy) ≤ 1; Vu ≤ Vu,r', value: String(first.iterations) }],
    },
  ];

  return {
    family: 'column', key: d.key, mat: c.mat, name: d.name, level: d.level, b: d.b, h: d.h, length: d.length, cover: c.cover, demand: d,
    req: { rho: ast / (Ag * 1e4), ast, impossible, governing: gov?.c.combo ?? '', compressionDominated: !tension, barsTension: tension },
    proposed, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : first.iterations,
    checks: { ratio, ok, area, spacingOk, tieOk, tieMax, crossties: { x: ct.x, y: ct.y, ...(ict.x + ict.y ? { inner: { x: ict.x, y: ict.y } } : {}) }, rhoOk, shearX, shearY },
    verifications, combos,
    status: ok ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    ...stockLapBasis([...c.diameters, ...layoutDias(a)], longest, spliceOf, dia => lapOf(t, dia, true, { cover: c.cover })),
    ...(stack.fromBelow ? { lap: { length: splice, tension } } : {}),
    ...(stack.onFooting ? { onFooting: true as const } : {}),
    ...(step ? { step } : {}),
    tieFloor: tieFloorOf(c),
    ...(c.aggregate !== undefined ? { aggregate: c.aggregate } : {}),
  };
}

function slenderSteps(g: CaseResult, sways: boolean, f: Fmt): StepGroup {
  const ax = (name: string, r: AxisResult): Step[] => [
    { label: 'rcSheets.s.slenderness', formula: `${name}: ℓef/ℓ = ${f(r.k, 2)} (${sways ? 'Fig. 27' : 'Fig. 26'}); ℓe/D`, value: `${f(r.ratio, 1)} < 12?`, ok: !r.slender },
    ...(r.slender ? [{ label: 'rcSheets.is456.s.additional', formula: sways ? 'Ma = Pu·D/2000·(ℓe/D)²; M = M2 + Ma' : 'Ma = Pu·D/2000·(ℓe/D)²; M = max(0.4·M1 + 0.6·M2 ≥ 0.4·M2 + Ma; M2)', value: `Ma = ${f(r.ma)} · M = ${f(r.total)} kN·m` }] : []),
  ];
  return { title: 'rcSheets.g.slenderness', steps: [{ label: 'rcSheets.s.governs', formula: '', value: g.c.combo }, ...ax('x', g.x), ...ax('y', g.y), { label: 'rcSheets.is456.s.noReduction', formula: 'k = (Puz − Pu)/(Puz − Pb) ≤ 1 (39.7.1.1)', value: '' }] };
}

