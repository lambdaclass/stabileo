/**
 * A continuous beam under the seismic provisions carries, top and bottom, a run of at least two
 * bars that holds at every section a quarter of the strongest face at either end (§18.6.3.1,
 * §18.6.3.2), and at each face the bottom half the top: by design, so its spans verify. And a span
 * read inside its line compares its steel with the bars the line places at each section.
 */
import { describe, it, expect } from 'vitest';
import { beamContext, beamRow, type BeamDemand, type BeamEnd, type SectionEnv } from '../beam-row';
import { beamLine } from '../beam-line';
import { evaluateBeamSection } from '../../engine/codes/argentina/cirsoc201-beam-kernel';
import { faceLayout, groupsArea } from '../bars';
import { rulesFor } from '../codes';
import type { BarGroup, BeamAdopted } from '../types';
import { makeFmt } from '../format';

const fmt = makeFmt('.');
const column: BeamEnd = { kind: 'column', half: 0.2 };
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const, coverTable: { control: true } };
const seismic = { overstrength: 1.25 };

/** A span of L m whose ends hog `neg` kN·m, sagging `pos` in its middle, as a parabola between. */
function span(k: number, spans: number, L: number, neg: number, pos: number): BeamDemand {
  const n = 24;
  const env = Array.from({ length: n + 1 }, (_, i) => {
    const x = (L * i) / n, m = -neg + (pos + neg) * 4 * (x / L) * (1 - x / L);
    return { x, pos: Math.max(0, m), neg: Math.max(0, -m), v: 4 * (pos + neg) / L * Math.abs(1 - 2 * x / L) };
  });
  const at = (i: number): SectionEnv => ({ x: env[i]!.x, pos: { value: env[i]!.pos }, neg: { value: env[i]!.neg }, nPos: 0, nNeg: 0 });
  return {
    key: `beam:7:${k}`, name: `V7-${k + 1}`, level: 'N1', length: L, b: 0.25, h: 0.5,
    start: at(0), span: at(n / 2), end: at(n), negAny: { value: neg }, nNegAny: 0,
    vu: { value: 4 * (pos + neg) / L }, nAtV: 0, tu: { value: 0 }, combos: [{ combo: 'U', mStart: -neg, mSpan: pos, mEnd: -neg, mPos: pos, mNeg: neg, xPos: L / 2, xNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: env[0]!.v, nV: 0, t: 0 }], env,
    supportHalf: { start: 0.2, end: 0.2 }, ends: { start: column, end: column },
    line: { group: 7, index: k, spans, startNode: k + 1, endNode: k + 2, lineName: 'V7' },
  };
}

const c = { ...ctx, seismic };
const demands = [span(0, 3, 5, 180, 90), span(1, 3, 5, 180, 90), span(2, 3, 5, 180, 90)];
const rows = demands.map((d) => beamRow(d, c as never, undefined, fmt));
const line = beamLine(rows, c as never, undefined, fmt);
const inLine = rows.map((r, k) => beamRow(r.demand, c as never, line.spanAdopted[k]!, fmt));
const okOf = (r: (typeof inLine)[number], label: string) => r.verifications.find((v) => v.label === label)?.ok;

describe('a seismic line with heavy steel at its faces', () => {
  it('runs at least two bars top and bottom, each a quarter of the strongest face', () => {
    expect(line.adopted.top.count).toBeGreaterThanOrEqual(2);
    expect(line.adopted.bottom.count).toBeGreaterThanOrEqual(2);
    const face = Math.max(...line.spanAdopted.flatMap((sa) => [sa.at!.start!, sa.at!.end!].flatMap((x) => [groupsArea(x.top), groupsArea(x.bottom)])));
    expect(face).toBeGreaterThan(8);
    expect(groupsArea([line.adopted.top])).toBeGreaterThanOrEqual(0.25 * face - 1e-6);
    expect(groupsArea([line.adopted.bottom])).toBeGreaterThanOrEqual(0.25 * face - 1e-6);
    for (const [i, a] of line.spanAdopted.entries()) {
      const d = demands[i]!;
      const strengths = ['start', 'span', 'end'].flatMap(key => {
        const section = a.at![key as 'start' | 'span' | 'end']!;
        return (['bottom', 'top'] as const).map(side => {
          const t = section[side], comp = section[side === 'bottom' ? 'top' : 'bottom'];
          const result = evaluateBeamSection({ edition: '2025', fc: ctx.mat.fc * 1e6, fy: ctx.mat.fy * 1e6, b: d.b, h: d.h, Ag: d.b * d.h,
            d: d.h - faceLayout(t, d.b, ctx.cover, a.stirrups.dia).centroidFromFace, dPrime: faceLayout(comp, d.b, ctx.cover, a.stirrups.dia).centroidFromFace,
            As: groupsArea(t) * 1e-4, AsComp: groupsArea(comp) * 1e-4 });
          expect(result?.flexureValid).toBe(true);
          return result!.phiMn / result!.phi;
        });
      });
      const largestEnd = Math.max(...strengths.slice(0, 2), ...strengths.slice(4));
      expect(Math.min(...strengths)).toBeGreaterThanOrEqual(largestEnd / 4);
    }
  });

  it('so every span verifies §18.6.3.2 with the bars the line places', () => {
    for (const r of inLine) {
      expect(okOf(r, 'rcSheets.v.seisBeamQuarter')).toBe(true);
      expect(okOf(r, 'rcSheets.v.seisBeamHalf')).toBe(true);
    }
    expect(line.status).not.toBe('fail');
  });
});

describe('a span read inside its line', () => {
  it('compares the top steel a section asks with the bars there, support bars and all, never a ratio over one with a tick', () => {
    for (const r of inLine) {
      const top = r.verifications.find((v) => v.label === 'rcSheets.v.minTop')!;
      expect(top.ok).toBe(true);
      expect(top.ratio!).toBeLessThanOrEqual(1 + 1e-6);
      expect(Number(top.capacity!.replace(/[^\d.]/g, ''))).toBeGreaterThan(groupsArea([line.adopted.top]));
      for (const v of r.verifications) if (v.ok && v.ratio !== undefined) expect(v.ratio, v.label).toBeLessThanOrEqual(1 + 1e-6);
    }
  });
});

it.each(['aci318-19', 'cirsoc201-2025'] as const)('known wrong result: #2670 %s compares seismic moment strengths with actual reinforcement depth', code => {
  const d = { ...demands[0]!, b: 0.22, h: 0.4 };
  const end = [{ count: 6, dia: 28 }], half = [{ count: 66, dia: 6 }];
  const quarter = [{ count: 33, dia: 6 }];
  const stirrups = { dia: 10, legs: 4, spacing: 0.1 };
  const strength = (t: BarGroup[], comp: BarGroup[]) => {
    const q = evaluateBeamSection({ edition: '2025', fc: c.mat.fc * 1e6, fy: c.mat.fy * 1e6, b: d.b, h: d.h, Ag: d.b * d.h,
      d: d.h - faceLayout(t, d.b, c.cover, stirrups.dia).centroidFromFace,
      dPrime: faceLayout(comp, d.b, c.cover, stirrups.dia).centroidFromFace,
      As: groupsArea(t) * 1e-4, AsComp: groupsArea(comp) * 1e-4 });
    expect(q?.flexureValid).toBe(true);
    return q!.phiMn / q!.phi;
  };
  expect(groupsArea(quarter)).toBeGreaterThanOrEqual(groupsArea(end) / 4);
  expect(groupsArea(half)).toBeGreaterThanOrEqual(groupsArea(end) / 2);
  expect(strength(quarter, end)).toBeLessThan(strength(end, end) / 4);
  expect(strength(half, end)).toBeLessThan(strength(end, half) / 2);
  for (const layered of [false, true]) {
    const cage: BeamAdopted = { bottom: end, top: end, stirrups, at: {
      start: { top: end, bottom: layered ? half : end }, span: { top: end, bottom: layered ? quarter : end }, end: { top: end, bottom: end },
    } };
    const row = rulesFor(code).beamRow(d, c, cage, fmt);
    for (const label of ['rcSheets.v.seisBeamQuarter', 'rcSheets.v.seisBeamHalf']) expect(row.verifications.find(v => v.label === label)?.ok).toBe(!layered);
  }
});

describe('side bars of a seismic beam', () => {
  it('may be thinner than §18.6.4.4 lets its top and bottom bars be, and anchor in a 40 cm column', () => {
    const narrow = beamContext({ ...c, mat: ctx.mat, crossties: undefined } as never);
    expect(narrow.sideDiameters).toEqual(ctx.diameters);
    const twisted = [0, 1, 2].map((k) => { const d = span(k, 3, 5, 90, 60); return { ...d, b: 0.3, h: 0.65, tu: { value: 12 } }; });
    const own = twisted.map((d) => beamRow(d, c as never, undefined, fmt)), laid = beamLine(own, c as never, undefined, fmt);
    for (const r of own) {
      expect(r.req.torsionNeglected).toBe(false);
      expect(r.proposed.torsionLong!.count).toBeGreaterThan(0);
      expect(r.proposed.torsionLong!.dia).toBeLessThanOrEqual(12);
    }
    expect(laid.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    const faces = twisted.map((d, k) => beamRow(d, c as never, laid.spanAdopted[k]!, fmt));
    const steel = faces.flatMap((r) => r.verifications.filter((v) => /\.(min(Bottom|Top)|al|alSpacing|seisBeam\w+)$/.test(v.label)));
    expect(steel.length).toBeGreaterThanOrEqual(3 * 6);
    expect(steel.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
  });
});
