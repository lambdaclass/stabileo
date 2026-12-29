import { describe, expect, it } from 'vitest';
import reference from '../../../../../../research/benchmarks/strogatz-2005/reference-results/closed_form.json';
import { criticalFormula, crowdFor, deckInput, full, massPerMetre, native, reduced } from '../case';

const bridge = { omega: native.bridge.omega, frequency: native.bridge.frequency, modalMass: native.bridge.modalMass, shape: [] };

describe('Strogatz 2005 case', () => {
  it('builds the deck the reference script describes', () => {
    const d = deckInput();
    expect(Object.keys(d.solver.nodes)).toHaveLength(33);
    expect(massPerMetre).toBeCloseTo(reference.beam.massPerMetre, 6);
    expect(d.solver.sections[1].iz * 200000 * 1000 * 1000).toBeCloseTo(reference.beam.lateralStiffness, -2);
  });

  it('gives the critical crowd of the formula from the engine’s mode', () => {
    expect(criticalFormula(crowdFor(bridge))).toBeCloseTo(native.critical.formula, 6);
    expect(Math.abs(criticalFormula(crowdFor(bridge)) - reference.criticalFormula)).toBeLessThan(1e-3);
  });

  it('settles where the native runs do, below and above the threshold', () => {
    const c = crowdFor(bridge);
    for (const run of native.runs) {
      const r = reduced(c, run.walkers);
      if (run.crowdOverCritical < 1) expect(r.peak).toBeLessThan(1e-4);
      else expect(Math.abs(r.peak - run.reduced.amplitude) / run.reduced.amplitude).toBeLessThan(0.05);
    }
    const f = full(c, 145);
    expect(Math.abs(f.peak - native.runs[3].full.amplitude) / native.runs[3].full.amplitude).toBeLessThan(0.03);
  });
});
