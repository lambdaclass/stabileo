import { describe, it, expect } from 'vitest';
import { beamRow, type BeamDemand, type BeamEnd, type SectionEnv } from '../beam-row';
import { beamLine, CIRSOC_LINE } from '../beam-line';
import { beamSeismic } from '../seismic';
import { makeFmt } from '../format';

const fmt = makeFmt('.');
const column: BeamEnd = { kind: 'column', half: 0.25 };
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const, coverTable: { control: true } };

function span(k: number, spans: number, L: number, neg: number, pos: number, n: number): BeamDemand {
  const steps = 24;
  const env = Array.from({ length: steps + 1 }, (_, i) => {
    const x = (L * i) / steps, m = -neg + (pos + neg) * 4 * (x / L) * (1 - x / L);
    return { x, pos: Math.max(0, m), neg: Math.max(0, -m), v: 4 * (pos + neg) / L * Math.abs(1 - 2 * x / L), nPos: n, nNeg: n, nV: n };
  });
  const at = (i: number): SectionEnv => ({ x: env[i]!.x, pos: { value: env[i]!.pos }, neg: { value: env[i]!.neg }, nPos: n, nNeg: n });
  return {
    key: `beam:7:${k}`, name: `V7-${k + 1}`, level: 'N1', length: L, b: 0.25, h: 0.5,
    start: at(0), span: at(steps / 2), end: at(steps), negAny: { value: neg }, nNegAny: n,
    vu: { value: 4 * (pos + neg) / L }, nAtV: n, tu: { value: 0 }, combos: [{ combo: 'U', mStart: -neg, mSpan: pos, mEnd: -neg, mPos: pos, mNeg: neg, xPos: L / 2, xNeg: 0, nStart: n, nSpan: n, nEnd: n, v: env[0]!.v, nV: n, t: 0 }], env,
    supportHalf: { start: 0.25, end: 0.25 }, ends: { start: column, end: column },
    line: { group: 7, index: k, spans, startNode: k + 1, endNode: k + 2, lineName: 'V7' },
  };
}

function seismicLine(n: number, overstrength: number) {
  const c = { ...ctx, seismic: { overstrength } };
  const demands = [span(0, 2, 6, 160, 80, n), span(1, 2, 6, 160, 80, n)];
  const rows = demands.map((d) => beamRow(d, c as never, undefined, fmt));
  const line = beamLine(rows, c as never, undefined, fmt);
  return demands.map((d, k) => {
    const zones = line.zones.filter((z) => z.span === k);
    const end = zones.find((z) => z.first !== undefined)!, mid = zones.find((z) => z.first === undefined);
    const sa = { ...line.spanAdopted[k]!, stirrups: end.stirrups };
    const seis = beamSeismic(d, { ...c, overstrength }, sa, (sec) => sa.at![sec]!, fmt);
    const zone = end.to - end.from;
    const vMid = seis.ve - seis.vg + seis.vg * Math.max(0, 1 - (2 * zone) / seis.ln);
    const q = { demand: d, tension: [line.adopted.bottom], compression: [line.adopted.top], sd: (mid ?? end).stirrups.dia, sagging: false, nc: n };
    return { vMid, mid, capacity: mid ? CIRSOC_LINE.shear(c as never, q, mid.stirrups).design : Infinity };
  });
}

describe('#2670 a seismic beam line sizes its mid-span hoops with the axial force there', () => {
  it('holds the mid-span shear §18.6.5 asks under axial tension', () => {
    const spans = seismicLine(-700, 1.25);
    expect(spans.some((s) => s.mid)).toBe(true);
    for (const s of spans) expect(s.capacity).toBeGreaterThanOrEqual(s.vMid - 1e-6);
  });

  it('places closer mid-span hoops under axial tension than with none', () => {
    const tension = seismicLine(-700, 1.25), none = seismicLine(0, 1.25);
    for (const [k, s] of tension.entries()) {
      expect(s.mid && none[k]!.mid).toBeTruthy();
      expect(s.mid!.stirrups.spacing).toBeLessThanOrEqual(none[k]!.mid!.stirrups.spacing);
    }
    expect(tension.some((s, k) => s.mid!.stirrups.spacing < none[k]!.mid!.stirrups.spacing - 1e-9)).toBe(true);
  });

  it('still holds the mid-span shear with no axial force', () => {
    for (const s of seismicLine(0, 1.25)) expect(s.capacity).toBeGreaterThanOrEqual(s.vMid - 1e-6);
  });
});

describe('#2670 a non-seismic beam line widens its mid-span stirrups only where the axial force there allows', () => {
  for (const n of [-600, 0]) it(`holds every checked station's shear at N = ${n} kN`, () => {
    const demands = [span(0, 2, 6, 160, 80, n), span(1, 2, 6, 160, 80, n)];
    const rows = demands.map((d) => beamRow(d, ctx as never, undefined, fmt));
    const line = beamLine(rows, ctx as never, undefined, fmt);
    const checked = line.shear.filter((x) => x.checked);
    expect(checked.length).toBeGreaterThan(0);
    for (const x of checked) expect(x.phiVn).toBeGreaterThanOrEqual(x.v - 1e-6);
  });
});
