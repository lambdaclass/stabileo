/**
 * A strip of a footing as a beam on Winkler springs (GA §6.4, §14.3): nodes every `dx` at most,
 * a spring k·Δx·b at each, the ends stiffened to `ends` times k over a fifth of the length each
 * and back to k linearly; columns as point loads and couples at their nearest node. A spring the
 * strip lifts off is let go and the strip solved again: the soil does not pull.
 */

export interface WinklerLoad { s: number; P: number; M: number }

export interface WinklerStrip {
  /** Length and width, m; flexural stiffness, kN·m²; subgrade modulus, kN/m³. */
  S: number; b: number; EI: number; ks: number;
  /** The spring stiffening at the ends, ×k (GA §14.3: 2). */
  ends: number;
  /** Loads by their position from the strip's start, m: P down, kN; M, kN·m, positive when it bends the strip's bottom in tension past it. */
  loads: readonly WinklerLoad[];
  /** The pressure, kPa, the strip's own weight keeps on the soil: the columns lift it off only past that. */
  preload?: number;
  dx?: number;
}

export interface WinklerResult {
  /** Settlement at each node, m, positive down; the soil pressure the spring there adds to the preload, kPa, minus the preload where the strip lifts off. */
  s: number[]; y: number[]; q: number[];
  /** Moment at each node, kN·m, positive with the bottom in tension: where a couple makes it jump, the side of larger magnitude. */
  M: number[];
  /** Each element's moment at its start and end, kN·m; its shear, kN. */
  Mends: Array<[number, number]>; V: number[];
  /** Whether the contact pattern settled with some of the strip bearing; otherwise the readings are those of the last pass and hold no equilibrium with the soil. */
  settled: boolean;
}

function solveBanded(K: number[][], f: number[], band: number): number[] {
  const n = f.length;
  const a = K.map((r) => [...r]), b = [...f];
  for (let i = 0; i < n; i++) {
    const piv = a[i]![i]!;
    for (let r = i + 1; r < Math.min(n, i + band + 1); r++) {
      const m = a[r]![i]! / piv;
      if (m === 0) continue;
      for (let c = i; c < Math.min(n, i + band + 1); c++) a[r]![c]! -= m * a[i]![c]!;
      b[r]! -= m * b[i]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let t = b[i]!;
    for (let c = i + 1; c < Math.min(n, i + band + 1); c++) t -= a[i]![c]! * x[c]!;
    x[i] = t / a[i]![i]!;
  }
  return x;
}

/** The ends' stiffening at `s` along a strip of length S: `ends` at the ends, down to 1 at a fifth of S in. */
export const endFactor = (s: number, S: number, ends: number): number => {
  const t = Math.min(s, S - s) / (0.2 * S);
  return t >= 1 ? 1 : ends + (1 - ends) * Math.max(0, t);
};

/** The grid's nodes: evenly about `dx` apart, with a node at every load; a free interior node within a quarter step of a load moves onto it. */
function stripNodes(S: number, dx: number, at: readonly number[]): number[] {
  const n = Math.max(2, Math.ceil(S / dx)) + 1, h = S / (n - 1);
  const s = Array.from({ length: n }, (_, i) => i * h), pinned = new Set<number>([0, n - 1]);
  const extra: number[] = [];
  for (const x of at) {
    const i = Math.round(x / h);
    if (Math.abs(s[i]! - x) < 1e-9) { pinned.add(i); continue; }
    if (!pinned.has(i) && Math.abs(s[i]! - x) < h / 4) { s[i] = x; pinned.add(i); continue; }
    extra.push(x);
  }
  return [...s, ...extra].sort((a, b) => a - b).filter((x, i, all) => i === 0 || x - all[i - 1]! > 1e-9);
}

export function winklerStrip(w: WinklerStrip): WinklerResult {
  const at = w.loads.map((p) => Math.max(0, Math.min(w.S, p.s)));
  const s = stripNodes(w.S, w.dx ?? 0.2, at), n = s.length;
  const Ls = s.slice(1).map((x, i) => x - s[i]!);
  const N = 2 * n;
  const K = Array.from({ length: N }, () => new Array<number>(N).fill(0));
  const f = new Array<number>(N).fill(0);
  const e = w.EI;
  const keOf = (L: number) => [
    [12 * e / L ** 3, 6 * e / L ** 2, -12 * e / L ** 3, 6 * e / L ** 2],
    [6 * e / L ** 2, 4 * e / L, -6 * e / L ** 2, 2 * e / L],
    [-12 * e / L ** 3, -6 * e / L ** 2, 12 * e / L ** 3, -6 * e / L ** 2],
    [6 * e / L ** 2, 2 * e / L, -6 * e / L ** 2, 4 * e / L],
  ];
  for (let el = 0; el < n - 1; el++) { const ke = keOf(Ls[el]!); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) K[2 * el + i]![2 * el + j]! += ke[i]![j]!; }
  const stiff = s.map((x) => w.ks * endFactor(x, w.S, w.ends));
  const area = s.map((_, i) => (w.b * ((Ls[i - 1] ?? 0) + (Ls[i] ?? 0))) / 2);
  const preload = w.preload ?? 0;
  w.loads.forEach((p, k) => {
    const i = s.findIndex((x) => Math.abs(x - at[k]!) < 1e-9);
    f[2 * i]! += p.P;
    f[2 * i + 1]! += p.M;
  });
  let contact = s.map(() => true), u: number[] = [], settled = false;
  for (let pass = 0; pass <= n; pass++) {
    const Kc = K.map((r) => [...r]);
    const loads = [...f];
    area.forEach((a, i) => {
      if (contact[i]) Kc[2 * i]![2 * i]! += stiff[i]! * a;
      else loads[2 * i]! += preload * a;
    });
    u = solveBanded(Kc, loads, 3);
    const next = s.map((_, i) => stiff[i]! * u[2 * i]! + preload > 0);
    if (!next.some(Boolean)) break;
    if (next.every((c, i) => c === contact[i])) { settled = true; break; }
    contact = next;
  }
  const y = s.map((_, i) => u[2 * i]!);
  const q = y.map((v, i) => (contact[i] ? stiff[i]! * v : -preload));
  const curv = (el: number, xi: number) => {
    const L = Ls[el]!, v1 = u[2 * el]!, t1 = u[2 * el + 1]!, v2 = u[2 * el + 2]!, t2 = u[2 * el + 3]!;
    return ((-6 + 12 * xi) * v1 + L * (-4 + 6 * xi) * t1 + (6 - 12 * xi) * v2 + L * (-2 + 6 * xi) * t2) / (L * L);
  };
  const Mends = Ls.map((_, el) => [-e * curv(el, 0), -e * curv(el, 1)] as [number, number]);
  const M = s.map((_, i) => {
    const parts = [...(i > 0 ? [Mends[i - 1]![1]] : []), ...(i < n - 1 ? [Mends[i]![0]] : [])];
    return parts.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a));
  });
  const V = Mends.map(([a, b], el) => (b - a) / Ls[el]!);
  return { s, y, q, M, Mends, V, settled };
}
