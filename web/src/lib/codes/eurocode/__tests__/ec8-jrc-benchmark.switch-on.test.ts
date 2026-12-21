/**
 * The RC building of the JRC workshop "Eurocode 8: seismic design of buildings" (Lisbon, 10-11
 * February 2011, P. Fajfar's slides 73-104): six storeys over two basements, ag = 0.25 g, ground
 * B, type 1, importance class II, DCM uncoupled walls with q = 3.0, storey masses of slide 80 above
 * level 0 (4.0 m, then 3.0 m a storey), T1 from its modal analysis (0.92 s in X, 0.68 s in Y). Its
 * lateral force method gives the storey forces of slides 103 and 104, printed to the kN from periods
 * printed to two decimals, which hold them to about 0.7 %.
 */
import { describe, expect, it } from 'vitest';
import { correctionLambda, designSpectrum, SPECTRUM, storeyForces } from '../seismic';

const G = 9.81;
const MASS_T = [408, 396, 396, 396, 396, 372];
const Z_M = [4, 7, 10, 13, 16, 19];
const PRINTED = { x: { t1: 0.92, forces: [162, 276, 394, 512, 630, 703] }, y: { t1: 0.68, forces: [220, 373, 533, 692, 852, 951] } };

describe('EN 1998-1 lateral force method against the JRC worked example', () => {
  const p = SPECTRUM[1].B;
  const levels = MASS_T.map((m, i) => ({ z: Z_M[i]!, w: m * G }));
  const W = levels.reduce((s, l) => s + l.w, 0);

  it('ground B, type 1: S 1.2, TB 0.15 s, TC 0.5 s, TD 2.0 s (slide 77)', () => {
    expect(p).toEqual({ S: 1.2, TB: 0.15, TC: 0.5, TD: 2.0 });
  });

  it.each(Object.entries(PRINTED))('%s: Fb = Sd(T1) m λ, distributed by z·m, gives the printed storey forces', (_dir, { t1, forces }) => {
    const lambda = correctionLambda(t1, p.TC, levels.length);
    expect(lambda).toBe(0.85);
    const Fb = designSpectrum(t1, 0.25, p, 3) * W * lambda;
    const got = storeyForces(Fb, levels);
    got.forEach((f, i) => expect(Math.abs(f - forces[i]!), `level ${i + 1}: ${f.toFixed(1)} kN`).toBeLessThanOrEqual(0.5 + 0.007 * forces[i]!));
    expect(Math.abs(Fb / forces.reduce((a, b) => a + b, 0) - 1)).toBeLessThanOrEqual(0.007);
  });
});
