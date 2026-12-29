/**
 * The certificate wrappers (testing/docs/CERTIFY.md), the background certificate store,
 * and the directed rounding that keeps a printed bound a bound.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { initSolver, hasCertifyExport, certifyLinear2D, certifyLinear3D, solveBuckling, certifyBuckling2D } from '../wasm-solver';
import { boundBeside, roundDirected, formatBound, formatLambda, formatDirected, formatEnclosure, formatSeparated } from '../../utils/certificate-format';
import { backgroundChecks } from '../../store/background-checks';

backgroundChecks.set(true);

beforeAll(async () => { await initSolver(); });

const E = 200_000, I = 9.8e-5, A = 0.0069;

function column(L: number, P: number, H = 0) {
  return {
    nodes: new Map([[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 0, y: L }]]),
    materials: new Map([[1, { id: 1, e: E, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: A, iz: I }]]),
    elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, type: 'frame' }]]),
    supports: new Map([[1, { id: 1, nodeId: 1, type: 'fixed' }]]),
    loads: [{ type: 'nodal', data: { id: 1, nodeId: 2, fx: H, fy: -P, mz: 0 } }],
  } as never;
}

function cantilever3D() {
  return {
    nodes: new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 5, y: 0, z: 0 }]]),
    materials: new Map([[1, { id: 1, e: 200e3, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: 0.01, iy: 1e-4, iz: 1e-4, j: 2e-4 }]]),
    elements: new Map([[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]]),
    supports: new Map([[1, { nodeId: 1, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true }]]),
    loads: [{ type: 'nodal', data: { nodeId: 2, fx: 0, fy: 0, fz: -10, mx: 0, my: 0, mz: 0 } }],
  } as never;
}

describe('certified linear static results', () => {
  it('the WASM build carries the certificate exports', () => {
    expect(hasCertifyExport()).toBe(true);
  });

  it('a 2D cantilever is certified, with a bound per member', () => {
    const out = certifyLinear2D(column(5, 100, 10));
    expect(out.certificate.status).toBe('certified');
    if (out.certificate.status !== 'certified') return;
    expect(out.certificate.absBound).toBeGreaterThanOrEqual(0);
    expect(out.certificate.absBound).toBeLessThan(1e-6);
    expect(out.forceBounds.map((b) => b.elementId)).toEqual([1]);
    expect(out.results.displacements.length).toBe(2);
  });

  it('a 3D cantilever is certified, with a bound per member', () => {
    const out = certifyLinear3D(cantilever3D());
    expect(out.certificate.status).toBe('certified');
    expect(out.forceBounds).toHaveLength(1);
    expect(Object.keys(out.forceBounds[0]).sort()).toEqual(['bimoment', 'elementId', 'mz', 'my', 'n', 't', 'vy', 'vz'].sort());
    expect(out.forceBounds[0].bimoment).toBe(0); // not a warping member
  });
});

describe('certified buckling', () => {
  it('the critical factor of a cantilever column is enclosed by its certificate', () => {
    const r = solveBuckling(column(5, 100), 1);
    const c = r.certificate;
    expect(c?.status).toBe('certified');
    if (c?.status !== 'certified') return;
    const computed = r.modes[0].loadFactor;
    expect(c.lambdaLower).toBeLessThanOrEqual(computed);
    expect(c.lambdaUpper ?? Infinity).toBeGreaterThanOrEqual(c.lambdaLower);
    expect(certifyBuckling2D(column(5, 100), 1).certificate?.status).toBe('certified');
  });
});

describe('the certificate store', () => {
  it('certifies a published linear solve after it, and forgets it on clear', async () => {
    vi.useFakeTimers();
    try {
      const { resultsStore } = await import('../../store');
      const { certificateStore } = await import('../../store/certificate.svelte');
      const { validateAndSolve2D } = await import('../solver-service');
      const model = column(5, 100, 10) as any;
      const results = validateAndSolve2D({ ...model, analysis: undefined } as never);
      expect(typeof results).toBe('object');
      resultsStore.setResults(results as never);
      expect(certificateStore.state.status).toBe('pending');
      await vi.runAllTimersAsync();
      const s = certificateStore.shown(false);
      expect(s.status).toBe('done');
      if (s.status === 'done') expect(s.certificate.status).toBe('certified');
      expect(certificateStore.forceBound(false, 1)).not.toBeNull();
      resultsStore.clear();
      expect(certificateStore.state.status).toBe('idle');
    } finally {
      vi.useRealTimers();
    }
  });

  it('certifies nothing while the background checks are off, as the unit tests leave them, and resumes with the next solve', async () => {
    const { resultsStore } = await import('../../store');
    const { certificateStore } = await import('../../store/certificate.svelte');
    const { discretizationStore } = await import('../../store/discretization.svelte');
    const { validateAndSolve2D } = await import('../solver-service');
    const results = validateAndSolve2D({ ...(column(5, 100, 10) as any), analysis: undefined } as never);
    backgroundChecks.set(false);
    try {
      resultsStore.setResults(results as never);
      expect(certificateStore.state.status).toBe('idle');
      expect(certificateStore.computing).toBe(false);
      expect(discretizationStore.estimate.status).toBe('idle');
      vi.resetModules();
      expect((await import('../../store/background-checks')).backgroundChecks.on).toBe(false);
    } finally {
      backgroundChecks.set(true);
    }
    resultsStore.setResults(results as never);
    expect(certificateStore.state.status).toBe('pending');
    resultsStore.clear();
  });

  it('leaves a result it cannot certify alone', async () => {
    const { resultsStore } = await import('../../store');
    const { certificateStore } = await import('../../store/certificate.svelte');
    resultsStore.setResults({ displacements: [], reactions: [], elementForces: [] } as never);
    expect(certificateStore.state.status).toBe('idle');
  });
});

describe('a printed bound is still a bound', () => {
  it('rounds an upper bound up and a lower bound down', () => {
    expect(roundDirected(1.231, 'up', 3)).toBe(1.24);
    expect(roundDirected(1.239, 'down', 3)).toBe(1.23);
    expect(roundDirected(3, 'down', 4)).toBe(3);
    expect(roundDirected(3, 'up', 4)).toBe(3);
  });

  const DIRECTED_SIGS = [3, 4, 6, 17];
  const EXTREME_MAGNITUDES = [5e-324, 1e-322, 1e-320, 1e-310, 1e-308, 1e-300, 1e-291, 1e-290, 1e-200, 1, 1e200, 1e307, 1.7e308, Number.MAX_VALUE];

  it('never turns a finite value into NaN, and keeps the rounding direction at every magnitude', () => {
    for (const m of EXTREME_MAGNITUDES) {
      for (const x of [m, -m]) {
        for (const sig of DIRECTED_SIGS) {
          const up = roundDirected(x, 'up', sig);
          const down = roundDirected(x, 'down', sig);
          expect(Number.isNaN(up), `up ${x} sig ${sig}`).toBe(false);
          expect(Number.isNaN(down), `down ${x} sig ${sig}`).toBe(false);
          expect(up >= x, `up ${x} sig ${sig} gave ${up}`).toBe(true);
          expect(down <= x, `down ${x} sig ${sig} gave ${down}`).toBe(true);
        }
      }
    }
  });

  it('prints no NaN or Infinity for any finite bound', () => {
    const printed = EXTREME_MAGNITUDES.flatMap((m) => [m, -m]).flatMap((x) => [
      formatBound(Math.abs(x)),
      formatLambda(x, 'up'),
      formatLambda(x, 'down'),
      formatDirected(x, 'up'),
      formatDirected(x, 'down'),
      formatEnclosure(-Math.abs(x), Math.abs(x)),
      ...formatSeparated(Math.abs(x), Math.abs(x) / 2),
    ]);
    for (const text of printed) expect(text).not.toMatch(/NaN|Infinity|undefined/);
  });

  it('bounds a vanishing truss moment certificate instead of printing NaN', () => {
    expect(formatBound(Number.MIN_VALUE)).not.toMatch(/NaN/);
    expect(Number(formatBound(Number.MIN_VALUE))).toBeGreaterThanOrEqual(Number.MIN_VALUE);
  });

  it('formats', () => {
    expect(formatBound(1.231e-12)).toBe('1.24e-12');
    expect(formatBound(null)).toBe('∞');
    expect(formatBound(0)).toBe('0');
    expect(formatLambda(12.34567, 'down')).toBe('12.34');
    expect(formatLambda(12.34567, 'up')).toBe('12.35');
    expect(formatLambda(null, 'up')).toBe('∞');
  });
});

describe('a certified bound beside a printed value', () => {
  it('is left out when it is below the last digit printed, and said when it is not', () => {
    expect(boundBeside('41.92', 2.3e-10)).toBe('');
    expect(boundBeside('41.92', 0.004)).toBe('');
    expect(boundBeside('41.92', 0.02)).toBe(' ± 2.00e-2');
    expect(boundBeside('42', 0.3)).toBe('');
    expect(boundBeside('42', 0.7)).toBe(' ± 7.00e-1');
    expect(boundBeside('3,29 kN·m', 1e-9)).toBe('');
    expect(boundBeside('1.23e-5 kN', 1e-9)).toBe(' ± 1.00e-9');
    expect(boundBeside('41.92', null)).toBe('');
  });
});
