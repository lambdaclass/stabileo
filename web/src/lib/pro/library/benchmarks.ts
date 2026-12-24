/**
 * Shell benchmarks with published answers, each with the node its answer is read at. Lengths and
 * loads are those of the papers read in m and kN, and E in kPa, so a displacement reads in m.
 * MacNeal and Harder, "A proposed standard set of problems to test finite element accuracy" (1985);
 * Morley, "Skew plates and structures" (1963).
 */
import type { Fragment } from '../../model/edit/fragment';
import type { Load, LoadCase, Material, Plate, Quad, Support } from '../../store/model.svelte';
import type { RecipeModel, RecipeOptions } from './recipes';
import { translation } from '../../model/edit/affine';

type V = [number, number, number];
type Held = Partial<Record<'tx' | 'ty' | 'tz' | 'rx' | 'ry' | 'rz', boolean>>;

export interface Benchmark {
  /** The published displacement, m, along `along` at the node nearest `at`, for each case in order. */
  answers: Array<{ at: V; along: V; value: number }>;
  build: (preview: boolean, names: RecipeOptions['names']) => Fragment;
}

class Shell {
  nodes: Fragment['nodes'] = [];
  quads: Quad[] = [];
  plates: Plate[] = [];
  private index = new Map<string, number>();
  private held = new Map<number, Held>();
  loads: Load[] = [];
  node(p: V): number {
    const k = p.map((v) => v.toFixed(6)).join(',');
    let id = this.index.get(k);
    if (id === undefined) { id = this.nodes.length + 1; this.nodes.push({ id, x: p[0], y: p[1], z: p[2] }); this.index.set(k, id); }
    return id;
  }
  /** Quads over a grid of points `at(i, j)`, i to nu and j to nv. */
  grid(nu: number, nv: number, at: (i: number, j: number) => V, t: number, curved: boolean, triangles = false): number[][] {
    const ids = Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => this.node(at(i, j))));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const [a, b, c, d] = [ids[i]![j]!, ids[i + 1]![j]!, ids[i + 1]![j + 1]!, ids[i]![j + 1]!];
      if (triangles) {
        for (const tri of [[a, b, c], [a, c, d]]) this.plates.push({ id: this.plates.length + 1, nodes: tri as [number, number, number], materialId: 1, thickness: t } as Plate);
        continue;
      }
      this.quads.push({ id: this.quads.length + 1, nodes: [ids[i]![j]!, ids[i + 1]![j]!, ids[i + 1]![j + 1]!, ids[i]![j + 1]!], materialId: 1, thickness: t, ...(curved ? { curved: true } : {}) } as Quad);
    }
    return ids;
  }
  hold(id: number, h: Held) { this.held.set(id, { ...this.held.get(id), ...h }); }
  force(id: number, caseId: number, f: V) {
    this.loads.push({ type: 'nodal3d', data: { id: this.loads.length + 1, nodeId: id, fx: f[0], fy: f[1], fz: f[2], mx: 0, my: 0, mz: 0, caseId } } as Load);
  }
  fragment(material: { e: number; nu: number }, cases: string[]): Fragment {
    const supports = [...this.held].map(([nodeId, h], k) => {
      const r = { tx: !!h.tx, ty: !!h.ty, tz: !!h.tz, rx: !!h.rx, ry: !!h.ry, rz: !!h.rz };
      const all = Object.values(r).every(Boolean);
      return (all ? { id: k + 1, nodeId, type: 'fixed3d' } : { id: k + 1, nodeId, type: 'custom3d', dofRestraints: r, dofFrame: 'global' }) as unknown as Support;
    });
    const materials = [{ id: 1, name: 'Benchmark', e: material.e / 1000, nu: material.nu, rho: 0 } as Material];
    const loadCases = cases.map((name, k) => ({ id: k + 1, type: 'L', name }) as LoadCase);
    return { nodes: this.nodes, elements: [], quads: this.quads, plates: this.plates, supports, loads: this.loads, groups: [], materials, sections: [], loadCases, local: false };
  }
}

/** Pinched cylinder with rigid end diaphragms: R 300, L 600, t 3, E 3e6, ν 0.3, two opposite loads of 1; 1.8248e-5 under them. One eighth, by symmetry. */
export const PINCHED_CYLINDER: Benchmark = {
  answers: [{ at: [300, 0, 300], along: [0, 0, -1], value: 1.8248e-5 }],
  build(preview, names) {
    const s = new Shell(), R = 300, n = preview ? 6 : 24;
    const ids = s.grid(n, n, (i, j) => { const th = (Math.PI / 2) * (j / n); return [(300 * i) / n, R * Math.cos(th), R * Math.sin(th)]; }, 3, true);
    for (let j = 0; j <= n; j++) { s.hold(ids[0]![j]!, { ty: true, tz: true, rx: true }); s.hold(ids[n]![j]!, { tx: true, ry: true, rz: true }); }
    for (let i = 0; i <= n; i++) { s.hold(ids[i]![0]!, { tz: true, rx: true, ry: true }); s.hold(ids[i]![n]!, { ty: true, rx: true, rz: true }); }
    s.force(ids[n]![n]!, 1, [0, 0, -0.25]);
    return s.fragment({ e: 3e6, nu: 0.3 }, [names.compare ?? 'P']);
  },
};

/** Hemisphere with an 18° hole: R 10, t 0.04, E 6.825e7, ν 0.3, loads of 2 in and out at 90° on the equator; 0.094 at them. One quarter. */
export const HEMISPHERE: Benchmark = {
  answers: [{ at: [10, 0, 0], along: [1, 0, 0], value: 0.094 }],
  build(preview, names) {
    const s = new Shell(), R = 10, n = preview ? 6 : 24, top = (72 * Math.PI) / 180;
    const ids = s.grid(n, n, (i, j) => { const ph = top * (i / n), th = (Math.PI / 2) * (j / n); return [R * Math.cos(ph) * Math.cos(th), R * Math.cos(ph) * Math.sin(th), R * Math.sin(ph)]; }, 0.04, true);
    for (let i = 0; i <= n; i++) { s.hold(ids[i]![0]!, { ty: true, rx: true, rz: true }); s.hold(ids[i]![n]!, { tx: true, ry: true, rz: true }); }
    s.hold(ids[0]![n / 2]!, { tz: true });
    s.force(ids[0]![0]!, 1, [1, 0, 0]);
    s.force(ids[0]![n]!, 1, [0, -1, 0]);
    return s.fragment({ e: 6.825e7, nu: 0.3 }, [names.compare ?? 'P']);
  },
};

const MORLEY = { a: 10, t: 0.1, e: 3e7, nu: 0.3, q: 1 };
const morleyD = (MORLEY.e * MORLEY.t ** 3) / (12 * (1 - MORLEY.nu ** 2));
/** Morley's 30° rhombic plate, simply supported, under a uniform load: 0.408e-3 q a⁴ / D at its centre. */
export const MORLEY_SKEW: Benchmark = {
  answers: [{ at: [(10 * (1 + Math.cos(Math.PI / 6))) / 2, (10 * Math.sin(Math.PI / 6)) / 2, 0], along: [0, 0, -1], value: (0.408e-3 * MORLEY.q * MORLEY.a ** 4) / morleyD }],
  build(preview, names) {
    const s = new Shell(), { a, t, e, nu, q } = MORLEY, n = preview ? 6 : 24, c = Math.cos(Math.PI / 6), sn = Math.sin(Math.PI / 6);
    const ids = s.grid(n, n, (i, j) => [a * (i / n) + a * c * (j / n), a * sn * (j / n), 0], t, false);
    for (let k = 0; k <= n; k++) for (const id of [ids[0]![k]!, ids[n]![k]!, ids[k]![0]!, ids[k]![n]!]) s.hold(id, { tz: true });
    s.hold(ids[0]![0]!, { tx: true, ty: true, rz: true });
    s.hold(ids[n]![0]!, { ty: true });
    for (const quad of s.quads) s.loads.push({ type: 'surface3d', data: { id: s.loads.length + 1, quadId: quad.id, q, caseId: 1 } } as Load);
    return s.fragment({ e, nu }, [names.compare ?? 'P']);
  },
};

/** MacNeal-Harder's twisted beam: L 12, width 1.1, t 0.32, 90° of twist, E 29e6, ν 0.22, fixed at the root, a load of 1 at the tip in its plane (5.424e-3) and across it (1.754e-3). */
export const TWISTED_BEAM: Benchmark = {
  answers: [{ at: [12, 0, 0], along: [0, 0, 1], value: 5.424e-3 }, { at: [12, 0, 0], along: [0, 1, 0], value: 1.754e-3 }],
  build(preview, names) {
    const s = new Shell(), along = preview ? 6 : 48, across = preview ? 2 : 8, L = 12, w = 1.1;
    const ids = s.grid(along, across, (i, j) => { const x = (L * i) / along, al = (Math.PI / 2) * (i / along), y = -w / 2 + (w * j) / across; return [x, y * Math.cos(al), y * Math.sin(al)]; }, 0.32, false, true);
    for (let j = 0; j <= across; j++) s.hold(ids[0]![j]!, { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true });
    for (let j = 0; j <= across; j++) {
      const share = (j === 0 || j === across ? 0.5 : 1) / across;
      s.force(ids[along]![j]!, 1, [0, 0, share]);
      s.force(ids[along]![j]!, 2, [0, share, 0]);
    }
    return s.fragment({ e: 29e6, nu: 0.22 }, [`${names.compare ?? 'P'} z`, `${names.compare ?? 'P'} y`]);
  },
};

export const BENCHMARKS: Record<string, Benchmark> = {
  'pro-pinched-cylinder': PINCHED_CYLINDER,
  'pro-hemisphere-hole': HEMISPHERE,
  'pro-morley-skew-plate': MORLEY_SKEW,
  'pro-twisted-beam': TWISTED_BEAM,
};

export const BENCHMARK_RECIPES: Record<string, (o: RecipeOptions) => RecipeModel | null> = Object.fromEntries(
  Object.entries(BENCHMARKS).map(([id, b]) => [id, (o: RecipeOptions) => [{ fragment: b.build(!!o.preview, o.names), at: [translation([0, 0, 0])], combineEach: true }]]),
);
