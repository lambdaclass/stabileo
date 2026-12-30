/** Where a section's neutral axis lies at its strength, and the strains across it, for its figure. */
export interface SectionState {
  /** The outward normal of the compressed face, rad from the section's x. */
  theta: number;
  /** Depth of the neutral axis from the most compressed point, m. */
  c: number;
  /** Strain there, and in the bar farthest from it, compression positive. */
  strain: { edge: number; far: number };
  /** Depth of that bar, m. */
  dt: number;
}

export interface P { x: number; y: number }

const along = (p: P, theta: number) => p.x * Math.cos(theta) + p.y * Math.sin(theta);

/** How far each point lies from the most compressed point of the outline, m, along the depth of the section. */
export const depthFrom = (outline: readonly P[], theta: number): ((p: P) => number) => {
  const edge = Math.max(...outline.map((p) => along(p, theta)));
  return (p) => edge - along(p, theta);
};

/** The part of a convex or concave outline within `c` of its compressed edge; nothing when no part is. */
export function compressedPart(outline: readonly P[], theta: number, c: number, from: readonly P[] = outline): P[] {
  const depth = depthFrom(from, theta), out: P[] = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]!, dp = depth(p) - c, dq = depth(q) - c;
    if (dp <= 0) out.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) { const t = dp / (dp - dq); out.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) }); }
  });
  return out.length > 2 ? out : [];
}

/** The two ends of the neutral axis across the box that holds the outline, or null where it lies outside the section. */
export function neutralAxis(outline: readonly P[], theta: number, c: number): [P, P] | null {
  const depth = depthFrom(outline, theta), whole = Math.max(...outline.map(depth));
  if (!(c > 0) || !(c < whole)) return null;
  const edge = Math.max(...outline.map((p) => along(p, theta)));
  const across = outline.map((p) => -p.x * Math.sin(theta) + p.y * Math.cos(theta));
  const at = (s: number): P => ({ x: (edge - c) * Math.cos(theta) - s * Math.sin(theta), y: (edge - c) * Math.sin(theta) + s * Math.cos(theta) });
  return [at(Math.min(...across)), at(Math.max(...across))];
}

/** The strain at a depth of a plane section, compression positive. */
export const strainAt = (s: Pick<SectionState, 'c' | 'strain' | 'dt'>, depth: number): number =>
  (s.dt > 1e-9 ? s.strain.edge + ((s.strain.far - s.strain.edge) * depth) / s.dt : s.strain.edge);
