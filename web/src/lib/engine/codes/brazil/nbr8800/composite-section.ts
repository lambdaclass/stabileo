/** Sections of Annex M in half-depth strips: areas and stress resultants. N and mm. */
import type { CompositeSpec, SteelShape } from '../../../design/materials/composite';

export type ColumnSpec = Extract<CompositeSpec, { kind: 'filled' | 'encased' }>;
export type Axis = 'strong' | 'weak';
interface Strip { y: number; steel: number; concrete: number }
export interface Strips { H: number; half: Strip[] }

const COUNT = 1000;
const overlap = (lo: number, hi: number, a: number, b: number) => Math.max(0, Math.min(hi, b) - Math.max(lo, a));

function halfStrip(s: SteelShape, spec: ColumnSpec, axis: Axis, H: number, lo: number, hi: number): { steel: number; total: number } {
  const strong = axis === 'strong', h = s.h * 1e3, b = s.b * 1e3, dy = hi - lo, mid = (lo + hi) / 2;
  if (spec.kind === 'encased') {
    const tf = s.tf! * 1e3, tw = s.tw! * 1e3, total = (strong ? spec.b : spec.h) * 1e3 * dy;
    const steel = strong
      ? tw * overlap(lo, hi, 0, h / 2 - tf) + b * overlap(lo, hi, h / 2 - tf, h / 2)
      : h * overlap(lo, hi, 0, tw / 2) + 2 * tf * overlap(lo, hi, tw / 2, b / 2);
    return { steel, total };
  }
  const t = s.t! * 1e3;
  if (s.kind === 'CHS') {
    const chord = (r: number) => 2 * Math.sqrt(Math.max(0, r * r - mid * mid));
    const total = chord(H / 2) * dy;
    return { steel: total - chord(H / 2 - t) * dy, total };
  }
  const width = strong ? b : h;
  return { steel: 2 * t * overlap(lo, hi, 0, H / 2 - t) + width * overlap(lo, hi, H / 2 - t, H / 2), total: width * dy };
}

/** The strips of half the section about `axis`; the steel is held to the declared area when rounded corners make it smaller. */
export function sectionStrips(s: SteelShape, spec: ColumnSpec, axis: Axis): Strips {
  const strong = axis === 'strong';
  const H = 1e3 * (spec.kind === 'encased' ? (strong ? spec.h : spec.b) : s.kind === 'CHS' || strong ? s.h : s.b);
  const dy = H / 2 / COUNT;
  const raw = Array.from({ length: COUNT }, (_, i) => ({ y: (i + 0.5) * dy, ...halfStrip(s, spec, axis, H, i * dy, (i + 1) * dy) }));
  const plates = 2 * raw.reduce((a, r) => a + r.steel, 0), k = Math.min(1, s.a * 1e6 / plates);
  return { H, half: raw.map((r) => ({ y: r.y, steel: r.steel * k, concrete: r.total - r.steel })) };
}

/** Mpl,Rd of M.5.5.1, kN·m, and the half height hn of the zone about the axis that carries no moment. */
export function plasticMoment(st: Strips, fyd: number, fcd1: number): { M: number; hn: number } {
  let above = st.half.reduce((a, r) => a + r.concrete, 0) * fcd1, tied = 0, M = 0, hn = 0;
  const dy = st.H / 2 / st.half.length;
  for (const r of st.half) {
    const step = r.concrete * fcd1 + 2 * r.steel * fyd, left = above - tied;
    const inside = left <= 0 ? 0 : Math.min(1, left / step);
    above -= r.concrete * fcd1 * inside; tied += 2 * r.steel * fyd * inside; hn += dy * inside;
    M += (1 - inside) * r.y * (2 * r.steel * fyd + r.concrete * fcd1);
  }
  return { M: M / 1e6, hn };
}

export const steelPlasticMoment = (st: Strips, fyd: number): number => 2 * fyd * st.half.reduce((a, r) => a + r.steel * r.y, 0) / 1e6;

/** Me,Rd (Figure M.4, the compressed face at fyd) and Mcr,Rd (Figure M.5, at σcr with the far face at fyd), kN·m. */
export function linearMoment(st: Strips, fyd: number, fcd2: number, top: number, tensionPlateau: boolean): number {
  const fibres = st.half.flatMap((r) => [{ ...r, z: st.H / 2 - r.y }, { ...r, z: st.H / 2 + r.y }]);
  const steel = (z: number, a: number) => (z <= a ? top * (1 - z / a) : -fyd * Math.min(1, (z - a) / (tensionPlateau ? a : st.H - a)));
  const stress = (z: number, a: number) => ({ s: steel(z, a), c: z < a ? fcd2 * (1 - z / a) : 0 });
  let lo = st.H * 1e-4, hi = st.H * (1 - 1e-4);
  for (let i = 0; i < 40; i++) {
    const a = (lo + hi) / 2, N = fibres.reduce((sum, r) => { const f = stress(r.z, a); return sum + f.s * r.steel + f.c * r.concrete; }, 0);
    if (N > 0) hi = a; else lo = a;
  }
  const a = (lo + hi) / 2;
  return fibres.reduce((sum, r) => { const f = stress(r.z, a); return sum + (f.s * r.steel + f.c * r.concrete) * (st.H / 2 - r.z); }, 0) / 1e6;
}
