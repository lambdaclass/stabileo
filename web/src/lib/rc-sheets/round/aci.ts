import { deriveCompressionDevelopment } from '../../codes/cirsoc201/anchorage';
import { specifiedCoverMm } from '../../codes/cirsoc201/cover';
import { confinementOf, deriveSheetDevelopment } from '../../codes/cirsoc201/sheet-development';
import { minClearSpacingColumn } from '../../codes/cirsoc201/spacing';
import { checkSlender } from '../../engine/codes/argentina/cirsoc201';
import { COLUMN_STEEL_RATIO, shearFy } from '../../engine/codes/argentina/cirsoc201-basis';
import { evaluateBeamSections } from '../../engine/codes/argentina/cirsoc201-beam-kernel';
import { withSection } from '../../engine/codes/argentina/cirsoc201-section';
import { barsApart, columnRho } from '../../codes/inpres103/column';
import { highAxialColumn } from '../../engine/design/seismic/capacity';
import { SWAY_Q_LIMIT } from '../../engine/design/sway';
import { barArea, mainCoverCheck } from '../bars';
import { columnLapLayout, columnSplice, swayStep, tieSpacingLimit, type ColumnCode, type LapLayout } from '../column-row';
import { mixedLap } from '../column-stack';
import { aciDeltaS, storeySways, swayFactor, swayMagnified } from '../column-sway';
import { CRITERION, critOf } from '../criteria';
import { columnBars103 } from '../inpres103/column';
import { confineRing103, roundEnough103, roundSeismic103 } from '../inpres103/round';
import { columnAxialRange } from '../seismic';
import { COLUMN_BAR_RANGE, check, listIn, ratioOf, type ColumnAdopted, type Step } from '../types';
import { aciSeismic, confineRing, leastNominal } from './aci-seismic';
import { coreDiameter, discArea, ringBars, spiralRatio } from './geometry';
import { axialsOf, planeOf, secondOrderShare, type RoundPlane } from './plane';
import { orientations, type PlaneTuple } from './section';
import { clearTurns, type RoundCase, type RoundCode } from './spec';

const EDITION = '2025' as const;

interface Slender { k: number; klr: number; lim: number; slender: boolean; delta: number; cm: number; mc: number }

/** §22.5.5.1 with bw = D and d = 0.8·D (§22.5.2.2), ρw on the bars past two thirds of the depth (R22.5.5.1), Av two bars of the hoop or spiral (§22.5.8.5.6). kN. */
export function aciRoundShear(D: number, cover: number, mat: { fc: number; fy: number }, a: ColumnAdopted, axials: readonly number[]): number[] {
  const bars = ringBars(D, a, cover);
  const far = Math.min(...orientations(bars.length).map((t) => bars.filter((b) => b.x * Math.cos(t) + b.y * Math.sin(t) < -D / 6).reduce((s, b) => s + b.area, 0)));
  const answers = evaluateBeamSections(axials.map((pu) => ({
    edition: EDITION, fc: mat.fc * 1e6, fy: mat.fy * 1e6, s: a.tieSpacing, fyt: shearFy(mat.fy) * 1e6, Ag: discArea(D), NuCompression: pu * 1e3,
    b: D, h: D, d: 0.8 * D, As: far, Av: 2 * barArea(a.tieDia) * 1e-4,
  }))) ?? [];
  return axials.map((_, i) => { const r = answers[i]; return r?.shearValid ? r.phiVn / 1e3 : 0; });
}

/** Round columns by ACI 318-19 and CIRSOC 201-2025, which share the provisions; `code` holds what they differ in. */
export const aciRound = (code: ColumnCode): RoundCode => ({ d, c, fmt }) => {
  const D = d.b, Ag = discArea(D), { fc, fy } = c.mat, cr = critOf(c);
  const sways = storeySways(d, SWAY_Q_LIMIT), kMin = code.course ? cr.columnSwayKMin : 1, kSway = swayFactor(d, kMin);
  const klrSway = (kSway * d.lu) / (D / 4), magnifies = sways && klrSway > 22;
  const read = d.cases.map((cs) => ({ c: cs, sway: sways ? aciDeltaS(d, cs.combo) : { deltaS: 1, method: 'none' as const, Q: 0 } }));
  const unstable = read.find((x) => !Number.isFinite(x.sway.deltaS));

  const slenderOf = (p: RoundPlane): Slender => {
    const s = checkSlender({ fc, fy, cover: c.cover, stirrupDia: c.tieDia, b: D, h: D }, p.pu, p.m2, d.lu, {
      M1: p.m1, M2: p.m2, psiA: d.psiTop, psiB: d.psiBot, disc: true,
      ...(p.puD !== undefined ? { PuD: p.puD, PuL: Math.max(0, p.pu - p.puD) } : {}),
    });
    return { k: s.k, klr: s.klu_r, lim: s.lambda_lim, slender: s.isSlender, delta: s.delta_ns, cm: s.Cm, mc: s.isSlender ? s.Mc : p.m2 };
  };
  const slenderSteps = (p: RoundPlane, s: Slender): Step[] => [
    { label: 'rcSheets.s.slenderness', formula: `k·lu/r = ${fmt(s.k, 2)}·lu/(0.25·D) (§6.2.5.2)`, value: `${fmt(s.klr, 1)} ≤ ${fmt(s.lim, 1)}?`, ok: !s.slender },
    { label: 'rcSheets.s.limit', formula: 'λlim = 34 + 12·M1/M2 ≤ 40', value: `M1 = ${fmt(-p.m1)} · M2 = ${fmt(p.m2)} kN·m` },
    ...(s.slender ? [{ label: 'rcSheets.s.magnifier', formula: 'δns = Cm/(1 − Pu/(0.75·Pc)); Mc = δns·max(M2; M2,min)', value: `${fmt(s.delta, 3)} → ${fmt(s.mc)} kN·m` }] : []),
  ];
  const results = (unstable ? [] : read).map(({ c: cs, sway }) => {
    const plane = planeOf(swayMagnified(cs, sway.deltaS, { x: magnifies, y: magnifies })), s = slenderOf(plane);
    const amp = s.slender ? Math.max(1, s.delta / Math.max(s.cm, 1e-9)) : 1;
    const tuples: PlaneTuple[] = s.slender
      ? [...axialsOf(plane).map((pu) => ({ pu, m: s.mc })), ...plane.inner.map((q) => ({ pu: q.pu, m: Math.max(s.mc, amp * q.m) }))]
      : [...plane.ends, ...plane.inner];
    return { row: { c: cs, plane, tuples, steps: slenderSteps(plane, s) } satisfies RoundCase, slender: s, second: secondOrderShare(cs, plane, cs.pu * (0.015 + 0.03 * D), s.mc) };
  });
  const cases = results.map((x) => x.row);
  const klrMax = Math.max(0, ...results.map((x) => x.slender.klr), ...(sways ? [klrSway] : [])), second = Math.max(1, ...results.map((x) => x.second));

  const whole = listIn(c.diameters, COLUMN_BAR_RANGE), listed = c.seismic?.inpres ? columnBars103(whole, c.capacity) : whole, least = COLUMN_STEEL_RATIO.min * Ag * 1e4, cap = COLUMN_STEEL_RATIO.max * Ag * 1e4;
  const inpres = c.seismic?.inpres ? { d, c, fmt } : null, seismic = inpres ? undefined : c.seismic, minMn = seismic && c.minMn ? c.minMn : 0;
  const rho103 = inpres && columnRho(fy);
  const lapLayout = (a: ColumnAdopted): LapLayout => columnLapLayout(d, c, a);
  const lap = (a: ColumnAdopted, dia: number, tension: boolean) => columnSplice(c, dia, tension, lapLayout(a), code.lap).length;
  const straight = (a: ColumnAdopted, dia: number, tension: boolean) => {
    const l = lapLayout(a);
    return tension
      ? deriveSheetDevelopment({ diameterMm: dia, fy, fc, favourableSpacing: false, edition: EDITION, confinement: { ...confinementOf(dia, l.clearCoverMm, l.spacingMm), ktrMm: l.ktrMm } }).ldM
      : deriveCompressionDevelopment({ diameterMm: dia, fy, fc, edition: EDITION }).ldcM;
  };
  const wound = (a: ColumnAdopted) => ({
    least: 0.45 * (Ag / discArea(coreDiameter(D, c.cover)) - 1) * fc / Math.min(fy, 700), own: spiralRatio(D, a, c.cover),
    clause: '§25.7.3.3', formula: "ρs ≥ 0.45·(Ag/Ach − 1)·f'c/fyt",
  });
  const side = Math.sqrt(Ag), high = !!seismic && highAxialColumn({ b: side, h: side, fc, pu: columnAxialRange(d.cases)?.max ?? 0 });
  const hxMost = inpres ? barsApart(inpres.c.seismic!.inpres!.ductility, D) : seismic ? (high ? 0.2 : 0.35) : Infinity, criterion = code.course ? cr.columnBarPitch : Infinity, pitchMost = Math.min(criterion, hxMost);

  return {
    headers: ['Pu', 'Mu', 'Vu'],
    ...(unstable ? { stop: check('rcSheets.v.swayStable', false, { clause: '§6.6.4.6.2(b)', demand: `${unstable.c.combo} · ΣPu = ${fmt(d.sway!.byCombo[unstable.c.combo]!.sumPu, 0)} kN`, capacity: `< 0.75·ΣPc = ${fmt(0.75 * d.sway!.byCombo[unstable.c.combo]!.sumPc, 0)} kN` }) } : {}),
    data: [
      { label: 'rcSheets.s.materials', formula: "f'c · fy", value: `${fmt(fc, 0)} · ${fmt(fy, 0)} MPa` },
      { label: 'rcSheets.s.height', formula: 'L · lu', value: `${fmt(d.length)} · ${fmt(d.lu)} m` },
      { label: 'rcSheets.s.psi', formula: 'ΨA · ΨB', value: `${fmt(d.psiTop)} · ${fmt(d.psiBot)}` },
      swayStep(d, read, sways, kSway, { x: klrSway, y: klrSway }, kMin, fmt),
    ],
    cases: () => cases,
    steel: {
      least, cap, most: rho103 ? Math.min(cap, rho103.most * Ag * 1e4) : seismic ? Math.min(cap, 0.06 * Ag * 1e4) : cap, text: '0.01 ≤ ρ ≤ 0.08 (§10.6.1.1)',
      lines: (area) => [
        check('rcSheets.v.rhoMin', area >= least - 1e-6, { clause: '§10.6.1.1', demand: `${fmt(least)} cm²`, capacity: `${fmt(area)} cm²`, ratio: ratioOf(least, area) }),
        check('rcSheets.v.rhoMax', area <= cap + 1e-6, { clause: '§10.6.1.1', demand: `${fmt((area / (Ag * 1e4)) * 100)} %`, capacity: '≤ 8 %' }),
      ],
    },
    bars: {
      dias: listed.length ? listed : [...c.diameters].sort((p, q) => p - q),
      ties: c.seismic ? 6 : 4, spiral: 6, clause: seismic ? '§10.7.3.1, §18.7.4.2' : '§10.7.3.1',
      clear: (dia) => minClearSpacingColumn(EDITION, { barDiameterMm: dia, maxAggregateSizeMm: c.aggregate ?? 0 }).minClear, clearClause: '§25.2.3', clearText: 'max(1.5·db; 40 mm; 4/3·dagg)',
      ...(Number.isFinite(pitchMost) ? { pitch: { most: pitchMost, clause: criterion <= hxMost ? CRITERION : inpres ? 'INPRES-CIRSOC 103-II 2.3.6 (d)' : '§18.7.5.2' } } : {}),
    },
    clause: { flexure: '§22.4, §22.2', layout: '§25.2.3, §10.6.1.1', shear: '§22.5, §22.5.2.2', step: '§10.7.4.1, §10.7.4.2' },
    method: [{ label: 'rcSheets.round.s.method', formula: "0.85·f'c, a = β1·c (§22.2.2.4)", value: '' }],
    capacity: (bars, a) => {
      const run = <T>(f: (s: Parameters<Parameters<typeof withSection<T>>[3]>[0]) => T) => withSection({ kind: 'circle', D }, bars, { fc, fy, edition: EDITION, confinement: a.spiral ? 'spiral' : 'ties' }, f);
      const info = run((s) => s.info()), known = new Map<number, number>();
      return {
        max: info.phiPnMax, min: -Math.abs(info.phiPntMax),
        momentAt: (n) => {
          let m = known.get(n);
          if (m === undefined) known.set(n, m = run((s) => Math.max(0, Math.min(...orientations(bars.length).map((t) => { const p = s.atAxial(t, n); return p ? Math.hypot(p.phiMnx, p.phiMny) : 0; })))));
          return m;
        },
      };
    },
    shear: (a, x) => aciRoundShear(D, c.cover, c.mat, a, [x.plane.puMin ?? x.plane.pu])[0]!,
    shearText: 'φVn = φ·(Vc(Nu) + Av·fyt·d/s); bw = D, d = 0.8·D (§22.5.2.2); Av = 2·Ab (§22.5.8.5.6)',
    ties: {
      least: code.tieDia, leastClause: code.tie.clause, leastText: code.tie.formula,
      most: (dia, tie) => tieSpacingLimit(dia, tie, D), mostClause: '§25.7.2.1', mostText: 's ≤ min(16·db; 48·de; D)',
    },
    spiral: { least: () => 10, range: clearTurns(c, 0.025, 0.075, 4 / 3), rangeText: 'max(25 mm; 4/3·dagg) ≤ p − db ≤ 75 mm', clause: '§25.7.3.1, §25.7.3.2', ratio: wound, credit: 'φ = 0.75 (§21.2.2); Pn,max = 0.85·Po (§22.4.2.1)' },
    tensionAt: 'bars', ...(c.seismic ? { tensionAlways: true as const } : {}),
    splice: (a, tension, below) => mixedLap(a.corner, below, (dia) => lap(a, dia, tension), (dia) => straight(a, dia, tension)),
    lap,
    spliceTensionLabel: 'rcSheets.v.colSpliceT', spliceClause: (tension, mixed) => `${tension ? '§25.5.2' : '§25.5.5.1'}${mixed ? (tension ? ', §25.5.2.2' : ', §25.5.5.4') : ''}`,
    spliceText: (tension) => (tension ? '1.3·ld (§25.5.2.1)' : '§25.5.5.1'),
    before: (a) => [
      check('rcSheets.v.slenderMax', klrMax <= 100 + 1e-9, { clause: '§6.2.6', demand: `k·lu/r = ${fmt(klrMax, 1)}`, capacity: '≤ 100' }),
      ...(second > 1 + 1e-6 ? [check('rcSheets.v.secondOrderLimit', second <= 1.4 + 1e-6, { clause: '§6.2.5.3', demand: `M₂/M₁ = ${fmt(second, 2)}`, capacity: '≤ 1.4', ratio: second / 1.4 })] : []),
      ...(code.minimum ? [
        check('rcSheets.v.colMinSide', D >= code.minimum.side - 1e-9, { clause: code.minimum.clause, demand: `${fmt(D * 100, 0)} cm`, capacity: `≥ ${fmt(code.minimum.side * 100, 0)} cm` }),
        check('rcSheets.v.colMinBar', a.corner >= code.minimum.bar, { clause: code.minimum.clause, demand: `Ø${a.corner}`, capacity: `≥ Ø${code.minimum.bar}` }),
      ] : []),
      ...(listed.length ? [] : [check('rcSheets.v.longList', false, { clause: code.minimum?.clause ?? code.tie.clause, demand: `Ø${COLUMN_BAR_RANGE.min} … Ø${COLUMN_BAR_RANGE.max}`, capacity: c.diameters.map((x) => `Ø${x}`).join(' ') })]),
    ],
    after: (a) => {
      if (!c.coverTable) return [];
      const need = a.spiral ? specifiedCoverMm({ element: 'column', exposure: 'interior', dbMm: a.corner, stirrupMm: a.tieDia, control: c.coverTable.control, spiral: true }) : 0;
      return [
        mainCoverCheck(c.cover, a.tieDia, a.corner, c.coverTable.control, fmt),
        ...(a.spiral ? [check('rcSheets.round.v.spiralCover', c.cover * 1000 >= need - 1e-6, { clause: 'Tabla 20.5.1.3.1', demand: `${fmt(c.cover * 1000, 0)} mm`, capacity: `≥ ${fmt(need, 0)} mm` })] : []),
      ];
    },
    ...(inpres ? {
      seismic: (a: ColumnAdopted) => roundSeismic103(inpres, a), dress: (a: ColumnAdopted) => confineRing103(inpres, a), enough: (a: ColumnAdopted) => roundEnough103(inpres, a),
    } : {}),
    ...(seismic ? {
      seismic: (a: ColumnAdopted) => aciSeismic({ d, c: { ...c, seismic }, a, fmt, minMn }),
      dress: (a: ColumnAdopted) => confineRing({ d, c: { ...c, seismic }, a, fmt, minMn }),
      ...(minMn > 0 ? { enough: (a: ColumnAdopted) => leastNominal(d, c, a) >= minMn - 1e-6 } : {}),
    } : {}),
  };
};
