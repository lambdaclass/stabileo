import { msg, type EngineMessage } from '../../codes/message';
import { atlasTable, queryAtlas, type AtlasAnswer, type AtlasQuery, type AtlasRow, type AtlasTable } from './atlas';
import { enlarged } from './option-facts';

/** The one dead and live load the pitched cases were computed under, kN/m², over several spacings and slopes. */
const PITCHED = { deadKnM2: 0.35, liveKnM2: 1 } as const;
const ULS = (dead: number, live: number) => 1.2 * dead + 1.6 * live;
/** How far under the lightest line loads computed a roof is still read at them, heavier than it is. */
const LIGHTEST_SHARE = 0.75;
/** The study takes trusses within this share of the lightest as one. */
const STUDY_BAND = 0.05;

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const round2 = (v: number) => Math.round(v * 100) / 100;
const cot = (deg: number) => 1 / Math.tan((deg * Math.PI) / 180);
export const isTriangular = (r: Pick<AtlasRow, 'typology'>): boolean => r.typology.startsWith('triangular') || r.typology === 'fink';

/** A row by the weight of its truss, kg/m, whatever the spacing it was computed at. */
type Line = { row: AtlasRow; kgM: number };

/** Between two computed cases: weight and proportions in proportion, the panels and profiles of the nearer, enlarged when they fall short by more than the study's own band. */
function mix(a: Line, b: Line, k: number): Line {
  const lerp = (x: number, y: number) => x + (y - x) * k, nearer = k < 0.5 ? a : b, kgM = lerp(a.kgM, b.kgM), base = nearer.row;
  const short = kgM / nearer.kgM, grown = (p: string) => (short > 1 + STUDY_BAND ? enlarged(p, short) : p);
  return {
    kgM,
    row: { ...base, interpolated: true, profiles: { topChord: grown(base.profiles.topChord), bottomChord: grown(base.profiles.bottomChord), web: grown(base.profiles.web), post: base.profiles.post && grown(base.profiles.post) }, spanOverDepth: lerp(a.row.spanOverDepth, b.row.spanOverDepth), band: [lerp(a.row.band[0], b.row.band[0]), lerp(a.row.band[1], b.row.band[1])] },
  };
}

const around = (sorted: readonly number[], v: number): [number, number] => {
  const hi = sorted.find((x) => x > v - 1e-6)!, lo = near(hi, v) ? hi : [...sorted].reverse().find((x) => x < v)!;
  return [lo, hi];
};

function joined(a: ReadonlyMap<string, Line>, b: ReadonlyMap<string, Line>, k: (typ: Line) => number): Map<string, Line> {
  if (a === b) return new Map(a);
  return new Map([...a].flatMap(([typ, x]) => { const y = b.get(typ); return y ? [[typ, mix(x, y, k(x))] as const] : []; }));
}

/**
 * What the table knows of a pitched truss. It was computed at one live load, several spacings and
 * several slopes; a plane truss sees its line loads only, so under gravity the spacing read is the
 * one whose line loads are no lighter than the ones asked for in 1.2D + 1.6L nor in D + L. Between
 * two slopes a trapezoidal truss changes little and is read in proportion; a triangular one's depth
 * is its slope's, so it is read over the inverse of its depth, which errs on the heavy side. A
 * suction is read only under the loads it was computed with.
 */
export function queryPitched(q: AtlasQuery & { slopeDeg: number }, t: AtlasTable = atlasTable()): AtlasAnswer {
  const out = (reason: EngineMessage): AtlasAnswer => ({ inDomain: false, reasons: [reason], table: t.id });
  if (q.lateral) return out(msg('knowledge.out.lateral'));
  const cases = t.scenarios.filter((s) => s.slopeDeg > 0), sorted = (k: 'slopeDeg' | 'spacingM') => [...new Set(cases.map((s) => s[k]))].sort((a, b) => a - b);
  const slopes = sorted('slopeDeg'), spacings = sorted('spacingM');
  if (q.slopeDeg < slopes[0]! - 1e-6 || q.slopeDeg > slopes.at(-1)! + 1e-6) return out(msg('knowledge.out.slope', { v: round2(q.slopeDeg), min: slopes[0]!, max: slopes.at(-1)! }));
  const asked = q.spacingM ?? 6, dead = q.deadKnM2 ?? PITCHED.deadKnM2, live = q.liveKnM2;
  let read = asked * Math.max(ULS(dead, live) / ULS(PITCHED.deadKnM2, PITCHED.liveKnM2), (dead + live) / (PITCHED.deadKnM2 + PITCHED.liveKnM2));
  if (q.suctionKnM2 && !(near(live, PITCHED.liveKnM2) && near(dead, PITCHED.deadKnM2))) return out(msg('knowledge.out.suction', { v: q.suctionKnM2 }));
  const [least, most] = [spacings[0]!, spacings.at(-1)!];
  if (!q.suctionKnM2 && read >= LIGHTEST_SHARE * least) read = Math.max(read, least);
  if (read < least - 1e-6 || read > most + 1e-6) {
    const liveAt = (s: number) => round2(Math.min((ULS(PITCHED.deadKnM2, PITCHED.liveKnM2) * s) / asked - 1.2 * dead, 1.6 * ((PITCHED.deadKnM2 + PITCHED.liveKnM2) * s / asked - dead)) / 1.6);
    return out(q.suctionKnM2 ? msg('knowledge.out.spacing', { v: asked }) : msg('knowledge.out.live', { v: live, min: Math.max(0, liveAt(LIGHTEST_SHARE * least)), max: liveAt(most) }));
  }
  let refused: AtlasAnswer | null = null;
  const lines = (slopeDeg: number, spacingM: number): Map<string, Line> => {
    const a = queryAtlas({ ...q, ...PITCHED, slopeDeg, spacingM }, t);
    if (!a.inDomain) { refused ??= a; return new Map(); }
    return new Map(a.rows.map((row) => [row.typology, { row, kgM: row.kgM2 * spacingM }]));
  };
  const [p0, p1] = around(spacings, read), [s0, s1] = around(slopes, q.slopeDeg);
  const atSlope = (s: number) => { const a = lines(s, p0); return joined(a, p1 === p0 ? a : lines(s, p1), () => (read - p0) / (p1 - p0)); };
  const flat = atSlope(s0), steep = s1 === s0 ? flat : atSlope(s1);
  const rows = [...joined(flat, steep, (x) => (isTriangular(x.row) ? (cot(q.slopeDeg) - cot(s0)) / (cot(s1) - cot(s0)) : (q.slopeDeg - s0) / (s1 - s0))).values()].map(({ row, kgM }): AtlasRow => {
    const ratio = isTriangular(row) ? 2 * cot(q.slopeDeg) : row.spanOverDepth, depthM = q.spanM / ratio;
    return {
      ...row, liveKnM2: live, spanOverDepth: round2(ratio), band: isTriangular(row) ? [round2(ratio), round2(ratio)] : [round2(row.band[0]), round2(row.band[1])],
      depthM: round2(depthM), kgM2: round2(kgM / asked), tooDeep: q.maxDepthM !== undefined && depthM > q.maxDepthM + 1e-9,
      ...(near(read, asked) && near(live, PITCHED.liveKnM2) && near(dead, PITCHED.deadKnM2) ? {} : { equivalent: true }),
    };
  });
  if (!rows.length) return refused ?? out(msg('knowledge.out.none'));
  return { inDomain: true, rows: rows.sort((a, b) => a.kgM2 - b.kgM2), table: t.id };
}
