import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '../../../engine/wasm-solver';
import { columnBars, type ColumnContext, type ColumnDemand } from '../../column-row';
import { makeFmt } from '../../format';
import type { SheetCode } from '../../types';
import * as is456 from '../../is456/biaxial';
import { is456Mat } from '../../is456/basis';
import { nbrMat } from '../../nbr6118/basis';
import * as nbr6118 from '../../nbr6118/biaxial';
import { ts500Mat } from '../../ts500/basis';
import * as ts500 from '../../ts500/biaxial';
import { rulesFor } from '..';
import { memberRulesFor, momentOn } from '../members';
import { sectionDemand } from '../../../../components/tools/studio/rc/forces';

const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023'];
const fmt = makeFmt('.');
const column = (n: number, m: number, b = 0.3, h = 0.4): ColumnDemand => ({
  key: 'c', name: 'c', b, h, length: 3, lu: 3, psiTop: 1, psiBot: 1, cases: [{ combo: 'd', pu: n, puD: 0.6 * n, mxTop: m, mxBot: m, myTop: 0, myBot: 0, vx: 0, vy: 0 }],
});
const context: ColumnContext = { mat: { fc: 25, fy: 500 }, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25, 32], tieDiameters: [8, 10, 12] };
const beam = { mat: { fc: 25, fy: 500 }, cover: 0.03, stirrupDia: 8, torsion: 'equilibrium' as const, diameters: [10, 12, 16, 20, 25], tieDiameters: [8, 10, 12] };

beforeAll(async () => { await engine.initSolver(); });

describe.each(CODES)('the rules of one member, %s', (code) => {
  it('design the beam and the column the sheets of a building design', async () => {
    const own = await memberRulesFor(code), sheets = rulesFor(code);
    for (const [m, v] of [[90, 60], [-140, 120], [260, 200]] as const) {
      const demand = sectionDemand(0.25, 0.5, m, v);
      expect(JSON.stringify(own.beamRow(demand, beam, undefined, fmt))).toBe(JSON.stringify(sheets.beamRow(demand, beam, undefined, fmt)));
    }
    for (const [n, m] of [[800, 40], [1500, 120], [200, 160]] as const) {
      expect(JSON.stringify(own.columnRow(column(n, m), context, undefined, fmt))).toBe(JSON.stringify(sheets.columnRow(column(n, m), context, undefined, fmt)));
    }
  });

  it('draw a diagram that goes from tension to compression and agrees with the check of the column', async () => {
    const rules = await memberRulesFor(code);
    for (const [n, m] of [[60, 170], [200, 160], [900, 60]] as const) {
      const row = rules.columnRow(column(n, m), context, undefined, fmt);
      const curve = rules.interaction({ b: 0.3, h: 0.4 }, columnBars({ b: 0.3, h: 0.4 }, row.adopted, context), context.mat);
      expect(curve[0]!.n).toBeLessThan(0);
      for (let k = 1; k < curve.length; k++) expect(curve[k]!.n).toBeGreaterThanOrEqual(curve[k - 1]!.n - 1e-6);
      expect(Math.min(...curve.map((p) => p.m))).toBeGreaterThanOrEqual(-1e-6);
      const carried = row.checks.ratio * momentOn(curve, n)!;
      expect(carried, `${n} kN, ${m} kN·m`).toBeGreaterThan(0.985 * m);
      if (n <= 200) expect(carried, `${n} kN, ${m} kN·m`).toBeLessThan(1.06 * m + 0.03 * n);
    }
  });
});

describe('the contour a column keeps between demands', () => {
  const section = () => ({ b: 0.3, h: 0.45, bars: columnBars({ b: 0.3, h: 0.45 }, { corner: 20, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 8, tieSpacing: 0.2 }, context) });
  const mats = { ts500: { fc: 30, fy: 420 }, is456: { fc: 25, fy: 500 }, nbr6118: { fc: 25, fy: 500 } };
  const run = <M>(utilisation: (s: ReturnType<typeof section>, t: M, n: number, mx: number, my: number) => number, one: M, other: M) => {
    const kept = section();
    for (const t of [one, other, one]) for (const n of [400, 400, 900, 400]) for (const [mx, my] of [[60, 0], [40, 30], [0, 50]] as const) {
      expect(utilisation(kept, t, n, mx, my)).toBe(utilisation(section(), t, n, mx, my));
    }
  };
  it('gives what a section never asked before gives, also after its force or its materials change', () => {
    run(is456.utilisation, is456Mat(mats.is456), is456Mat({ fc: 40, fy: 415 }));
    run(ts500.utilisation, ts500Mat(mats.ts500), ts500Mat({ fc: 40, fy: 500 }));
    run(nbr6118.utilisation, nbrMat(mats.nbr6118), nbrMat({ fc: 40, fy: 500 }));
  });
});
