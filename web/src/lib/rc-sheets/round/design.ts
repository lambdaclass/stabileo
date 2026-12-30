import { barArea, roundDown } from '../bars';
import { COLUMN_PRACTICAL_CLEAR, pickPractical } from '../column-layout';
import { columnLabel, stackPattern, tieLabel, unverifiedColumn, type ColumnContext, type ColumnDemand, type ColumnRow, type StackPlace } from '../column-row';
import { stackStep, stepCheck, stockLapBasis } from '../column-stack';
import type { Fmt } from '../format';
import { allowedTie, check, isGenerous, missingForceCheck, nextTie, ratioOf, tieDiametersOf, tieFloorOf, tieSpacingWithin, type CheckLine, type ColumnAdopted, type ComboTable, type StepGroup } from '../types';
import { discArea, discModulus, mostBars, ringArea, ringBars, ringClear, ringFits, ringPitch, ringRadius } from './geometry';
import { governing } from './plane';
import { utilisationOf, type PlaneTuple } from './section';
import type { RoundCase, RoundCode, RoundSpec } from './spec';
import { ANCHOR_TURNS } from './ties';

const ONE = 1 + 1e-6;
/** A hoop is kept in shape by six bars or more, whatever fewer the code admits. */
const PROPOSED_LEAST = 6;
/** What one closer turn or hoop is, m. */
const HOOP_STEP = 0.025, TURN_STEP = 0.005;

type Dress = (dia: number, ring: number) => ColumnAdopted;

/** The narrowest and the widest a layout's hoops or turns may stand, centre to centre, m. */
export function transverseRange(s: RoundSpec, c: ColumnContext, a: ColumnAdopted): { least: number; most: number } {
  if (!a.spiral) return { least: tieFloorOf(c), most: s.ties.most(a.corner, a.tieDia) };
  const [least, most] = s.spiral.range(a.corner, a.tieDia);
  return { least, most };
}

const stepOf = (a: ColumnAdopted) => (a.spiral ? TURN_STEP : HOOP_STEP);

const spiralShort = (s: RoundSpec, a: ColumnAdopted): boolean => {
  const r = a.spiral ? s.spiral.ratio?.(a) : undefined;
  return !!r && r.own < r.least - 1e-9;
};

/** The hoops or the spiral of a ring of bars: the thinnest allowed bar the code takes, as far apart as it lets them. */
export function transverseFor(s: RoundSpec, c: ColumnContext, corner: number, ring: number, spiral: boolean): ColumnAdopted {
  const least = spiral ? Math.max(s.spiral.least(corner), 0) : s.ties.least(corner);
  const own = tieDiametersOf(c);
  let a: ColumnAdopted = { corner, nx: 0, dx: corner, ny: 0, dy: corner, ring, tieDia: allowedTie(c, least) ?? own.at(-1)!, tieSpacing: 0, ...(spiral ? { spiral: true as const } : {}), ...(s.eurocodeBends ? { eurocodeBends: true as const } : {}) };
  for (;;) {
    const { least: lo, most: hi } = transverseRange(s, c, a);
    a = { ...a, tieSpacing: Math.max(lo, roundDown(hi, stepOf(a))) };
    while (spiralShort(s, a) && a.tieSpacing > lo + 1e-9) a = { ...a, tieSpacing: Math.max(lo, roundDown(a.tieSpacing - TURN_STEP, TURN_STEP)) };
    const thicker = nextTie(c, a.tieDia);
    if (!spiralShort(s, a) || !thicker) return a;
    a = { ...a, tieDia: thicker };
  }
}

const shearOf = (s: RoundSpec, a: ColumnAdopted, cases: readonly RoundCase[]) =>
  cases.map((x) => { const p = s.shear(a, x); return { p, ratio: ratioOf(x.plane.v, p) }; });

const served = (s: RoundSpec, a: ColumnAdopted, cases: readonly RoundCase[]): boolean =>
  shearOf(s, a, cases).every((x) => x.ratio <= ONE) && (s.hoops?.(a) ?? 0) <= ONE;

/** Closer hoops first, down to the project's floor, and then a thicker bar. */
function shearFix(s: RoundSpec, c: ColumnContext, start: ColumnAdopted, cases: readonly RoundCase[]): { a: ColumnAdopted; it: number } {
  let a = start, it = 0;
  while (it < 60 && !served(s, a, cases)) {
    const { least } = transverseRange(s, c, a), thicker = nextTie(c, a.tieDia), step = stepOf(a);
    if (a.tieSpacing > least + 1e-9) a = { ...a, tieSpacing: Math.max(least, roundDown(a.tieSpacing - step, step)) };
    else if (thicker) {
      const wide = transverseRange(s, c, { ...a, tieDia: thicker });
      a = { ...a, tieDia: thicker, tieSpacing: Math.max(wide.least, Math.min(0.15, roundDown(wide.most, step))) };
    } else break;
    it++;
  }
  return { a, it };
}

const strong = (s: RoundSpec, d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): boolean => {
  const area = ringArea(a), demands = governing(s.cases(a, area).flatMap((x) => x.tuples)), cap = s.capacity(ringBars(d.b, a, c.cover), a);
  return demands.every((q) => utilisationOf(cap, q) <= ONE) && (s.enough?.(a) ?? true);
};

/** The least steel that carries the demands, cm², with eight bars' ring scaled to it. */
function steelFor(s: RoundSpec, d: ColumnDemand, c: ColumnContext, spiral: boolean): { ast: number; impossible: boolean } {
  const { least, most } = s.steel, dia = s.bars.dias.includes(16) ? 16 : s.bars.dias[0] ?? 16;
  const ref = transverseFor(s, c, dia, 24, spiral), bars = ringBars(d.b, ref, c.cover), area = ringArea(ref);
  const carries = (ast: number) => {
    const cap = s.capacity(bars.map((b) => ({ ...b, area: (b.area * ast) / area })), ref);
    return governing(s.cases(ref, ast).flatMap((x) => x.tuples)).every((q) => utilisationOf(cap, q) <= 1);
  };
  if (!d.cases.length || carries(least)) return { ast: least, impossible: false };
  if (!carries(most)) return { ast: most, impossible: true };
  let lo = least, hi = most;
  for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (carries(mid)) hi = mid; else lo = mid; }
  return { ast: hi, impossible: false };
}

/** The hoops through the joint above a spiral, m: at the code's spacing for ties, 200 mm at most, or no farther than its turns where the joint is confined. */
const jointHoops = (s: RoundSpec, a: ColumnAdopted, confined: boolean): number =>
  confined ? a.tieSpacing : Math.max(HOOP_STEP, roundDown(Math.min(0.2, s.ties.most(a.corner, a.tieDia)), HOOP_STEP));

interface Proposal { layout: ColumnAdopted; iterations: number; exhausted?: true }

/**
 * The storey below's ring first, so every bar goes on up; otherwise, for each allowed diameter, the
 * fewest bars, an even number of them, that keep to the code's spacing and carry the demands, and of
 * those layouts the lightest or one with fewer bars and nearly as light. Where none carries them,
 * the one with the most steel that fits.
 */
function propose(s: RoundSpec, d: ColumnDemand, c: ColumnContext, ast: number, dress: Dress, spiral: boolean, pattern?: StackPlace['pattern']): Proposal {
  const D = d.b, dias = [...(s.bars.dias.length ? s.bars.dias : [16])].sort((p, q) => p - q);
  const code = spiral ? s.bars.spiral : s.bars.ties;
  const holds = (a: ColumnAdopted) => ringFits(D, a, c.cover, s.bars.clear(a.corner)) && ringArea(a) <= s.steel.most + 1e-6 && ringPitch(D, a, c.cover) <= (s.bars.pitch?.most ?? Infinity) + 1e-9;
  const finish = (a: ColumnAdopted, it: number): Proposal => {
    const fixed = shearFix(s, c, a, s.cases(a, ringArea(a)));
    return { layout: s.dress ? s.dress(fixed.a) : fixed.a, iterations: it + fixed.it };
  };
  const confined = (a: ColumnAdopted) => !s.seismic || s.seismic(a, s.cases(a, ringArea(a))).ok;
  if (pattern?.ring && pattern.ring >= code) for (const dia of dias.filter((x) => x <= pattern.maxDia)) {
    const a = dress(dia, pattern.ring);
    if (ringArea(a) < ast - 1e-6 || !holds(a) || !strong(s, d, c, a)) continue;
    const done = finish(a, 0);
    if (served(s, done.layout, s.cases(done.layout, ringArea(done.layout))) && confined(done.layout)) return done;
  }
  const found: Array<Proposal> = [];
  let densest: ColumnAdopted | null = null;
  for (const dia of dias) {
    const one = dress(dia, PROPOSED_LEAST), radius = ringRadius(D, one, c.cover);
    if (radius <= 0) continue;
    const most = mostBars(D, one, c.cover, s.bars.clear(dia));
    const byPitch = s.bars.pitch ? Math.ceil((2 * Math.PI * radius) / s.bars.pitch.most - 1e-9) : 0;
    const even = (n: number) => n + (n % 2);
    let it = 0;
    for (let n = even(Math.max(PROPOSED_LEAST, code, byPitch, Math.ceil(ast / barArea(dia) - 1e-6))); n <= most; n += 2) {
      const a = dress(dia, n);
      if (!holds(a)) break;
      if (!densest || ringArea(a) > ringArea(densest)) densest = a;
      if (strong(s, d, c, a)) { found.push(finish(a, it)); break; }
      it++;
    }
    if (!densest || most >= PROPOSED_LEAST) {
      const fullest = dress(dia, Math.max(PROPOSED_LEAST, most - (most % 2)));
      if (holds(fullest) && (!densest || ringArea(fullest) > ringArea(densest))) densest = fullest;
    }
  }
  const held = found.filter((x) => confined(x.layout)), good = held.length ? held : found;
  const roomy = good.filter((x) => ringClear(D, x.layout, c.cover) >= COLUMN_PRACTICAL_CLEAR - 1e-4);
  const pick = pickPractical(roomy.length ? roomy : good, (x) => ringArea(x.layout), (x) => x.layout.ring!, (x) => x.layout.corner);
  if (pick) return pick;
  return { ...finish(densest ?? dress(dias[0]!, Math.max(PROPOSED_LEAST, code)), 0), exhausted: true };
}

function inTension(s: RoundSpec, d: ColumnDemand, a: ColumnAdopted, cover: number, tuples: readonly PlaneTuple[]): boolean {
  if (s.tensionAlways) return true;
  const reach = s.tensionAt === 'bars' ? ringRadius(d.b, a, cover) / (d.b / 2) : 1;
  return tuples.some((q) => q.pu / discArea(d.b) - (reach * q.m) / discModulus(d.b) < -1e-9);
}

export const roundRow = (code: RoundCode) => (d: ColumnDemand, c: ColumnContext, wanted: ColumnAdopted | undefined, fmt: Fmt, stack: StackPlace = {}): ColumnRow => {
  const D = d.b, s = code({ d, c, fmt, stack });
  const adopted = wanted?.ring ? { ...wanted, eurocodeBends: s.eurocodeBends } : undefined;
  const missing = missingForceCheck(d.missing, d.cases.length) ?? s.stop;
  if (missing) return unverifiedColumn(d, c, adopted, missing, !!adopted && ringFits(D, adopted, c.cover, s.bars.clear(adopted.corner)), 'rcSheets.v.colSpacing');
  const Ag = discArea(D), spiral = adopted ? !!adopted.spiral : !!c.spiral;
  const { ast, impossible } = steelFor(s, d, c, spiral);
  const first = propose(s, d, c, ast, (dia, ring) => transverseFor(s, c, dia, ring, spiral), spiral, stack.pattern);
  const a = adopted ?? first.layout;

  const area = ringArea(a), cases = s.cases(a, area), all = cases.flatMap((x) => x.tuples);
  const cap = s.capacity(ringBars(D, a, c.cover), a), shears = shearOf(s, a, cases);
  const worst = cases.map((x) => x.tuples.map((q) => ({ q, ratio: utilisationOf(cap, q) })).reduce((w, r) => (r.ratio > w.ratio ? r : w)));
  const ratio = Math.max(0, ...worst.map((x) => x.ratio)), at = worst.findIndex((x) => x.ratio === ratio);
  const gov = cases[at], state = worst[at];
  const shear = Math.max(0, ...shears.map((x) => x.ratio)), vAt = Math.max(0, shears.findIndex((x) => x.ratio === shear));

  const fits = ringFits(D, a, c.cover, s.bars.clear(a.corner)), least = a.spiral ? s.bars.spiral : s.bars.ties;
  const pitch = ringPitch(D, a, c.cover), range = transverseRange(s, c, a), spaced = tieSpacingWithin(a.tieSpacing, range.least, range.most);
  const tieLeast = a.spiral ? s.spiral.least(a.corner) : s.ties.least(a.corner), tieDiaOk = a.tieDia >= tieLeast - 1e-9;
  const volume = a.spiral ? s.spiral.ratio?.(a) : undefined, wound = !volume || volume.own >= volume.least - 1e-9;
  const tension = inTension(s, d, a, c.cover, all), mixed = stack.belowDia !== undefined && stack.belowDia !== a.corner;
  const splice = { tension, length: s.splice(a, tension, stack.belowDia) };
  const step = stackStep(stack.offset, stack.pattern, stackPattern(a)), stepLine = stepCheck(step, fmt, s.clause.step);
  const seis = s.seismic?.(a, cases), ends = s.endHoops?.(a);
  const rhoOk = area >= s.steel.least - 1e-6 && area <= s.steel.cap + 1e-6;
  const cm = (v: number, digits = 1) => fmt(v * 100, digits), listOf = (l: readonly number[]) => l.map((x) => `Ø${x}`).join(' ');
  const [n, m, v] = s.headers, spliceLabel = tension ? s.spliceTensionLabel ?? 'rcSheets.v.colSpliceTension' : 'rcSheets.v.colSpliceC';

  const verifications: CheckLine[] = [
    check('rcSheets.round.v.flexure', ratio <= ONE, { clause: s.clause.flexure, demand: gov?.c.combo ?? '', capacity: '', ratio }),
    ...(s.before?.(a, cases) ?? []),
    ...s.steel.lines(area),
    check('rcSheets.round.v.leastBars', (a.ring ?? 0) >= least, { clause: a.spiral ? s.bars.clause : s.bars.tiesClause ?? s.bars.clause, demand: String(a.ring), capacity: `≥ ${least}` }),
    ...(s.bars.pitch ? [check('rcSheets.round.v.barPitch', pitch <= s.bars.pitch.most + 1e-6, { clause: s.bars.pitch.clause, demand: `${cm(pitch)} cm`, capacity: `≤ ${cm(s.bars.pitch.most, 0)} cm` })] : []),
    check('rcSheets.v.colSpacing', fits, { clause: s.bars.clearClause, capacity: `≥ ${s.bars.clearText}` }),
    ...(!adopted && first.exhausted ? [check('rcSheets.v.colNoLayout', false, { clause: s.clause.layout, demand: `${fmt(Math.max(ast, s.steel.least))} cm²`, capacity: `≤ ${fmt(area)} cm²` })] : []),
    check('rcSheets.round.v.shear', shear <= ONE, { clause: s.clause.shear, ratio: shear, demand: `${fmt(cases[vAt]?.plane.v ?? 0)} kN`, capacity: `${fmt(shears[vAt]?.p ?? 0)} kN` }),
    check(a.spiral ? 'rcSheets.round.v.spiralDia' : 'rcSheets.v.tieDia', tieDiaOk, { clause: a.spiral ? s.spiral.clause : s.ties.leastClause, demand: `Ø${a.tieDia}`, capacity: `≥ Ø${tieLeast}` }),
    ...(!tieDiaOk && allowedTie(c, tieLeast) === null ? [check('rcSheets.v.tieList', false, { clause: a.spiral ? s.spiral.clause : s.ties.leastClause, demand: `≥ Ø${tieLeast}`, capacity: listOf(tieDiametersOf(c)) })] : []),
    check(a.spiral ? 'rcSheets.round.v.spiralPitch' : 'rcSheets.v.tieSpacing', spaced, { clause: a.spiral ? s.spiral.clause : s.ties.mostClause, demand: `${cm(a.tieSpacing)} cm`, capacity: `${cm(range.least)} ≤ ${a.spiral ? 'p' : 's'} ≤ ${cm(range.most)} cm` }),
    ...(volume ? [check('rcSheets.round.v.spiralRatio', wound, { clause: volume.clause, demand: `ρs ≥ ${fmt(volume.least * 100, 2)} %`, capacity: `${fmt(volume.own * 100, 2)} %`, ratio: ratioOf(volume.least, volume.own) })] : []),
    ...(s.after?.(a, cases) ?? []),
    ...(stack.fromBelow ? [check(spliceLabel, true, { clause: s.spliceClause(tension, mixed), capacity: `${cm(splice.length, 0)} cm (Ø${mixed ? `${stack.belowDia}/` : ''}${a.corner})` })] : []),
    ...(stepLine ? [stepLine] : []),
    ...(seis?.checks ?? []),
  ];
  const ok = verifications.every((x) => x.ok), generous = isGenerous(verifications);

  const combos: ComboTable = {
    headers: [n, m, v],
    rows: cases.map((x, i) => {
      const { q, ratio: own } = worst[i]!, r = Math.max(own, shears[i]!.ratio);
      return { combo: x.c.combo, values: [fmt(q.pu, 1), fmt(q.m, 1), fmt(x.plane.v, 1)], ratio: r, ok: r <= ONE, state: { n: q.pu, mx: q.m, my: 0, ratio: own } };
    }),
  };

  const steps: StepGroup[] = [
    { title: 'rcSheets.g.data', steps: [{ label: 'rcSheets.s.section', formula: '⌀', value: `${cm(D, 0)} cm` }, ...s.data, { label: 'rcSheets.round.s.plane', formula: `${m} = √(Mx² + My²); ${v} = √(Vx² + Vy²)`, value: '' }] },
    ...(gov ? [{ title: 'rcSheets.g.slenderness', steps: [{ label: 'rcSheets.s.governs', formula: '', value: gov.c.combo }, ...gov.steps] }] : []),
    {
      title: 'rcSheets.g.interaction',
      steps: [
        ...s.method,
        { label: 'rcSheets.s.tuples', formula: `(${n}, ${m})`, value: String(all.length) },
        { label: 'rcSheets.s.rhoReq', formula: `ρ (${n}, ${m})`, value: `${fmt((ast / (Ag * 1e4)) * 100, 2)} % → ${fmt(ast)} cm²`, ok: !impossible },
        { label: 'rcSheets.s.rhoLimits', formula: s.steel.text, value: `${fmt((area / (Ag * 1e4)) * 100, 2)} %`, ok: rhoOk },
        { label: 'rcSheets.s.adopted', formula: columnLabel(a), value: `${fmt(area)} cm²`, ok: rhoOk && ratio <= ONE },
        { label: 'rcSheets.s.colSpacing', formula: s.bars.clearText, value: `${cm(ringClear(D, a, c.cover))} cm`, ok: fits },
        { label: 'rcSheets.round.s.capacity', formula: gov && state ? `${gov.c.combo}: ${n} = ${fmt(state.q.pu, 1)} kN, ${m} = ${fmt(state.q.m, 1)} kN·m` : '—', value: `${fmt(state ? cap.momentAt(state.q.pu) : 0, 1)} kN·m → ${fmt(ratio, 3)}`, ok: ratio <= ONE },
      ],
    },
    {
      title: 'rcSheets.g.ties',
      steps: [
        { label: a.spiral ? 'rcSheets.round.v.spiralDia' : 'rcSheets.s.tieDia', formula: a.spiral ? s.spiral.clause : `${s.ties.leastText} (${s.ties.leastClause})`, value: `Ø${a.tieDia}`, ok: tieDiaOk },
        { label: a.spiral ? 'rcSheets.round.v.spiralPitch' : 'rcSheets.s.tieSpacing', formula: a.spiral ? `${s.spiral.rangeText} (${s.spiral.clause})` : `${s.ties.mostText} (${s.ties.mostClause})`, value: `${tieLabel(a, fmt)} ≤ ${cm(range.most)} cm`, ok: spaced },
        ...(volume ? [{ label: 'rcSheets.round.v.spiralRatio', formula: `${volume.formula} (${volume.clause})`, value: `${fmt(volume.own * 100, 2)} %`, ok: wound }] : []),
        ...(a.spiral ? [{ label: s.spiral.credit ? 'rcSheets.round.s.spiralCredit' : 'rcSheets.round.s.spiralAsHoops', formula: s.spiral.credit ?? '', value: '' }] : []),
        ...(s.shearSection ? [s.shearSection(a)] : []),
        { label: 'rcSheets.s.colShear', formula: s.shearText, value: fmt(shear, 3), ok: shear <= ONE },
        { label: spliceLabel, formula: s.spliceText(tension), value: `${cm(splice.length, 0)} cm` },
      ],
    },
    ...(seis ? [{ title: seis.title ?? 'rcSheets.g.seismic', steps: seis.steps }] : []),
    { title: 'rcSheets.g.proposal', steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: `ρ → nØ → (${n}, ${m}) ≤ 1; ${v} ≤ 1`, value: String(first.iterations) }] },
  ];

  return {
    family: 'column', key: d.key, mat: c.mat, name: d.name, level: d.level, b: D, h: D, length: d.length, cover: c.cover, demand: d,
    req: { rho: ast / (Ag * 1e4), ast, impossible, governing: gov?.c.combo ?? '', compressionDominated: Math.max(0, ...d.cases.map((x) => x.pu)) > 0.1 * c.mat.fc * 1000 * Ag, barsTension: tension },
    proposed: first.layout, adopted: a, isAdopted: !!adopted, iterations: adopted ? 0 : first.iterations,
    checks: { ratio, ok, area, spacingOk: fits, tieOk: spaced && tieDiaOk && wound, tieMax: range.most, crossties: { x: 0, y: 0 }, rhoOk, shearX: shear, shearY: 0 },
    verifications, combos, status: ok ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    ...stockLapBasis([...c.diameters, a.corner], a.corner, (dia) => s.lap(a, dia, tension), (dia) => s.lap(a, dia, true)),
    ...(stack.fromBelow ? { lap: splice } : {}),
    ...(ends ? { endHoops: { ...ends, so: Math.min(roundDown(ends.so, 0.005), a.tieSpacing) } } : {}),
    ...(stack.onFooting ? { onFooting: true as const } : {}),
    ...(step ? { step } : {}),
    ...(seis?.confinement ? { confinement: { ...seis.confinement, ...(c.seismic?.gravity ? { lapAtFloor: true as const } : {}) } } : {}),
    tieFloor: range.least,
    ...(a.spiral ? { winding: { clause: s.spiral.clause, anchor: s.spiral.turns ?? ANCHOR_TURNS, hoops: jointHoops(s, a, !!seis?.confinement) } } : {}),
    ...(c.aggregate !== undefined ? { aggregate: c.aggregate } : {}),
  };
};
