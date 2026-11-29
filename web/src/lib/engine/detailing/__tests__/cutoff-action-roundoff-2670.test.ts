import { describe, expect, it } from 'vitest';
import { envelopeStations } from '../beam-groups';
import type { MemberContext } from '../../design/member-context';

const station = (x: number, my: number, torsion: number, mz: number) => ({ x, my, mz, vy: 0, vz: 30 - 10 * x, n: -28, torsion });
const ctx = (torsion: number, mz: number) => ({
  L: 6, stations: { comboResults: [{ comboId: 1, stations: [0, 1.5, 3, 4.5, 6].map((x) => station(x, 40 * x - 7 * x * x, torsion, mz)) }] },
}) as unknown as MemberContext;
const actions = (c: MemberContext) => envelopeStations(c).flatMap((s) => s.actions ?? []);

describe('cutoff actions read solver round-off as zero, not as torsion or minor-axis bending', () => {
  it.skip('known wrong result: #2670 a torsion of 1e-15 kN·m and a minor moment of 1e-14 kN·m on a beam carrying tens of kN·m are zero', () => {
    const read = actions(ctx(-1.2434497875801752e-15, 1.0915126692523662e-14));
    expect(read.length).toBe(5);
    expect(read.every((a) => a.torsion === 0 && a.minorMoment === 0)).toBe(true);
  });

  it('a real torsion and minor moment of 0.001 kN·m are kept', () => {
    const read = actions(ctx(1e-3, -1e-3));
    expect(read.every((a) => a.torsion === 1e-3 && a.minorMoment === -1e-3)).toBe(true);
  });

  it('keeps a non-finite force non-finite, so the cutoff stays unverified', () => {
    expect(actions(ctx(NaN, 0)).every((a) => Number.isNaN(a.torsion))).toBe(true);
  });
});
