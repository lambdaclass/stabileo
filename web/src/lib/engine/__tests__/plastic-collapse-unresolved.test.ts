import { describe, it, expect, vi } from 'vitest';

const lp = vi.hoisted(() => ({ forceInfeasible: false, emptyMotion: false }));

vi.mock('../steps/sway-modes', async (orig) => {
  const real = await orig<typeof import('../steps/sway-modes')>();
  return { ...real, nullspace: (...a: Parameters<typeof real.nullspace>) => (lp.emptyMotion ? [] : real.nullspace(...a)) };
});

vi.mock('../plastic/lp', async (orig) => {
  const real = await orig<typeof import('../plastic/lp')>();
  return {
    ...real,
    solveLp: (p: Parameters<typeof real.solveLp>[0]) => {
      const last = p.rows[p.rows.length - 1];
      const consistency = p.c.every((v) => v === 0) && last?.op === '=' && last.b === 1;
      return lp.forceInfeasible && consistency ? { status: 'infeasible' as const } : real.solveLp(p);
    },
  };
});

import { plasticCollapse2D, plasticHistory2D } from '../plastic-collapse';
import { verifiedCollapse, collapseVerdict } from '../../../components/advanced/plastic/user-compare';
import type { SolverInput } from '../types';

const propped = () => ({
  nodes: new Map([[1, { id: 1, x: 0, z: 0 }], [2, { id: 2, x: 6, z: 0 }]]),
  materials: new Map([[1, { id: 1, e: 200_000, nu: 0.3 }]]),
  sections: new Map([[1, { id: 1, a: 0.01, iz: 1e-4 }]]),
  elements: new Map([[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }]]),
  supports: new Map([[1, { id: 1, nodeId: 1, type: 'fixed' }], [2, { id: 2, nodeId: 2, type: 'rollerX' }]]),
  loads: [{ type: 'distributed', data: { elementId: 1, qI: -10, qJ: -10 } }],
}) as unknown as SolverInput;

describe('a mechanism the consistency check cannot accept', () => {
  it('a propped cantilever with a consistent mechanism is a verified collapse', () => {
    lp.forceInfeasible = false;
    const r = plasticHistory2D(propped(), { mp: () => 100, np: () => Infinity });
    expect(r.isMechanism).toBe(true);
    expect(r.unresolved).toBeUndefined();
  });

  it('an infeasible consistency program with no hinge to close is unresolved, not a verified collapse', () => {
    lp.forceInfeasible = true;
    const r = plasticHistory2D(propped(), { mp: () => 100, np: () => Infinity });
    const checked = plasticCollapse2D(propped(), { mp: () => 100, np: () => Infinity });
    expect(checked.limit).toEqual({ lambda: checked.collapseFactor, historyLambda: r.collapseFactor });
    expect(verifiedCollapse(checked)).toBe(true);
    expect(checked.collapseFactor).toBeCloseTo((6 + 4 * Math.sqrt(2)) * 100 / (10 * 6 ** 2), 12);
    lp.forceInfeasible = false;
    expect(r.unresolved).toBe(true);
    expect(verifiedCollapse(r)).toBe(false);
    expect(r.isMechanism).toBe(false);
  });
});

describe('an analysis that runs out of events', () => {
  it('is unresolved, not a structure that does not collapse', () => {
    const cut = plasticHistory2D(propped(), { mp: () => 100, np: () => Infinity, maxEvents: 1 });
    expect(cut.unresolved).toBe(true);
    expect(cut.isMechanism).toBe(false);
    const whole = plasticHistory2D(propped(), { mp: () => 100, np: () => Infinity, maxEvents: 2 });
    expect(whole.unresolved).toBeUndefined();
    expect(whole.isMechanism).toBe(true);
  });

  it('is released on the panel only as the certified limit, with the cut history marked as approximate', () => {
    const exact = (6 + 4 * Math.sqrt(2)) * 100 / (10 * 6 ** 2);
    const history = plasticHistory2D(propped(), { mp: () => 100, np: () => Infinity, maxEvents: 1 });
    const cut = plasticCollapse2D(propped(), { mp: () => 100, np: () => Infinity, maxEvents: 1 });
    expect(cut.withheld).toBeUndefined();
    expect(cut.collapseFactor).toBeCloseTo(exact, 12);
    expect(cut.limit).toEqual({ lambda: cut.collapseFactor, historyLambda: history.collapseFactor });
    expect(cut.limit!.historyLambda).toBeLessThan(cut.collapseFactor * (1 - 1e-6));
    expect(cut.hinges).toHaveLength(1);
    expect(verifiedCollapse(cut)).toBe(true);
    const whole = plasticCollapse2D(propped(), { mp: () => 100, np: () => Infinity, maxEvents: 2 });
    expect(whole.withheld).toBeUndefined();
    expect(whole.limit).toBeUndefined();
    expect(whole.unresolved).toBeUndefined();
    expect(whole.hinges).toHaveLength(2);
    expect(whole.collapseFactor).toBeCloseTo(exact, 12);
    expect(verifiedCollapse(whole)).toBe(true);
  });
});

describe('a mechanism formed by the last allowed event', () => {
  it('goes through the same consistency check as one found inside the loop', () => {
    lp.forceInfeasible = true;
    const r = plasticHistory2D(propped(), { mp: () => 100, np: () => Infinity, maxEvents: 2 });
    lp.forceInfeasible = false;
    expect(r.hinges).toHaveLength(2);
    expect(r.unresolved).toBe(true);
    expect(verifiedCollapse(r)).toBe(false);
    expect(r.isMechanism).toBe(false);
  });
});

describe('a mechanism the rigid-plastic model finds no motion for', () => {
  it('is unresolved, not a verified collapse', () => {
    lp.emptyMotion = true;
    const r = plasticHistory2D(propped(), { mp: () => 100, np: () => Infinity });
    lp.emptyMotion = false;
    expect(r.unresolved).toBe(true);
    expect(verifiedCollapse(r)).toBe(false);
    expect(r.isMechanism).toBe(false);
  });
});

describe('the verdict the panel and the toast announce', () => {
  it('a collapse only when verified: an infinite, zero or non-finite factor, or an unresolved run, is unresolved', () => {
    expect(collapseVerdict({ isMechanism: true, collapseFactor: 1.5 })).toBe('collapse');
    for (const collapseFactor of [Infinity, 0, NaN, -1]) expect(collapseVerdict({ isMechanism: true, collapseFactor })).toBe('unresolved');
    expect(collapseVerdict({ isMechanism: true, unresolved: true, collapseFactor: 1.5 })).toBe('unresolved');
    expect(collapseVerdict({ isMechanism: false, unresolved: true, collapseFactor: Infinity })).toBe('unresolved');
    expect(collapseVerdict({ isMechanism: false, collapseFactor: Infinity })).toBe('none');
  });
});
