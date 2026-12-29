/** The bays of a steel floor, read from its beams: secondary beams evenly spaced along main beams, or beams from column to column. */
type Point = readonly [number, number, number];
export interface BeamLine { key: string; level: string; i: number; j: number; a: Point; b: Point }

export interface FloorBayGeometry {
  level: string; /** The pieces of its secondary and of its main beam. */
  secondary: string[]; main?: string[];
  Lb: number; b: number; spacings: number; np: number; nb: number;
  edge?: 'secondary' | 'main';
  /** The secondary beams are not evenly spaced: outside the simplified method (I.1.2). */
  irregular?: boolean;
}

interface Line { keys: string[]; level: string; i: number; j: number; a: Point; b: Point; L: number; ux: number; uy: number }
const TOL = 0.05, EVEN = 0.1;

const near = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < TOL;
const along = (l: Line, p: Point) => (p[0] - l.a[0]) * l.ux + (p[1] - l.a[1]) * l.uy;
const across = (l: Line, p: Point) => (p[1] - l.a[1]) * l.ux - (p[0] - l.a[0]) * l.uy;
const parallel = (p: Line, q: Line) => Math.abs(p.ux * q.ux + p.uy * q.uy) > 0.999;

function lineOf(l: Pick<Line, 'keys' | 'level' | 'i' | 'j' | 'a' | 'b'>): Line | null {
  const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], L = Math.hypot(dx, dy);
  return L > 0.5 && Math.abs(l.b[2] - l.a[2]) < 0.05 * L ? { ...l, L, ux: dx / L, uy: dy / L } : null;
}

/** Beams end to end made one, across every joint but the stops. */
function joined(lines: readonly Line[], stops: ReadonlySet<number>): Line[] {
  const at = new Map<number, Line[]>(), done = new Set<Line>(), out: Line[] = [];
  for (const l of lines) for (const n of [l.i, l.j]) at.set(n, [...(at.get(n) ?? []), l]);
  const next = (l: Line, node: number): Line | undefined => (stops.has(node) ? undefined : at.get(node)!.find((o) => o !== l && parallel(o, l)));
  for (const l of lines) {
    if (done.has(l)) continue;
    done.add(l);
    const keys = [...l.keys], ends = [l.i, l.j].map((start, side) => {
      let node = start, point = side ? l.b : l.a, o = next(l, start);
      while (o && !done.has(o)) { done.add(o); keys.push(...o.keys); [node, point] = o.i === node ? [o.j, o.b] : [o.i, o.a]; o = next(o, node); }
      return { node, point };
    });
    out.push(lineOf({ keys, level: l.level, i: ends[0]!.node, j: ends[1]!.node, a: ends[0]!.point, b: ends[1]!.point }) ?? l);
  }
  return out;
}

const carriedAt = (main: Line, p: Point): boolean => { const t = along(main, p); return Math.abs(p[2] - main.a[2]) < TOL && Math.abs(across(main, p)) < TOL && t > TOL && t < main.L - TOL; };

/** The spans of a level: from post to post where a line of beams reaches them, else from one of those to the next. */
function spans(lines: readonly Line[], posts: ReadonlySet<number>): Line[] {
  const main = joined(lines, posts).filter((l) => posts.has(l.i) && posts.has(l.j)), taken = new Set(main.flatMap((l) => l.keys));
  const rest = lines.filter((l) => !taken.has(l.keys[0]!)), stops = new Set(posts);
  for (const l of rest) for (const [n, p] of [[l.i, l.a], [l.j, l.b]] as const) if (!stops.has(n) && main.some((m) => carriedAt(m, p))) stops.add(n);
  return [...main, ...joined(rest, stops)];
}

/** Bays in a row with this one: beams end to end on its line, of about its length. */
function baysInLine(l: Line, all: readonly Line[]): number {
  const row = all.filter((o) => o !== l && parallel(o, l) && Math.abs(across(l, o.a)) < TOL && Math.abs(o.L - l.L) <= EVEN * l.L);
  let n = 1;
  for (const start of [l.a, l.b]) {
    let at = start; const left = new Set(row);
    for (;;) {
      const next = [...left].find((o) => near(o.a, at) || near(o.b, at));
      if (!next) break;
      left.delete(next); at = near(next.a, at) ? next.b : next.a; n++;
    }
  }
  return n;
}

function onMain(s: Line, end: Point, all: readonly Line[]) {
  const main = all.find((m) => m !== s && Math.abs(m.ux * s.ux + m.uy * s.uy) < 0.1 && carriedAt(m, end));
  if (!main) return null;
  const ends = all.flatMap((o) => (o === main || parallel(o, main) ? [] : [[o.a, o.b], [o.b, o.a]].filter(([p]) => carriedAt(main, p!)).map(([p, far]) => ({ t: along(main, p!), side: Math.sign(across(main, far!)) }))));
  const at = [0, ...ends.map((e) => e.t).sort((p, q) => p - q).filter((t, k, list) => k === 0 || t - list[k - 1]! > TOL), main.L];
  const gaps = at.slice(1).map((t, k) => t - at[k]!), b = main.L / gaps.length;
  return { main, b, spacings: gaps.length, even: Math.max(...gaps) - Math.min(...gaps) <= EVEN * b, edge: new Set(ends.map((e) => e.side)).size < 2 };
}

/** The spacing of beams that run from column to column, by their parallel neighbours. */
function columnToColumn(s: Line, all: readonly Line[]): Pick<FloorBayGeometry, 'b' | 'np' | 'edge'> | null {
  const offsets = all.filter((o) => {
    if (o === s || !parallel(o, s) || Math.abs(o.a[2] - s.a[2]) > TOL) return false;
    const [p, q] = [along(s, o.a), along(s, o.b)].sort((x, y) => x - y) as [number, number];
    return Math.min(q, s.L) - Math.max(p, 0) > 0.5 * s.L;
  }).map((o) => across(s, o.a)).filter((d) => Math.abs(d) > TOL);
  const left = offsets.filter((d) => d < 0).map((d) => -d), right = offsets.filter((d) => d > 0);
  const sides = [left, right].filter((d) => d.length).map((d) => Math.min(...d));
  if (!sides.length) return null;
  const b = sides.reduce((x, y) => x + y, 0) / sides.length, width = Math.max(0, ...left) + Math.max(0, ...right);
  return b <= s.L * 1.001 ? { b, np: Math.max(1, Math.round(width / b)), ...(sides.length < 2 ? { edge: 'secondary' as const } : {}) } : null;
}

export function floorBays(beams: readonly BeamLine[], posts: ReadonlySet<number>): FloorBayGeometry[] {
  const levels = new Map<string, Line[]>();
  for (const l of beams.map((b) => lineOf({ ...b, keys: [b.key] }))) if (l) levels.set(l.level, [...(levels.get(l.level) ?? []), l]);
  return [...levels].flatMap(([level, raw]) => {
    const lines = spans(raw, posts);
    const carrying = new Set(lines.filter((m) => lines.some((o) => o !== m && !parallel(o, m) && (carriedAt(m, o.a) || carriedAt(m, o.b)))));
    const hung = lines.flatMap((s) => {
      const hosts = [s.a, s.b].flatMap((end) => onMain(s, end, lines) ?? []);
      return hosts.length ? [{ s, host: hosts.find((h) => !h.edge) ?? hosts[0]! }] : [];
    });
    const secondaries = new Set(hung.map((h) => h.s));
    const framed = hung.map(({ s, host }): FloorBayGeometry => ({
      level, secondary: s.keys, main: host.main.keys, Lb: s.L, b: host.b, spacings: host.spacings, np: baysInLine(host.main, lines), nb: baysInLine(s, lines),
      ...(host.edge ? { edge: 'main' as const } : {}), ...(host.even ? {} : { irregular: true }),
    }));
    const beside = (s: Line) => [...secondaries].some((o) => parallel(o, s) && Math.abs(across(s, o.a)) < o.L && along(s, o.a) > -TOL && along(s, o.a) < s.L + TOL);
    const direct = lines.filter((s) => !carrying.has(s) && !secondaries.has(s) && !beside(s)).flatMap((s): FloorBayGeometry[] => {
      const row = columnToColumn(s, lines);
      return row ? [{ level, secondary: s.keys, Lb: s.L, spacings: 1, nb: baysInLine(s, lines), ...row }] : [];
    });
    return [...framed, ...direct];
  });
}
