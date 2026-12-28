import type { Geometry } from './shapes';

export type Mechanism = {
  /** How every joint moves without stretching a bar; the largest move is 1. */
  move: { ux: number; uz: number }[];
  /** Joints where bars turn by different amounts: the corners of what is not braced. */
  corners: number[];
};

const TINY = 1e-9;

/** A motion of the joints that stretches no bar and respects the supports, or null when the truss is rigid. */
export function mechanismOf(g: Geometry): Mechanism | null {
  const n = 2 * g.nodes.length;
  const rows: number[][] = [];
  for (const b of g.bars) {
    const p = g.nodes[b.a], q = g.nodes[b.b], length = Math.hypot(q.x - p.x, q.z - p.z);
    if (length < TINY) continue;
    const row = new Array<number>(n).fill(0), c = (q.x - p.x) / length, s = (q.z - p.z) / length;
    row[2 * b.a] = -c; row[2 * b.a + 1] = -s; row[2 * b.b] = c; row[2 * b.b + 1] = s;
    rows.push(row);
  }
  for (const s of g.supports) for (const axis of s.type === 'pinned' ? [0, 1] : [1]) {
    const row = new Array<number>(n).fill(0);
    row[2 * s.node + axis] = 1;
    rows.push(row);
  }

  const columns = Array.from({ length: n }, (_, k) => k);
  let rank = 0;
  for (; rank < Math.min(rows.length, n); rank++) {
    let at: [number, number] = [rank, rank], most = 0;
    for (let i = rank; i < rows.length; i++) for (let j = rank; j < n; j++) if (Math.abs(rows[i][columns[j]]) > most) { most = Math.abs(rows[i][columns[j]]); at = [i, j]; }
    if (most < 1e-7) break;
    [rows[rank], rows[at[0]]] = [rows[at[0]], rows[rank]];
    [columns[rank], columns[at[1]]] = [columns[at[1]], columns[rank]];
    const pivot = rows[rank], c = columns[rank];
    for (let i = 0; i < rows.length; i++) {
      if (i === rank) continue;
      const f = rows[i][c] / pivot[c];
      if (f) for (let j = rank; j < n; j++) rows[i][columns[j]] -= f * pivot[columns[j]];
    }
  }
  if (rank === n) return null;

  const v = new Array<number>(n).fill(0), free = columns[rank];
  v[free] = 1;
  for (let i = 0; i < rank; i++) v[columns[i]] = -rows[i][free] / rows[i][columns[i]];
  const largest = Math.max(...v.map(Math.abs));
  const move = g.nodes.map((_, k) => ({ ux: v[2 * k] / largest, uz: v[2 * k + 1] / largest }));

  const turns: number[][] = g.nodes.map(() => []);
  for (const b of g.bars) {
    const p = g.nodes[b.a], q = g.nodes[b.b], dx = q.x - p.x, dz = q.z - p.z, squared = dx * dx + dz * dz;
    if (squared < TINY) continue;
    const turn = (dx * (move[b.b].uz - move[b.a].uz) - dz * (move[b.b].ux - move[b.a].ux)) / squared;
    turns[b.a].push(turn); turns[b.b].push(turn);
  }
  const scale = Math.max(...turns.flat().map(Math.abs), TINY);
  return { move, corners: turns.flatMap((t, k) => (t.length > 1 && Math.max(...t) - Math.min(...t) > 1e-6 * scale ? [k] : [])) };
}
