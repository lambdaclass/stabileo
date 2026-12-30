/**
 * The same for a larger frame and a ribbed mat on soil springs: the frame's proposals verify in
 * every code, its beams under chapter 18 too (its columns there are another round's). The mat's
 * ribs verify in every code but three: a 20 cm web takes less shear than four of them carry under
 * IS 456 and the NTC of concrete, and less torsion than one does under the NTC 2018; under the NTC
 * of concrete the end support of a fifth is too narrow for its torsion bars. All of them say so
 * with the section or concrete that would do.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { CODES, failingUnder, solveExample } from './rc-proposals-verify';

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the proposals of a frame and a mat verify, or declare their alternatives', () => {
  it('rc-design-frame', async () => {
    await solveExample('rc-design-frame');
    for (const code of CODES) expect(failingUnder(code), code).toEqual([]);
    for (const code of CODES) expect(failingUnder(code, true).filter((r) => !r.startsWith('column')), `${code} seismic`).toEqual([]);
  }, 300000);

  it('mat-foundation', async () => {
    await solveExample('mat-foundation');
    const narrow: Partial<Record<(typeof CODES)[number], string[]>> = {
      'is456-2000': ['line V3', 'line V6', 'line V11', 'line V15'],
      'ntc-concreto-2023': ['line V3', 'line V6', 'line V10', 'line V11', 'line V15'],
      'ntc2018-concrete': ['line V3'],
    };
    for (const code of CODES) expect(failingUnder(code), code).toEqual(narrow[code] ?? []);
  }, 600000);
});
