import { bucklingLeg, clauses103, type Settings103 } from '../../codes/inpres103/basis';
import { HELD_103, confinedLength, confinedSpacing, criticalAxis, holdingOf, wallAsh } from '../../codes/inpres103/wall';
import { CIRSOC201_DESIGN_EDITION } from '../../engine/codes/argentina/cirsoc201-basis';
import { withSection } from '../../engine/codes/argentina/cirsoc201-section';
import { barArea, roundDown } from '../bars';
import { confinedOptions, confinedTies, tiesClear, type ColumnDemand, type ColumnRow } from '../column-row';
import type { Fmt } from '../format';
import { legDemand, pierCombos, type PierCombo, type PierSection } from '../pier-design';
import type { Pier, PierWall } from '../piers';
import { check, ratioOf, tieDiametersOf, tieFloorOf, type CheckLine, type ColumnAdopted, type TransverseList } from '../types';
import type { WallDemand, WallRow } from '../wall-row';
import type { FrameCases103, WallPlace103 } from './types';

/** The cases that bend the pier along a leg at least this share of the one that bends it most speak of its shear too. */
const SPEAKS = 0.7;
const ENDS_AT = 0.05;

export type LegPlace103 = Pick<WallPlace103, 'whole' | 'axis' | 'section' | 'quake'>;

const way = (w: Pick<PierWall, 'plan'>) => { const dx = w.plan.x2 - w.plan.x1, dy = w.plan.y2 - w.plan.y1, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l, l }; };

/** Mn of a pier's section under `n` kN bent the way of (mx, my), kN·m, with no φ, and its neutral axis, m. */
function strengthOf(s: PierSection, n: number, mx: number, my: number): { mn: number; c: number } {
  return withSection(s.outline, s.bars, { ...s.mat, edition: CIRSOC201_DESIGN_EDITION }, (x) => {
    let phi = 0.9, out = { mn: 0, c: Infinity };
    for (let k = 0; k < 6; k++) {
      const state = x.momentCapacityAtAxial(phi * n, mx, my)?.state;
      if (!state) break;
      out = { mn: Math.hypot(state.Mnx, state.Mny), c: state.c };
      if (Math.abs(state.phi - phi) < 1e-3) break;
      phi = state.phi;
    }
    return out;
  });
}

/** What stiffens a leg's two ends: a column of the pier, or a wall it meets. */
function edgeOf(d: WallDemand, pier: Pier): { b: number; area: number } | undefined {
  const u = way({ plan: d.plan! }), own = pier.walls.find((w) => w.key === d.key);
  const spanOf = (corners: ReadonlyArray<{ x: number; y: number }>) => {
    const s = corners.map((p) => (p.x - d.plan!.x1) * u.x + (p.y - d.plan!.y1) * u.y), r = corners.map((p) => -(p.x - d.plan!.x1) * u.y + (p.y - d.plan!.y1) * u.x);
    return { s0: Math.min(...s), s1: Math.max(...s), r0: Math.min(...r), r1: Math.max(...r) };
  };
  const parts = [...pier.columns.map((c) => spanOf(c.corners)), ...pier.walls.filter((w) => w !== own).map((w) => spanOf(w.corners))].filter((p) => p.r0 < d.thickness / 2 && p.r1 > -d.thickness / 2);
  const ends = [0, u.l].map((at) => parts.filter((p) => p.s0 <= at + ENDS_AT && p.s1 >= at - ENDS_AT).map((p) => ({ b: p.r1 - p.r0, area: (p.r1 - p.r0) * (p.s1 - p.s0) })).sort((p, q) => q.area - p.area)[0]);
  return ends[0] && ends[1] ? { b: Math.min(ends[0].b, ends[1].b), area: Math.min(ends[0].area, ends[1].area) } : undefined;
}

/** The length a leg shears over, m: its own and what the columns at its ends stand out of it, where no other leg runs on. */
function webOf(d: WallDemand, pier: Pier, geo: ReadonlyMap<string, PierWall>): number {
  const u = way({ plan: d.plan! }), along = (p: { x: number; y: number }) => (p.x - d.plan!.x1) * u.x + (p.y - d.plan!.y1) * u.y, across = (p: { x: number; y: number }) => Math.abs((p.y - d.plan!.y1) * u.x - (p.x - d.plan!.x1) * u.y);
  const runsOn = (at: number) => [...geo.values()].some((w) => { const a = { x: w.plan.x1, y: w.plan.y1 }, b = { x: w.plan.x2, y: w.plan.y2 }, s = [along(a), along(b)]; return w.key !== d.key && across(a) < ENDS_AT && across(b) < ENDS_AT && (at > 0 ? Math.max(...s) > at + ENDS_AT : Math.min(...s) < -ENDS_AT); });
  const out = (at: number) => (runsOn(at) ? 0 : Math.max(0, ...pier.columns.filter((c) => c.legs.includes(d.key)).map((c) => { const s = c.corners.map(along); return Math.min(...s) <= at + ENDS_AT && Math.max(...s) >= at - ENDS_AT ? (at > 0 ? Math.max(...s) - at : -Math.min(...s)) : 0; })));
  return u.l + out(0) + out(u.l);
}

export interface PierSystem103 { pier: Pier; walls: readonly WallDemand[]; columns: readonly ColumnDemand[]; geo: ReadonlyMap<string, PierWall>; cases: FrameCases103; combos: readonly PierCombo[] }

/** Each leg of a pier as part of its whole section: how long it is that way, its strength and what every case asks of it, and the leg's part of the shear. */
export function legPlaces103(o: PierSystem103, section: PierSection): Map<string, LegPlace103> {
  const own = <T extends { key: string }>(list: readonly T[], all: readonly T[]) => all.flatMap((d) => { const x = list.find((y) => y.key === d.key); return x ? [x] : []; });
  const walls = own(o.cases.walls, o.walls), columns = own(o.cases.columns, o.columns), alone = new Map(pierCombos(o.pier, walls, columns).combos.map((k) => [k.combo, k] as const));
  const seismic = new Set(o.walls.flatMap((d) => d.combos.filter((k) => k.seismic).map((k) => k.combo))), press = o.combos.filter((k) => seismic.has(k.combo)).map((k) => k.n), pu = Math.max(0, ...press);
  const steel = section.bars.reduce((t, b) => t + b.area * 1e4, 0), out = new Map<string, LegPlace103>(), known = new Map<string, { mn: number; c: number }>();
  const strength = (mx: number, my: number) => {
    const key = `${Math.round((Math.atan2(my, mx) * 180) / Math.PI)}`, has = known.get(key);
    if (has) return has;
    const s = strengthOf(section, pu, mx, my);
    known.set(key, s);
    return s;
  };
  for (const d of o.walls) {
    const alike = walls.find((w) => w.key === d.key);
    if (!d.plan || !alike) continue;
    const u = way({ plan: d.plan }), quakes = o.cases.quakes.map((q) => ({ q, k: alone.get(q.name), v: 0 })), leg = legDemand(alike, o.pier, columns, o.geo);
    const along = quakes.map(({ q, k }) => (k ? Math.abs(k.my * u.x - k.mx * u.y) * q.factor : 0)), lead = along.reduce((w, x, i) => (x > along[w]! ? i : w), 0), k = quakes[lead]?.k;
    if (!k || !(along[lead]! > 1e-6)) continue;
    const both = [strength(k.mx, k.my), strength(-k.mx, -k.my)], mn = Math.max(...both.map((x) => x.mn)), me = Math.hypot(k.mx, k.my) * o.cases.quakes[lead]!.factor;
    const vOf = (i: number) => Math.abs(leg.combos.find((x) => x.combo === o.cases.quakes[i]!.name)?.vu ?? 0) * o.cases.quakes[i]!.factor;
    const v = Math.max(...along.map((x, i) => (x >= SPEAKS * along[lead]! ? (vOf(i) * along[lead]!) / x : 0)));
    const at = o.pier.outline.outer.map((p) => p.x * u.x + p.y * u.y), edge = edgeOf(d, o.pier);
    out.set(d.key, { whole: { lw: Math.max(...at) - Math.min(...at), web: webOf(d, o.pier, o.geo), ...(edge ? { edge } : {}) }, axis: Math.max(...both.map((x) => x.c)), section: { mn, steel }, quake: { m: me, v } });
  }
  return out;
}

/** Of the project's bars, those whose ties can stand as close as a hinge zone holds them; all where none can. */
export function tiedBars103(list: readonly number[], s: Settings103, floor: number): number[] {
  const kept = list.filter((x) => (holdingOf(s.ductility, 420).hinge * x) / 1000 >= floor - 1e-9);
  return kept.length ? kept : [...list];
}

/** A column inside a pier as the edge of its walls: the ties that hold its bars and confine it by chapter 3, and what says so. */
export function zoneOf103(s: Settings103, d: ColumnDemand, a: ColumnAdopted, legs: readonly WallRow[], c: TransverseList & { cover: number; mat: { fc: number; fy: number } }, fixed: boolean, fmt: Fmt): { adopted: ColumnAdopted; lines: CheckLine[]; confinement?: ColumnRow['confinement'] } {
  const cl = clauses103(s).wall, { fc, fy } = c.mat, fyt = Math.min(fy, 500), hold = holdingOf(s.ductility, fy), read = legs.flatMap((l) => (l.seismic?.capacity ? [l.seismic.capacity] : []));
  if (!read.length) return { adopted: a, lines: [] };
  const hinge = read.some((x) => x.hinge), dias = [a.corner, ...(a.nx ? [a.dx] : []), ...(a.ny ? [a.dy] : [])], thin = Math.min(...dias), thick = Math.max(...dias), floor = tieFloorOf(c);
  const core = { b: Math.max(0.05, d.b - 2 * c.cover), h: Math.max(0.05, d.h - 2 * c.cover) }, ratio = (d.b * d.h) / (core.b * core.h);
  const need = read.reduce((w, x) => { const cc = criticalAxis(s, x.phi, x.lw); return hinge && x.axis > (s.ductility === 'limited' ? 0.8 : 1) * cc && confinedLength(s.edition, x.axis, cc) > 0 ? Math.max(w, wallAsh(s, { c: x.axis, lw: x.lw, ratio, fc, fyt })) : w; }, 0);
  const terms = [{ name: `${hinge ? hold.hinge : hold.above}·db`, value: ((hinge ? hold.hinge : hold.above) * thin) / 1000 }, ...(need > 0 ? confinedSpacing(s.ductility, thin, Math.min(d.b, d.h)) : [])], widest = terms.reduce((p, q) => (q.value < p.value ? q : p));
  const ash = (x: ColumnAdopted) => { const t = confinedTies(d, x, c), leg = barArea(x.tieDia); return { b: { has: (2 + t.x) * leg, need: need * x.tieSpacing * core.b * 1e4 }, h: { has: (2 + t.y) * leg, need: need * x.tieSpacing * core.h * 1e4 } }; };
  const holds = (x: ColumnAdopted) => { const o = ash(x); return o.b.has >= o.b.need - 1e-9 && o.h.has >= o.h.need - 1e-9 && barArea(x.tieDia) >= bucklingLeg(barArea(thick), fy, fyt, x.tieSpacing, thick) - 1e-9; };
  let own = a;
  if (!fixed) {
    const list = tieDiametersOf(c).filter((x) => x >= a.tieDia), start = Math.min(a.tieSpacing, Math.max(floor, roundDown(widest.value, 0.005)));
    const steps = Array.from({ length: Math.floor((start - floor) / 0.01 + 1e-9) + 1 }, (_, i) => Math.round((start - 0.01 * i) * 1000) / 1000), { confined: _was, ...plain } = a;
    const all = list.flatMap((tieDia) => confinedOptions(d, { ...plain, tieDia }, c).map((o): ColumnAdopted => ({ ...plain, tieDia, tieSpacing: start, ...(o.x || o.y ? { confined: o } : {}) }))).filter((x) => tiesClear(d, x, c.cover));
    const found = all.flatMap((x) => steps.map((tieSpacing) => ({ ...x, tieSpacing })).filter(holds).slice(0, 1));
    const steel = (x: ColumnAdopted) => { const t = confinedTies(d, x, c); return ((4 + t.x + t.y) * barArea(x.tieDia)) / x.tieSpacing; };
    own = found.length ? found.reduce((w, x) => (steel(x) < steel(w) - 1e-9 ? x : w)) : { ...(all.at(-1) ?? { ...plain, tieDia: list.at(-1) ?? a.tieDia }), tieSpacing: steps.at(-1) ?? a.tieSpacing };
  }
  const at = ash(own), ties = confinedTies(d, own, c), ate = bucklingLeg(barArea(thick), fy, fyt, own.tieSpacing, thick), pitch = Math.max((d.b - 2 * c.cover) / (a.nx + 1), (d.h - 2 * c.cover) / (a.ny + 1));
  return {
    adopted: own, ...(need > 0 ? { confinement: { lo: d.length / 2, so: own.tieSpacing, middle: own.tieSpacing, tied: true, lapAtFloor: true, clauses: { end: cl.confinement, middle: cl.holding, lap: cl.laps, joint: cl.confinement } } } : {}),
    lines: [
      check('rcSheets.inpres.v.wallHeld', own.tieSpacing <= widest.value + 1e-6 && barArea(own.tieDia) >= ate - 1e-9, { clause: cl.holding, demand: `s ≤ ${widest.name} = ${fmt(widest.value * 100, 1)} cm · Ate ≥ ${fmt(ate)} cm²`, capacity: `Ø${own.tieDia} c/${fmt(own.tieSpacing * 100, 1)}`, ratio: Math.max(ratioOf(own.tieSpacing, widest.value), ratioOf(ate, barArea(own.tieDia))) }),
      ...(need > 0 ? [check('rcSheets.v.wallBoundaryAsh', at.b.has >= at.b.need - 1e-6 && at.h.has >= at.h.need - 1e-6, { clause: cl.confinement, demand: `Ash ≥ ${fmt(at.b.need)} · ${fmt(at.h.need)} cm²`, capacity: `${fmt(at.b.has)} · ${fmt(at.h.has)} cm²`, ratio: Math.max(ratioOf(at.b.need, at.b.has), ratioOf(at.h.need, at.h.has)) })] : []),
      ...(pitch > HELD_103.apart + 1e-9 && ties.x + ties.y === 0 && a.nx + a.ny > 0 ? [check('rcSheets.inpres.v.apart', false, { clause: cl.holding, demand: `${fmt(pitch * 100, 1)} cm`, capacity: `≤ ${HELD_103.apart * 100} cm` })] : []),
    ],
  };
}
