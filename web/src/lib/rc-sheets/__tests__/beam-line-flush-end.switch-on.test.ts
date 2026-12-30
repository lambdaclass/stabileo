/**
 * A beam whose end columns are flush with the floor's edge: the node is on their outer face, so no
 * bar reaches the beam's axis end. The steel inside the support is read at its face, as when the
 * column stands on its node, and the bars anchor in the width the column has.
 */
import { describe, it, expect } from 'vitest';
import { beamRow, type BeamDemand, type BeamEnd, type SectionEnv } from '../beam-row';
import { beamLine, type LineAdopted } from '../beam-line';
import { extraBarsText } from '../line-geometry';
import { shortStretches } from '../line-steel';
import { makeFmt } from '../format';

const fmt = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const L = 5, HOG = 60;

const sec = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const env = Array.from({ length: 51 }, (_, i) => {
  const x = (i * L) / 50, m = 160 * (x / L) * (1 - x / L) * 2 - HOG * Math.abs(1 - (2 * x) / L);
  return { x, pos: Math.max(0, m), neg: Math.max(0, -m), v: 90 * Math.abs(1 - (2 * x) / L) };
});

function lineWith(end: BeamEnd, adopted?: LineAdopted, use = ctx, hog = HOG) {
  const d: BeamDemand = {
    key: 'beam:1:0', name: 'V1', level: 'N1', length: L, b: 0.2, h: 0.5,
    start: sec(0, 0, hog), span: sec(L / 2, 80, 0), end: sec(L, 0, hog),
    negAny: { value: hog }, nNegAny: 0, vu: { value: 90 }, nAtV: 0, tu: { value: 0 }, combos: [], env,
    supportHalf: { start: end.half, end: end.half }, ends: { start: end, end },
    line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V1' },
  };
  return beamLine([beamRow(d, use as never, undefined, fmt)], use as never, adopted, fmt);
}

const flush = (width: number) => lineWith({ kind: 'column', half: width, outer: 0 });
const centred = (width: number) => lineWith({ kind: 'column', half: width / 2 });
const hooked = (l: ReturnType<typeof lineWith>) => l.bars.filter((b) => b.hooks.every(Boolean));
const minimum = (l: ReturnType<typeof lineWith>) => l.verifications.find((v) => v.label === 'rcSheets.v.lineMinimum')!;

describe('a beam between columns flush with the edge', () => {
  it('is not short of steel in the column\'s own width, where the bars are at its face', () => {
    for (const width of [0.3, 0.4, 0.6]) {
      const l = flush(width);
      expect(hooked(l).length, `${width}`).toBeGreaterThan(0);
      expect(minimum(l).ok, `${width}`).toBe(true);
      for (const face of ['top', 'bottom'] as const) expect(shortStretches(l.steel!, face), `${width} ${face}`).toEqual([]);
      const at = (x: number) => l.steel!.reduce((p, q) => (Math.abs(q.x - x) < Math.abs(p.x - x) ? q : p));
      expect(at(0).top.provided).toBeCloseTo(at(width + 0.01).top.provided, 9);
      expect(at(L).top.provided).toBeCloseTo(at(L - width - 0.01).top.provided, 9);
    }
  });

  it('keeps every bar inside the column, the cover and the stirrups in', () => {
    for (const width of [0.3, 0.4, 0.6]) for (const b of flush(width).bars) {
      expect(b.from).toBeGreaterThanOrEqual(ctx.cover + 0.008);
      expect(b.to).toBeLessThanOrEqual(L - ctx.cover - 0.008);
    }
  });

  it('anchors the same length past the face as in the same column standing on its node', () => {
    for (const width of [0.3, 0.4, 0.6]) {
      const past = (l: ReturnType<typeof lineWith>, face: number) => Math.min(...hooked(l).map((b) => face - b.from));
      expect(past(flush(width), width)).toBeCloseTo(past(centred(width), width / 2), 9);
    }
  });

  it('reads the same use of the end anchorage as the column on its node: 1.6 with Ø20 in 30 cm, not the 0.73 of twice its width', () => {
    for (const [width, dia, use] of [[0.25, 16, 1.605], [0.3, 20, 1.606], [0.35, 25, 1.674]] as const) {
      const only = { ...ctx, diameters: [dia] };
      const anchor = (end: BeamEnd) => lineWith(end, undefined, only, 110).verifications.find((v) => v.label === 'rcSheets.v.lineEndAnchor')!;
      const edge = anchor({ kind: 'column', half: width, outer: 0 });
      expect(edge.ok, `${width}`).toBe(false);
      expect(edge.ratio, `${width}`).toBeCloseTo(use, 2);
      expect(edge.ratio, `${width}`).toBeCloseTo(anchor({ kind: 'column', half: width / 2 }).ratio!, 9);
    }
  });

  it('still checks the anchorage where the column\'s near face stands on the node', () => {
    for (const [width, dia] of [[0.25, 16], [0.3, 20], [0.35, 25]] as const) {
      const only = { ...ctx, diameters: [dia] };
      const anchor = (end: BeamEnd) => lineWith(end, undefined, only, 110).verifications.find((v) => v.label === 'rcSheets.v.lineEndAnchor');
      const out = anchor({ kind: 'column', half: 0, outer: width });
      expect(out?.ok, `${width}`).toBe(false);
      expect(out!.ratio, `${width}`).toBeCloseTo(anchor({ kind: 'column', half: width / 2 })!.ratio!, 9);
    }
  });

  it('fails a line adopted with less steel than its face asks for', () => {
    const l = flush(0.4), a = { ...l.adopted, top: { dia: 10, count: 2 }, supportTop: l.adopted.supportTop.map((g) => ({ ...g, count: 0 })) };
    expect(l.status).not.toBe('fail');
    expect(lineWith({ kind: 'column', half: 0.4, outer: 0 }, a).status).toBe('fail');
  });

  it('names at an end support the bent bar that works at its face', () => {
    const l = flush(0.4), bent = { ...l.bars[0]!, kind: 'bent' as const, bars: { dia: 16, count: 1 }, runs: [{ face: 'top' as const, from: 0.06, to: 1 }] };
    expect(extraBarsText({ ...l, bars: [bent] } as never, 'bent').supports).toContain('1Ø16 bent');
  });
});
