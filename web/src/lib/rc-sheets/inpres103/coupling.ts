import { clauses103, type Settings103 } from '../../codes/inpres103/basis';
import { swayShear } from '../../codes/inpres103/beam';
import { COUPLING_103, HELD_103, couplingDiagonal, couplingOverstrength, plainCoupling } from '../../codes/inpres103/wall';
import { barArea, roundDown } from '../bars';
import type { BeamContext, BeamDemand, BeamRow } from '../beam-row';
import type { Fmt } from '../format';
import { lintelBeamDemand } from '../lintel-demand';
import { check, ratioOf, tieDiametersOf, tieFloorOf, type BeamAdopted, type CheckLine } from '../types';
import { diagonalBars, type CouplingDiagonal } from '../wall-openings-row';
import type { LintelDemand } from '../wall-row';
import { overstrength103 } from './beam';
import type { BeamFrame103, FrameCases103 } from './types';

export type LintelRow = BeamRow & { diagonal?: CouplingDiagonal };

const SIDE_PITCH = 0.075;
/** What a beam of the frame lacks that diagonal bars give. */
const SHEARED: ReadonlySet<string> = new Set(['rcSheets.inpres.v.diagonal', 'rcSheets.inpres.v.shearMost', 'rcSheets.v.seisBeamVe']);

/** What each earthquake case alone gives a lintel at the openings' edges, and the gravity shear that comes with it. */
export function lintelFrame103(l: Pick<LintelDemand, 'key'>, cases: FrameCases103 | undefined): BeamFrame103 | undefined {
  const alone = cases?.walls.flatMap((w) => w.lintels ?? []).find((x) => x.key === l.key);
  if (!cases || !alone) return undefined;
  const by = new Map(alone.combos.map((k) => [k.combo, k] as const)), read = cases.quakes.map((q) => ({ k: q.factor, c: by.get(q.name) }));
  const shears = cases.gravities.flatMap((g) => (['vStart', 'vEnd'] as const).map((e) => Math.abs(g.reduce((t, [name, k]) => t + k * (by.get(name)?.[e] ?? NaN), 0))));
  return {
    gravity: { max: Math.max(...shears), min: Math.min(...shears) },
    quake: { start: read.map(({ k, c }) => k * (c?.mStart ?? NaN)), end: read.map(({ k, c }) => k * (c?.mEnd ?? NaN)), v: read.map(({ k, c }) => (c ? k * Math.max(Math.abs(c.vStart), Math.abs(c.vEnd)) : NaN)) },
  };
}

export interface Lintel103 {
  settings: Settings103; ctx: BeamContext; cases?: FrameCases103; adopted?: BeamAdopted; fmt: Fmt;
  design: (d: BeamDemand, c: BeamContext, a?: BeamAdopted) => BeamRow;
}

const sine = (l: Pick<LintelDemand, 'span' | 'depth' | 'thickness'>, cover: number): number => Math.sin(Math.atan2(Math.max(0, l.depth - 2 * cover - l.thickness / 5), l.span));

/**
 * A lintel between two piers the earthquake bends. A slender or lightly sheared one is a beam of the
 * frame; any other takes the whole of the earthquake's shear and moment in two groups of diagonal
 * bars, held by horizontal bars and stirrups over all of it, and its straight bars carry the gravity.
 */
export function lintelRow103(l: LintelDemand, level: string | undefined, o: Lintel103): LintelRow {
  const { fc, fy } = o.ctx.mat, quake = l.combos.filter((k) => k.seismic), shearOf = (k: LintelDemand['combos'][number]) => Math.max(Math.abs(k.vStart), Math.abs(k.vEnd)), vu = Math.max(0, ...quake.map(shearOf));
  const d = lintelBeamDemand(l, level), rule = plainCoupling(o.settings, { ln: l.span, h: l.depth, b: l.thickness, d: l.depth - o.ctx.cover, fc }, vu), frame = lintelFrame103(l, o.cases);
  const framed = frame ? { ...d, inpres: frame } : d;
  if (!quake.length || (rule.plain && !o.design(framed, o.ctx).verifications.some((x) => !x.ok && SHEARED.has(x.label)))) return o.design(framed, o.ctx, o.adopted);

  const still = l.combos.filter((k) => !k.seismic), { seismic: _s, ...calm } = o.ctx;
  const own: BeamDemand = { ...lintelBeamDemand({ ...l, combos: still.length ? still : l.combos.map((k) => ({ ...k, vStart: 0, mStart: 0, nStart: 0, vEnd: 0, mEnd: 0, nEnd: 0, mSpan: 0, nSpan: 0 })) }, level), combos: still.length ? lintelBeamDemand({ ...l, combos: still }, level).combos : [] };
  const stout = o.ctx.diameters.filter((x) => (6 * x) / 1000 >= tieFloorOf(o.ctx) - 1e-9), asked = Math.max(vu, ...l.combos.map((k) => Math.max(shearOf(k), (2 * Math.max(Math.abs(k.mStart), Math.abs(k.mEnd))) / l.span))), sin = sine(l, o.ctx.cover), need = sin > 1e-6 ? couplingDiagonal(asked, fy, sin) : Infinity, group = diagonalBars(Number.isFinite(need) ? need * 100 : 0, stout.length ? stout : o.ctx.diameters, Math.hypot(l.span, l.depth - 2 * o.ctx.cover), fy, fc, COUPLING_103.anchorage);
  const cl = clauses103(o.settings).wall.coupling, rho = COUPLING_103.held / fy, widest = (6 * group.dia) / 1000, first = o.design(own, calm, o.adopted);
  const adopted = o.adopted ?? held(l, first.adopted, { rho, most: widest, ctx: o.ctx }), row = o.adopted ? first : { ...o.design(own, calm, adopted), proposed: adopted, isAdopted: false };
  const st = adopted.stirrups, across = (st.legs * barArea(st.dia) * 1e-4) / (st.spacing * l.thickness), sides = adopted.torsionLong, most = Math.min(widest, sides ? (6 * sides.dia) / 1000 : Infinity), along = sides ? (sides.count * barArea(sides.dia) * 1e-4) / (l.thickness * l.depth) : 0;
  const has = group.bars * barArea(group.dia), pct = (x: number) => `${o.fmt(x * 100, 2)} %`, lines: CheckLine[] = [
    check('rcSheets.v.couplingDiagonal', has >= need - 1e-6, { clause: `${cl}, 3.8.1.4`, demand: `Asd = Vu/(2·0.90·fy·sen α) = ${o.fmt(need)} cm² (${asked > vu + 1e-6 ? `2·Mu/Ln = ${o.fmt(asked)} kN, ` : ''}Vu = ${o.fmt(vu)} kN${rule.plain ? '' : ` > ${o.fmt(rule.share)}·(Ln/hb)·√f'c·bw·d = ${o.fmt(rule.limit)} kN`})`, capacity: `${group.bars} Ø${group.dia} = ${o.fmt(has)} cm²`, ratio: ratioOf(need, has) }),
    check('rcSheets.inpres.v.couplingHeld', across >= rho - 1e-6 && along >= rho - 1e-6 && st.spacing <= most + 1e-9, { clause: '3.8.1.4 (b)', demand: `ρ ≥ 2.10/fy = ${pct(rho)} · s ≤ 6·db = ${o.fmt(most * 100, 1)} cm`, capacity: `${pct(along)} · ${pct(across)} · Ø${st.dia} c/${o.fmt(st.spacing * 100, 1)}`, ratio: Math.max(ratioOf(rho, across), ratioOf(rho, along), ratioOf(st.spacing, most)) }),
  ];
  return { ...row, demand: { ...row.demand, combos: d.combos, vu: d.vu }, diagonal: { ...group, held: heldAcross(l, adopted, o.ctx) }, verifications: [...row.verifications, ...lines], status: lines.some((x) => !x.ok) ? 'fail' : row.status };
}

/** The stirrups and side bars that hold a lintel's diagonals over its whole section. */
function held(l: LintelDemand, a: BeamAdopted, o: { rho: number; most: number; ctx: BeamContext }): BeamAdopted {
  const floor = tieFloorOf(o.ctx), ties = tieDiametersOf(o.ctx), fits = (dia: number) => roundDown(Math.min(o.most, a.stirrups.spacing, (2 * barArea(dia) * 1e-4) / (o.rho * l.thickness)) + 1e-9, 0.005);
  const dia = ties.find((x) => x >= a.stirrups.dia && fits(x) >= floor - 1e-9) ?? ties.at(-1)!, web = l.depth - 2 * o.ctx.cover, asked = o.rho * l.thickness * l.depth * 1e4;
  const list = [...o.ctx.diameters].sort((p, q) => p - q), perSide = (x: number) => Math.max(1, Math.ceil(asked / (2 * barArea(x)) - 1e-9)), side = list.find((x) => (6 * x) / 1000 >= floor - 1e-9 && web / (perSide(x) + 1) >= SIDE_PITCH - 1e-9) ?? list.at(-1)!;
  return { ...a, stirrups: { dia, legs: Math.max(2, a.stirrups.legs), spacing: Math.max(floor, Math.min(fits(dia), roundDown((6 * side) / 1000 + 1e-9, 0.005))) }, torsionLong: { count: 2 * perSide(side), dia: side, perSide: perSide(side) } };
}

/** How its horizontals are held in their turn: how far they enter the walls, and the ties across each stirrup, one to every bar a held one does not stand within 200 mm of. */
function heldAcross(l: LintelDemand, a: BeamAdopted, ctx: BeamContext): NonNullable<CouplingDiagonal['held']> {
  const per = a.torsionLong?.perSide ?? 0, pitch = (l.depth - 2 * ctx.cover) / (per + 1), every = Math.max(1, Math.floor(HELD_103.apart / pitch + 1e-9));
  return { enters: COUPLING_103.enters, ties: Math.ceil(per / every), dia: tieDiametersOf(ctx).find((x) => x >= (a.torsionLong?.dia ?? 0) / 4 - 1e-9) ?? a.stirrups.dia };
}

/** Vob of a lintel as designed, kN. */
export function lintelOverstrength103(l: LintelDemand, row: LintelRow, o: Pick<Lintel103, 'settings' | 'ctx'>): number {
  if (row.diagonal) return couplingOverstrength(row.diagonal.bars * barArea(row.diagonal.dia), o.ctx.mat.fy, sine(l, o.ctx.cover));
  const mo = overstrength103(row.demand, o.ctx, (s) => row.adopted.at?.[s] ?? row.adopted, row.adopted.stirrups.dia, o.settings);
  return swayShear(mo.start, mo.end, l.span);
}
