import { describe, expect, it } from 'vitest';
import { beamRow, type BeamDemand, type BeamEnd, type SectionEnv } from '../beam-row';
import { beamLine } from '../beam-line';
import { beamSeismic } from '../seismic';
import { makeFmt } from '../format';

const fmt = makeFmt('.');
const column: BeamEnd = { kind: 'column', half: 0.2 };
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const, coverTable: { control: true }, seismic: { overstrength: 1.25 } };

function demand(L: number): BeamDemand {
  const steps = 24, neg = 160, pos = 80;
  const env = Array.from({ length: steps + 1 }, (_, i) => {
    const x = (L * i) / steps, m = -neg + (pos + neg) * 4 * (x / L) * (1 - x / L);
    return { x, pos: Math.max(0, m), neg: Math.max(0, -m), v: 4 * (pos + neg) / L * Math.abs(1 - 2 * x / L), nPos: 0, nNeg: 0, nV: 0 };
  });
  const at = (i: number): SectionEnv => ({ x: env[i]!.x, pos: { value: env[i]!.pos }, neg: { value: env[i]!.neg }, nPos: 0, nNeg: 0 });
  return {
    key: 'beam:7:0', name: 'V7-1', level: 'N1', length: L, b: 0.25, h: 0.5,
    start: at(0), span: at(steps / 2), end: at(steps), negAny: { value: neg }, nNegAny: 0,
    vu: { value: 4 * (pos + neg) / L }, nAtV: 0, tu: { value: 0 }, combos: [{ combo: 'U', mStart: -neg, mSpan: pos, mEnd: -neg, mPos: pos, mNeg: neg, xPos: L / 2, xNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: env[0]!.v, nV: 0, t: 0 }], env,
    supportHalf: { start: 0.2, end: 0.2 }, ends: { start: column, end: column },
    line: { group: 7, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V7' },
  };
}

const d = demand(6);
const line = beamLine([beamRow(d, ctx as never, undefined, fmt)], ctx as never, undefined, fmt);
const sa = { ...line.spanAdopted[0]!, stirrups: line.zones.find((z) => z.span === 0 && z.first !== undefined)!.stirrups };
const seis = (o: Partial<BeamDemand>) => beamSeismic({ ...d, ...o }, { ...ctx, overstrength: 1.25 }, sa, (sec) => sa.at![sec]!, fmt);
const ve = (r: ReturnType<typeof seis>) => r.checks.find((k) => k.label === 'rcSheets.v.seisBeamVe')!;

const issue2670 = process.env.RUN_KNOWN_WRONG === '2670' ? it : it.skip;

describe('#2670 the capacity shear of a seismic beam', () => {
  it.each([0.3, 0.1])('divides the probable moments by the actual clear span, %s m', (clear) => {
    const ref = seis({ faces: { start: 0.2, end: 0.2, shearAt: 0.45 } });
    const short = seis({ length: clear + 0.4, faces: { start: 0.2, end: 0.2, shearAt: 0.45 } });
    expect(ref.ln).toBeCloseTo(5.6, 9);
    expect(short.ln).toBeCloseTo(clear, 9);
    expect(short.ve - short.vg).toBeCloseTo((ref.ve - ref.vg) * 5.6 / clear, 6);
  });

  it('a clear span of 0.5 m or more is used as it is', () => {
    const r = seis({ length: 0.9, faces: { start: 0.2, end: 0.2, shearAt: 0.45 } });
    expect(r.ln).toBeCloseTo(0.5, 9);
  });

  it('faces that leave no clear span fail the Ve check instead of passing it', () => {
    const r = seis({ length: 0.3, faces: { start: 0.2, end: 0.2, shearAt: 0.45 } });
    expect(ve(r).ok).toBe(false);
  });

  it('with only earthquake combinations the gravity shear is not read as half the design shear', () => {
    const r = seis({ combos: d.combos.map((k) => ({ ...k, seismic: true })) });
    expect(r.vg).not.toBeCloseTo(d.vu.value / 2, 6);
    expect(ve(r).ok).toBe(false);
  });

  it('a gravity combination gives the gravity shear', () => {
    const r = seis({ combos: [...d.combos.map((k) => ({ ...k, seismic: true })), { ...d.combos[0]!, combo: 'D', v: 33, seismic: false }] });
    expect(r.vg).toBe(33);
    expect(Number.isFinite(r.ve)).toBe(true);
  });

  issue2670('known wrong result: #2670 the gravity shear of the cases governs over a larger gravity combination, so Vc is dropped as the code\'s Ve asks', () => {
    const combos = [...d.combos.map((k) => ({ ...k, seismic: true })), { ...d.combos[0]!, combo: '1.2D + 1.6L', v: 400, seismic: false }];
    const r = seis({ combos, gravityShear: 20 });
    expect(r.vg).toBe(20);
    expect(r.ve - r.vg).toBeCloseTo(seis({ combos }).ve - 400, 6);
  });

  issue2670('known wrong result: #2670 cases not solved fail the Ve check', () => {
    expect(ve(seis({ combos: [{ ...d.combos[0]!, v: 33, seismic: false }], gravityShear: NaN })).ok).toBe(false);
  });
});
