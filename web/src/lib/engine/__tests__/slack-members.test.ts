import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore } from '../../store';
import { buildSolverInput3D, validateAndSolve3D } from '../solver-service';
import { solveNonlinear3D, solveNonlinear3DAsync, type NonlinearStep } from '../member-behaviour';
import { initSolver, solve3D } from '../wasm-solver';
import type { AnalysisResults3D, SolverInput3D } from '../types-3d';

const HELD = { dofRestraints: { tx: false, ty: true, tz: false, rx: true, ry: true, rz: true } };

/** A pin-jointed panel 4 × 3 m in the XZ plane: only its tension-only diagonals keep it from swaying. */
function panel(diagonals: 1 | 2, loads: Array<['left' | 'right', number, number]>) {
  const n1 = modelStore.addNode(0, 0, 0), n2 = modelStore.addNode(4, 0, 0);
  const left = modelStore.addNode(0, 0, 3), right = modelStore.addNode(4, 0, 3);
  const [colLeft, colRight, beam] = [[n1, left], [n2, right], [left, right]].map(([a, b]) => modelStore.addElement(a!, b!, 'truss'));
  const falling = modelStore.addElement(n2, left, 'truss');
  const rising = diagonals === 2 ? modelStore.addElement(n1, right, 'truss') : null;
  for (const id of [falling, rising]) if (id !== null) modelStore.updateElement(id, { behaviour: 'tensionOnly' });
  for (const n of [n1, n2]) modelStore.addSupport(n, 'pinned3d' as never);
  for (const n of [left, right]) modelStore.addSupport(n, 'custom3d' as never, undefined, HELD as never);
  for (const [at, fx, fz] of loads) modelStore.addNodalLoad3D(at === 'left' ? left : right, fx, 0, fz, 0, 0, 0, 1);
  return { left, right, colLeft: colLeft!, colRight: colRight!, beam: beam!, falling, rising: rising! };
}

const model = () => modelStore.model as never;
const solve = () => validateAndSolve3D(model(), false, false);
const read = (r: AnalysisResults3D) => ({
  n: (id: number) => r.elementForces.find((f) => f.elementId === id)!.nStart,
  u: (id: number) => r.displacements.find((d) => d.nodeId === id)!,
});
const solved = () => { const r = solve(); if (!r || typeof r === 'string') throw new Error(String(r)); return read(r); };

beforeAll(async () => { await initSolver(); }, 60_000);
beforeEach(() => { modelStore.clear(); historyStore.clear(); });

describe('a panel whose two tension-only diagonals go slack at once', () => {
  it('under gravity alone carries it down its posts, with both diagonals at zero', () => {
    const p = panel(2, [['left', 0, -100], ['right', 0, -100]]);
    const r = solved();
    expect(r.n(p.colLeft)).toBeCloseTo(-100, 3);
    expect(r.n(p.colRight)).toBeCloseTo(-100, 3);
    expect([r.n(p.falling), r.n(p.rising)]).toEqual([0, 0]);
    expect(Math.abs(r.u(p.left).ux)).toBeLessThan(Math.abs(r.u(p.left).uz) * 1e-3);
  });

  it('under gravity and a push takes the push in the diagonal it stretches, as the panel with that one alone', () => {
    const p = panel(2, [['left', 5, -100], ['right', 0, -100]]);
    const r = solved();
    const force = r.n(p.rising), sway = r.u(p.left).ux;
    expect(force).toBeCloseTo(5 * 5 / 4, 6);
    expect(r.n(p.falling)).toBe(0);
    modelStore.removeElement(p.falling);
    modelStore.updateElement(p.rising, { behaviour: undefined });
    const alone = solved();
    expect(alone.n(p.rising)).toBeCloseTo(force, 9);
    expect(alone.u(p.left).ux).toBeCloseTo(sway, 9);
  });

  it('reads the same when each solve is done by a worker', async () => {
    panel(2, [['left', 0, -100], ['right', 0, -60]]);
    const input = () => buildSolverInput3D(model(), false, false)!;
    const step = async (s: NonlinearStep) => solve3D(s.input as SolverInput3D);
    const there = await solveNonlinear3DAsync(model(), input(), step), here = solveNonlinear3D(model(), input());
    expect(there).toEqual(here);
    expect(here.report).toMatchObject({ converged: true });
    expect(here.results.elementForces).toHaveLength(modelStore.elements.size);
  });
});

describe('a solve that fails for a reason of its own', () => {
  it('keeps that reason, whatever the second attempt says', async () => {
    panel(2, [['left', 0, -100], ['right', 0, -100]]);
    let steps = 0;
    const step = async (s: NonlinearStep) => {
      steps++;
      if (steps >= 2) throw new Error(steps === 2 ? 'first reason' : 'second reason');
      return solve3D(s.input as SolverInput3D);
    };
    await expect(solveNonlinear3DAsync(model(), buildSolverInput3D(model(), false, false)!, step)).rejects.toThrow('first reason');
    expect(steps).toBe(3);
  });
});

describe('a structure that needs the brace that went slack', () => {
  it('is still refused as a mechanism, however small its load beside the gravity', () => {
    for (const push of [5, 0.05]) {
      modelStore.clear();
      panel(1, [['left', push, -100], ['right', 0, -100]]);
      let said: unknown;
      try { said = solve(); } catch (e) { said = (e as Error).message; }
      expect(String(said)).toMatch(/mechanism|singular/i);
    }
  });

  it('a cancelled solve is a cancel, not a mechanism', async () => {
    panel(2, [['left', 0, -100], ['right', 0, -100]]);
    let steps = 0;
    const step = async (s: NonlinearStep) => {
      if (++steps === 3) throw new DOMException('Solve cancelled', 'AbortError');
      return solve3D(s.input as SolverInput3D);
    };
    await expect(solveNonlinear3DAsync(model(), buildSolverInput3D(model(), false, false)!, step)).rejects.toThrow('Solve cancelled');
  });
});
