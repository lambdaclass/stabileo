import type { CanonicalGeometry, TorsionFieldResponse } from '../../../lib/engine/wasm-solver';
import shared from '../../../../../engine/tests/benchmarks/courant_1943.json';
import validation from '../../../../../research/benchmarks/courant-1943/VALIDATION.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
/** The page's bar: 10 cm wide. J scales with the fourth power, so every relative error is the native test's. */
export const WIDTH = 0.1;
export const ASPECTS = shared.aspects as number[];
export const LEVELS = shared.delaunayAreas as number[];
export const AUTOMATIC = LEVELS.indexOf(shared.appAutomaticArea);

export function exact(aspect: number, b = WIDTH, terms = shared.seriesTerms): { j: number; tauMax: number } {
  const a = aspect * b;
  let sj = 0;
  let st = 0;
  for (let k = 0; k < terms; k++) {
    const n = 2 * k + 1;
    const x = (n * Math.PI * a) / (2 * b);
    sj += Math.tanh(x) / n ** 5;
    st += x > 700 ? 0 : 1 / (n * n * Math.cosh(x));
  }
  return { j: ((a * b ** 3) / 3) * (1 - (192 / Math.PI ** 5) * (b / a) * sj), tauMax: b * (1 - (8 / (Math.PI * Math.PI)) * st) };
}

export function geometry(aspect: number, b = WIDTH): CanonicalGeometry {
  const [ha, hb] = [(aspect * b) / 2, b / 2];
  return {
    version: 1,
    polygons: [{ vertices: [[-ha, -hb], [ha, -hb], [ha, hb], [-ha, hb]], materialId: 0, isVoid: false }],
    source: { kind: 'parametric', shape: 'rect' },
    arcSegments: 0,
    rotation: 0,
  };
}

export type Level = { level: number; triangles: number; j: number; error: number; tauMax: number; field: TorsionFieldResponse };

/** The app's own section torsion solve: Delaunay mesh of the given size, P1 Prandtl function. */
export async function solve(aspect: number, levels = LEVELS.map((_, i) => i)): Promise<Level[]> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const { j: jExact } = exact(aspect);
  return levels.map((level) => {
    const field = engine.analyzeSectionTorsionField({ geometry: geometry(aspect), maxArea: LEVELS[level] * aspect * WIDTH * WIDTH });
    if (!Number.isFinite(field.j) || !field.triangles.length) throw new Error('torsion solve failed');
    return { level, triangles: field.triangles.length, j: field.j, error: (jExact - field.j) / jExact, tauMax: field.tauMax, field };
  });
}

export type UniformRow = { divisions: number; triangles: number; j: number; tauMax: number };
export function uniformRows(aspect: number): { rows: UniformRow[]; exactJ: number } {
  const entry = validation.observations.uniform.find((u) => u.aspect === aspect)!;
  return { rows: entry.meshes, exactJ: entry.exactJ };
}

export function shaft(aspect: number, j: number) {
  const b = WIDTH;
  const a = aspect * b;
  return {
    length: shared.shaft.length, torque: shared.shaft.torque, e: shared.shaft.e, nu: shared.shaft.nu,
    area: a * b, iy: (a * b ** 3) / 12, iz: (b * a ** 3) / 12, j,
  };
}

/** Twist of the shaft's free end under the torque, T L / (G J), in radians (E in MPa, torque in kN·m). */
export function twistOf(s: ReturnType<typeof shaft>): number {
  const g = (s.e * 1000) / (2 * (1 + s.nu));
  return (s.torque * s.length) / (g * s.j);
}

export function editorModel(aspect: number, j: number, label: string, loadCase: string) {
  const s = shaft(aspect, j);
  return {
    m: '3d', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: [[1, 0, 0, 0], [2, s.length / 2, 0, 0], [3, s.length, 0, 0]],
    mt: [[1, label, s.e, s.nu, 78.5]],
    sc: [[1, `${Math.round(aspect * WIDTH * 100)} × ${Math.round(WIDTH * 100)} cm · J (FE)`, s.area, s.iz, { iy: s.iy, j: s.j }]],
    e: [[1, 0, 1, 2, 1, 1], [2, 0, 2, 3, 1, 1]],
    s: [[1, 1, 'fixed']],
    l: [{ type: 'nodal3d', data: { id: 1, nodeId: 3, fx: 0, fy: 0, fz: 0, mx: s.torque, my: 0, mz: 0, caseId: 1 } }],
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [4, 2, 2, 3, 2, 2, 2, 1],
    _: { autoSolve: true, diagramType: 'torsion' },
  };
}
