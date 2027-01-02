import { faceLayout, groupsArea } from '../bars';
import { beamLine as layoutLine, type CutoffInput, type LineAdopted, type LineCode, type LineLayout } from '../beam-line';
import type { BeamContext, BeamRow } from '../beam-row';
import type { Fmt } from '../format';
import { barArea, groupsArea } from '../bars';
import type { BarGroup } from '../types';
import { cutoffStations, type CutoffLegality } from '../cutoff';
import { withLesser, type BendingPair } from '../pulled-through';
import { IS456_BENDS, is456Mat, lapOf, ldOf, rhoMinBeam } from './basis';
import { mrOf, torsionMoment } from './beam-flexure';
import { shearState, vrOf } from './beam-shear';
import { beamRow as is456BeamRow } from './beam';

/** 26.2.3.2: a bar stopped in a tension zone where the shear there is at most ⅔ of what the section takes, or where bars of 36 mm or less continue with twice the area flexure needs and the shear is at most ¾; the extra-stirrup alternative (b) is not taken, so the bar runs on. */
function cutoff(input: CutoffInput): { legality: CutoffLegality; extraStirrups: null } {
  if (!input.inTensionZone) return { legality: 'notInTension', extraStirrups: null };
  const ext = Math.max(input.d, 12 * input.diameterMm / 1000);
  const adjacent = cutoffStations(input.stations, input.placedAt ?? (input.towardEnd ? input.theoretical + ext : input.theoretical - ext));
  const vu = adjacent.length ? Math.max(...adjacent.map(s => Math.abs(s.v))) : Infinity;
  if (vu <= (2 / 3) * input.vn + 1e-9) return { legality: 'lowShear', extraStirrups: null };
  if (input.continuingDoubleArea && input.diameterMm <= 36 && vu <= 0.75 * input.vn + 1e-9) return { legality: 'doubleArea', extraStirrups: null };
  return { legality: 'illegal', extraStirrups: null };
}

/** The line lays bars out against the envelope, whose axial force at a station may be another combination's: it takes no benefit from compression, so each combination's own check holds. */
export const IS456_LINE: LineCode = {
  development: (c, dia) => ldOf(is456Mat(c.mat), dia),
  hooked: (c, dia) => ldOf(is456Mat(c.mat), dia),
  alongBar: true,
  spanRow: is456BeamRow,
  lap: (c, dia, top) => lapOf(is456Mat(c.mat), dia, true, { top, cover: c.cover }),
  minBottom: (c, b, d) => rhoMinBeam(is456Mat(c.mat)) * b * d * 1e4,
  moments: (c, qs) => { const t = is456Mat(c.mat); return qs.map((q) => mrOf(q.demand, c, t, q.tension, q.compression, q.sd, q.sagging, Math.min(0, q.nc ?? 0))); },
  shear: (c, q, st) => {
    const t = is456Mat(c.mat);
    const d = q.demand.h - faceLayout(q.tension, q.demand.b, c.cover, q.sd).centroidFromFace;
    const pt = 100 * groupsArea(q.tension) * 1e-4 / (q.demand.b * Math.max(d, 1e-3));
    const vr = vrOf(t, shearState(t, q.demand.b, q.demand.h, d, 0, q.nc ?? 0, pt), st);
    return { design: vr, nominal: vr };
  },
  cutoff,
  stirrupMax: (_c, _b, d) => Math.min(0.75 * d, 0.3),
  mandrel: (dia) => IS456_BENDS.mandrel(dia, 'longitudinal'),
  hookExtension: (dia) => IS456_BENDS.extension(dia, 90, 'longitudinal'),
  text: {
    cutoff: {
      notInTension: 'IS 456: M = 0',
      lowShear: 'IS 456 26.2.3.2(a): V ≤ ⅔·Vu,r',
      doubleArea: 'IS 456 26.2.3.2(c): As,cont ≥ 2·As,req; V ≤ ¾·Vu,r',
      extraStirrups: '—',
      illegal: '—',
    },
    clause: { envelope: '38.1, 26.5.1.1', bottomRun: '26.2.3.3', fit: '26.3.2', hooks: '26.2.2.1', splices: '26.2.5.1', shear: '40.4' },
    formula: {
      capacity: 'Mu,r(x) ≥ Mu(x) ∀x',
      cut: 'x(Mu,r,cont = Mu) + max(d; 12·Ø) ≥ c + Ld; Ld = Ø·0.87·fy/(4·τbd)',
      third: 'As⁻/3 → x(M = 0) + max(d; 12·Ø; ℓn/16)',
    },
  },
};

const most = (pairs: readonly BendingPair[]): BendingPair => pairs.reduce((w, p) => (p.m > w.m || (p.m === w.m && p.n < w.n) ? p : w), { m: 0, n: 0 });

/** The span with the equivalent moments of 41.4.2 along it where its torsion is designed: every combination's moment at a station with its own torsion there, Me1 on the face in tension and Me2 on the other where Mt passes Mu. */
export function twistedRow(r: BeamRow): BeamRow {
  const env = r.demand.env;
  if (r.req.torsionNeglected || !env?.some((e) => e.twisted?.length)) return r;
  return { ...r, demand: { ...r.demand, env: env.map(({ twisted, ...e }) => {
    if (!twisted) return e;
    const { lesser, ...own } = e, mt = twisted.map((p) => torsionMoment(p.t, r.b, r.h));
    const pos = [{ m: e.pos, n: e.nPos ?? 0 }, ...(lesser?.pos ?? []), ...twisted.map((p, i) => ({ m: p.m + mt[i]!, n: p.n }))];
    const neg = [{ m: e.neg, n: e.nNeg ?? 0 }, ...(lesser?.neg ?? []), ...twisted.map((p, i) => ({ m: mt[i]! - p.m, n: p.n }))];
    const sag = most(pos), hog = most(neg);
    return withLesser({ ...own, pos: sag.m, nPos: sag.n, neg: hog.m, nNeg: hog.n }, { pos, neg });
  }) } };
}

/** The most bars a face takes along the whole line, and how many pairs of runs are tried. */
const CONTINUOUS_BARS = 12, CONTINUOUS_TRIES = 6;

/** The line's largest top and bottom steel in bars that run its whole length, lightest first: where torsion keeps a face in tension along the span, 26.2.3.2 may leave its extra bars nowhere to stop. */
function continuous(p: LineAdopted, diameters: readonly number[]): LineAdopted[] {
  const most = (run: BarGroup, extras: readonly BarGroup[]) => groupsArea([run]) + Math.max(0, ...extras.map((g) => groupsArea([g])));
  const runs = (area: number) => diameters.map((dia) => ({ dia, count: Math.max(2, Math.ceil(area / barArea(dia) - 1e-9)) })).filter((g) => g.count <= CONTINUOUS_BARS);
  const none = (extras: readonly BarGroup[]) => extras.map((g) => ({ ...g, count: 0 })), { cuts: _cuts, ...rest } = p;
  const tops = runs(most(p.top, p.supportTop)), bottoms = runs(most(p.bottom, p.spanBottom));
  return tops.flatMap((top) => bottoms.map((bottom) => ({ ...rest, top, bottom, supportTop: none(p.supportTop), spanBottom: none(p.spanBottom) })))
    .sort((a, b) => groupsArea([a.top, a.bottom]) - groupsArea([b.top, b.bottom])).slice(0, CONTINUOUS_TRIES);
}

/** The bars proposed for the equivalent moments; where they leave a check unmet, the first to meet them all, and if none does the one that meets most, of those the moments alone propose and of bars that run the whole line. */
function proposedFor(rows: BeamRow[], twisted: BeamRow[], lay: (from: BeamRow[], bars?: LineAdopted) => LineLayout, c: BeamContext, fmt: Fmt): LineLayout {
  const order = [...rows].sort((p, q) => (p.demand.line?.index ?? 0) - (q.demand.line?.index ?? 0));
  const unmet = (l: LineLayout) => [l.verifications, ...l.spanAdopted.map((sa, k) => is456BeamRow(order[k]!.demand, c, sa, fmt).verifications)].flat().filter((v) => !v.ok).length;
  const first = lay(twisted);
  let best = { line: first, short: unmet(first) };
  if (!best.short) return first;
  const plain = lay(rows).proposed;
  for (const bars of [plain, ...continuous(plain, c.diameters)]) {
    const line = lay(twisted, bars), short = unmet(line);
    if (short < best.short) best = { line, short };
    if (!short) break;
  }
  if (best.line === first) return first;
  const steps = best.line.steps.map((g) => ({ ...g, steps: g.steps.map((s) => (s.label === 'rcSheets.s.iterations' ? { ...s, value: String(first.iterations) } : s)) }));
  return { ...best.line, proposed: best.line.adopted, isAdopted: false, iterations: first.iterations, steps };
}

export function beamLine(rows: BeamRow[], c: BeamContext, a: LineAdopted | undefined, fmt: Fmt): LineLayout {
  const twisted = rows.map(twistedRow), lay = (from: BeamRow[], bars?: LineAdopted) => layoutLine(from, c, bars, fmt, IS456_LINE);
  const layout = a || twisted.every((r, k) => r === rows[k]) ? lay(twisted, a) : proposedFor(rows, twisted, lay, c, fmt);
  const added = rows.flatMap((r, k) => (twisted[k] === r ? [] : [{ r, mt: Math.max(...r.demand.env!.flatMap((e) => (e.twisted ?? []).map((p) => torsionMoment(p.t, r.b, r.h)))) }]));
  if (!added.length) return layout;
  const [method, ...rest] = layout.steps;
  return { ...layout, steps: [{ ...method!, steps: [...added.map(({ r, mt }) => ({ label: 'rcSheets.is456.s.torsionMoment', formula: `${r.name}: Me(x) = Mu(x) + Mt(x); Mt = Tu·(1 + D/b)/1.7 (41.4.2)`, value: `Mt ≤ ${fmt(mt)} kN·m` })), ...method!.steps] }, ...rest] };
}
