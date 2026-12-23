/**
 * What a ground analysis can be coloured by, and the values of each at the corners of the
 * triangles. Stresses are shown as soil mechanics writes them, positive in compression.
 */
import type { SoilMesh, SoilStageResult } from './engine-types';

export type GroundField = 'none' | 'u' | 'ux' | 'uy' | 'vertical' | 'horizontal' | 'shear' | 'mean' | 'pore' | 'excess' | 'mobilized' | 'plastic';
export const GROUND_FIELDS: readonly GroundField[] = ['none', 'u', 'ux', 'uy', 'vertical', 'horizontal', 'shear', 'mean', 'pore', 'excess', 'mobilized', 'plastic'];
export const GROUND_FIELD_UNITS: Record<GroundField, string> = { none: '', u: 'mm', ux: 'mm', uy: 'mm', vertical: 'kPa', horizontal: 'kPa', shear: 'kPa', mean: 'kPa', pore: 'kPa', excess: 'kPa', mobilized: '', plastic: '%' };

/** Three values per triangle, corner by corner; nothing for no field. */
export function fieldValues(mesh: SoilMesh, stage: SoilStageResult, field: GroundField): Float64Array | null {
  if (field === 'none' || !stage.ran) return null;
  const n = mesh.triangles.length;
  const out = new Float64Array(3 * n);
  const f = stage.fields;
  for (let t = 0; t < n; t++) {
    for (let c = 0; c < 3; c++) {
      const k = 3 * t + c;
      const u = stage.displacements[mesh.triangles[t]![c]!]!;
      out[k] = field === 'u' ? 1000 * Math.hypot(u[0], u[1])
        : field === 'ux' ? 1000 * u[0]
        : field === 'uy' ? 1000 * u[1]
        : field === 'vertical' ? -f.syy[k]!
        : field === 'horizontal' ? -f.sxx[k]!
        : field === 'shear' ? f.sxy[k]!
        : field === 'mean' ? -(f.sxx[k]! + f.syy[k]! + f.szz[k]!) / 3
        : field === 'pore' ? f.pore[k]!
        : field === 'excess' ? f.excess[k]!
        : field === 'mobilized' ? f.mobilized[k]!
        : 100 * f.plasticStrain[k]!;
    }
  }
  return out;
}

/** The least and the most of a field over the triangles that are there. */
export function fieldRange(values: Float64Array, active: readonly boolean[]): { min: number; max: number } {
  let [min, max] = [Infinity, -Infinity];
  for (let t = 0; t < active.length; t++) {
    if (!active[t]) continue;
    for (let c = 0; c < 3; c++) {
      const v = values[3 * t + c]!;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  if (!(max >= min)) return { min: 0, max: 1 };
  return max - min > 1e-12 * Math.max(1, Math.abs(max)) ? { min, max } : { min: min - 0.5, max: max + 0.5 };
}

/** The scale displacements are drawn at so the largest shows as a twentieth of the model: a round number. */
export function deformationScale(mesh: SoilMesh, stage: SoilStageResult): number {
  let [largest, low, high] = [0, [Infinity, Infinity], [-Infinity, -Infinity]];
  mesh.nodes.forEach((p, k) => {
    low = [Math.min(low[0]!, p[0]), Math.min(low[1]!, p[1])];
    high = [Math.max(high[0]!, p[0]), Math.max(high[1]!, p[1])];
    const u = stage.displacements[k];
    if (u) largest = Math.max(largest, Math.hypot(u[0], u[1]));
  });
  if (!(largest > 0)) return 1;
  const raw = (0.05 * Math.hypot(high[0]! - low[0]!, high[1]! - low[1]!)) / largest;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const lead = raw / magnitude;
  return Math.max(1, (lead >= 5 ? 5 : lead >= 2 ? 2 : 1) * magnitude);
}

type Vertex = [number, number, number];

function clip(polygon: Vertex[], level: number, keepAbove: boolean): Vertex[] {
  const out: Vertex[] = [];
  for (let k = 0; k < polygon.length; k++) {
    const [a, b] = [polygon[k]!, polygon[(k + 1) % polygon.length]!];
    const [inA, inB] = [keepAbove ? a[2] >= level : a[2] <= level, keepAbove ? b[2] >= level : b[2] <= level];
    if (inA) out.push(a);
    if (inA !== inB) {
      const s = (level - a[2]) / (b[2] - a[2]);
      out.push([a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1]), level]);
    }
  }
  return out;
}

/** The part of a triangle whose values, varying evenly between its corners, lie between two levels. */
export function bandOf(corners: [Vertex, Vertex, Vertex], low: number, high: number): Array<[number, number]> {
  return clip(clip(corners, low, true), high, false).map((v) => [v[0], v[1]]);
}
