/**
 * 2D diagram side convention (PR13).
 *
 * Default (towardLocalAxes = false): positive N, V, M all plot on the SAME
 * "structural" side — DOWN for a horizontal member, RIGHT for a vertical one.
 * ON (towardLocalAxes = true): all flip together to the local positive axis.
 *
 * The drawing offset is `value · sideFactor · scale/50 · perp`, perp the member's
 * drawn local +z: UP for a horizontal member, +X for a vertical one. Engine moments are
 * hogging-positive, so a sagging ("displayed-positive") moment has engine value
 * < 0; shear & axial use raw values. We feed DISPLAYED-positive inputs (moment
 * engine −10, shear/axial engine +10) and check which side each plots on.
 */
import { describe, it, expect } from 'vitest';
import { drawDiagrams, type DiagramKind } from '../draw-diagrams';

type Pt = { x: number; y: number };

// A no-op canvas context: every method call is a no-op, property sets are ignored.
function fakeCtx(): CanvasRenderingContext2D {
  return new Proxy({}, { get: () => () => {}, set: () => true }) as unknown as CanvasRenderingContext2D;
}

/** Run drawDiagrams with worldToScreen=identity and return the perp-offset of the diagram. */
function perpOffset(
  kind: DiagramKind,
  I: Pt, J: Pt,
  vals: { mStart: number; vStart: number; nStart: number },
  towardLocalAxes: boolean,
  inverted = false,
): Pt {
  const pts: Pt[] = [];
  const L = Math.hypot(J.x - I.x, J.y - I.y);
  const results = {
    elementForces: [{
      elementId: 1,
      mStart: vals.mStart, mEnd: vals.mStart,
      vStart: vals.vStart, vEnd: vals.vStart,
      nStart: vals.nStart, nEnd: vals.nStart,
      qI: 0, qJ: 0, length: L, pointLoads: [],
    }],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
  const dc = {
    ctx: fakeCtx(),
    worldToScreen: (x: number, y: number) => { pts.push({ x, y }); return { x, y }; },
    getNode: (id: number) => (id === 1 ? I : J),
    getElement: () => ({ nodeI: 1, nodeJ: 2 }),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
  drawDiagrams(results, kind, dc, 1, false, undefined, undefined, towardLocalAxes, inverted);
  // perp = (-dy, dx)/L; baseline points (on the I→J axis through I=origin) project
  // to ~0, diagram points project to the signed offset. Take the largest |proj|.
  const perp = { x: -(J.y - I.y) / L, y: (J.x - I.x) / L };
  let off = 0;
  for (const p of pts) {
    const proj = p.x * perp.x + p.y * perp.y;
    if (Math.abs(proj) > Math.abs(off)) off = proj;
  }
  return { x: off * perp.x, y: off * perp.y }; // world-space offset vector (purely along perp)
}

const KINDS: DiagramKind[] = ['moment', 'shear', 'axial'];
// DISPLAYED-positive inputs: moment sags (engine −10), shear & axial positive (+10).
const POS = { mStart: -10, vStart: 10, nStart: 10 };

describe('2D diagram side convention', () => {
  it('DEFAULT: horizontal member draws positive N, V, M DOWNWARD (same side)', () => {
    const I = { x: 0, y: 0 }, J = { x: 4, y: 0 };           // horizontal
    for (const k of KINDS) {
      const o = perpOffset(k, I, J, POS, false);
      expect(o.y).toBeLessThan(0);                           // world −Y = down
      expect(Math.abs(o.x)).toBeLessThan(1e-9);              // purely vertical offset
    }
  });

  it('DEFAULT: vertical member draws positive N, V, M on −z, to the LEFT (same side), either way it is drawn', () => {
    // A vertical member's drawn z is +X (transverse-sign-2d.ts); the structural
    // side is −z, as it is "down" for a horizontal member.
    for (const [I, J] of [[{ x: 0, y: 0 }, { x: 0, y: 4 }], [{ x: 0, y: 4 }, { x: 0, y: 0 }]]) {
      for (const k of KINDS) {
        const o = perpOffset(k, I, J, POS, false);
        expect(o.x).toBeLessThan(0);                         // world −X = left
        expect(Math.abs(o.y)).toBeLessThan(1e-9);
      }
    }
  });

  it('DEFAULT: a horizontal member drawn right to left draws on the same side as one drawn left to right', () => {
    const I = { x: 4, y: 0 }, J = { x: 0, y: 0 };
    for (const k of KINDS) {
      const o = perpOffset(k, I, J, POS, false);
      expect(o.y).toBeLessThan(0);
      expect(Math.abs(o.x)).toBeLessThan(1e-9);
    }
  });

  it('ON: every kind flips to the opposite (local-axis) side, still unified', () => {
    const I = { x: 0, y: 0 }, J = { x: 4, y: 0 };
    for (const k of KINDS) {
      const off = perpOffset(k, I, J, POS, false);
      const on = perpOffset(k, I, J, POS, true);
      expect(off.y).toBeLessThan(0);                         // default down
      expect(on.y).toBeGreaterThan(0);                       // toggled up (local +z)
    }
  });

  it('INCLINED member: N, V, M stay consistent (same side) and flip together', () => {
    const I = { x: 0, y: 0 }, J = { x: 3, y: 3 };           // 45°
    const L = Math.hypot(3, 3);
    const perp = { x: -3 / L, y: 3 / L };
    const sideSign = (o: Pt) => Math.sign(o.x * perp.x + o.y * perp.y);
    const def = KINDS.map(k => sideSign(perpOffset(k, I, J, POS, false)));
    const on = KINDS.map(k => sideSign(perpOffset(k, I, J, POS, true)));
    // all three on the same side by default…
    expect(new Set(def).size).toBe(1);
    // …all three flipped together when the option is on…
    expect(new Set(on).size).toBe(1);
    // …and the two modes are opposite sides.
    expect(def[0]).toBe(-on[0]);
  });
});

describe('a diagram inverted on its own', () => {
  const MEMBERS: [Pt, Pt][] = [
    [{ x: 0, y: 0 }, { x: 4, y: 0 }], [{ x: 4, y: 0 }, { x: 0, y: 0 }], [{ x: 0, y: 0 }, { x: 0, y: 4 }],
    [{ x: 0, y: 4 }, { x: 0, y: 0 }], [{ x: 1, y: 2 }, { x: 4, y: 6 }], [{ x: 4, y: 6 }, { x: 1, y: 2 }], [{ x: 0, y: 3 }, { x: 5, y: 1 }],
  ];

  it.each([false, true])('is drawn on the other side of every member, at the same distance (toward local axes: %s)', (toward) => {
    for (const k of KINDS) for (const [I, J] of MEMBERS) for (const v of [POS, { mStart: 7, vStart: -3, nStart: -5 }]) {
      const usual = perpOffset(k, { x: 0, y: 0 }, { x: J.x - I.x, y: J.y - I.y }, v, toward);
      const inverted = perpOffset(k, { x: 0, y: 0 }, { x: J.x - I.x, y: J.y - I.y }, v, toward, true);
      expect(Math.hypot(usual.x, usual.y)).toBeGreaterThan(1);
      expect(inverted.x).toBeCloseTo(-usual.x, 9);
      expect(inverted.y).toBeCloseTo(-usual.y, 9);
    }
  });

  it('keeps every number written on it', () => {
    const written = (inverted: boolean) => {
      const texts: string[] = [];
      const ctx = new Proxy({}, { get: (_, p) => (p === 'fillText' ? (s: string) => { texts.push(s); } : p === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
      const f = { elementId: 1, mStart: 0, mEnd: -12, vStart: 5, vEnd: -7, nStart: 3, nEnd: 3, qI: -3, qJ: -3, length: 4, pointLoads: [] };
      for (const k of KINDS) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const dc = { ctx, worldToScreen: (x: number, y: number) => ({ x: 100 * x, y: -100 * y }), getNode: (id: number) => (id === 1 ? { x: 0, y: 0 } : { x: 4, y: 0 }), getElement: () => ({ nodeI: 1, nodeJ: 2 }) } as any;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        drawDiagrams({ elementForces: [f] } as any, k, dc, 1, true, undefined, undefined, false, inverted);
      }
      return texts;
    };
    expect(written(false).length).toBeGreaterThan(3);
    expect(written(true)).toEqual(written(false));
  });

  it('mirrors both curves of an envelope', async () => {
    const { drawEnvelopeDiagrams } = await import('../draw-diagrams');
    const offsets = (kind: DiagramKind, inverted: boolean) => {
      const pts: Pt[] = [];
      const data = { kind, globalMax: 20, elements: [{ elementId: 1, tPositions: [0, 0.5, 1], posValues: [2, 20, 3], negValues: [-1, -10, -6] }] };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dc = { ctx: fakeCtx(), worldToScreen: (x: number, y: number) => { pts.push({ x, y }); return { x, y }; }, getNode: (id: number) => (id === 1 ? { x: 0, y: 0 } : { x: 4, y: 0 }), getElement: () => ({ nodeI: 1, nodeJ: 2 }) } as any;
      drawEnvelopeDiagrams(data, dc, 1, false, false, [], false, inverted);
      return pts.map((p) => p.y);
    };
    for (const k of KINDS) {
      const usual = offsets(k, false);
      expect(Math.max(...usual)).toBeGreaterThan(0);
      expect(Math.min(...usual)).toBeLessThan(0);
      offsets(k, true).forEach((y, i) => expect(y).toBeCloseTo(-usual[i]!, 9));
    }
  });
});

it('known wrong result: #1927 — the moment probe reads both drawn envelope bounds in display sign', async () => {
  const { envelopeRangeAt } = await import('../draw-diagrams');
  const data = { kind: 'moment' as const, elements: [{ elementId: 3, tPositions: [0, 0.5, 1],
    posValues: [0, 20, 0], negValues: [0, -10, 0] }], globalMax: 20 };
  expect(envelopeRangeAt(data, 3, 0.5)).toEqual([-20, 10]);
  const states = [-40, 20].map(v => ({ elementForces: [{ elementId: 3, mStart: 0, mEnd: 0, vStart: v, vEnd: -v,
    nStart: 0, nEnd: 0, length: 1, qI: 0, qJ: 0, pointLoads: [{ a: 0.5, p: -2 * v }],
    distributedLoads: [], hingeStart: false, hingeEnd: false }] }));
  expect(envelopeRangeAt(data, 3, 0.25, states)).toEqual([-10, 5]);
  expect(envelopeRangeAt(data, 4, 0.5)).toBeNull();
});

it('known wrong result: #1927 — the reaction renderer reports only visible painted forces', async () => {
  const { drawReactions } = await import('../../viewport/draw-entities');
  const canvas = new Proxy({}, { get: () => () => {} }) as CanvasRenderingContext2D;
  const reactions = [{ nodeId: 1, rx: 0, rz: 10, my: 0 }];
  expect(drawReactions(canvas, reactions, () => null)).toBe(false);
  expect(drawReactions(canvas, reactions, () => ({ x: 1, y: 2 }))).toBe(true);
});

it('known wrong result: #1927 — the envelope probe recovers crossing moment cases before taking extrema', async () => {
  const { envelopeRangeAt } = await import('../draw-diagrams');
  const data = { kind: 'moment' as const, elements: [{ elementId: 3, tPositions: [0, 1],
    posValues: [20, 20], negValues: [10, 10] }], globalMax: 20 };
  const states = [[10, 20], [20, 10]].map(([a, b]) => ({ elementForces: [{
    elementId: 3, length: 1, mStart: a!, mEnd: b!, vStart: a! - b!, vEnd: a! - b!,
    nStart: 0, nEnd: 0, qI: 0, qJ: 0, pointLoads: [], distributedLoads: [], hingeStart: false, hingeEnd: false,
  }] }));
  expect(envelopeRangeAt(data, 3, 0.5, states)).toEqual([-15, -15]);
  expect(envelopeRangeAt(data, 3, 0.5)).toBeNull();
});

it('known wrong result: #1927 — the painted envelope follows both moment fields through their crossing', async () => {
  const { envelopeRangeAt, drawEnvelopeDiagrams } = await import('../draw-diagrams');
  const data = { kind: 'moment' as const, elements: [{ elementId: 3, tPositions: [0, 1],
    posValues: [20, 20], negValues: [10, 10] }], globalMax: 20 };
  const states = [[10, 20], [20, 10]].map(([a, b]) => ({ elementForces: [{
    elementId: 3, length: 1, mStart: a!, mEnd: b!, vStart: a! - b!, vEnd: a! - b!,
    nStart: 0, nEnd: 0, qI: 0, qJ: 0, pointLoads: [], distributedLoads: [], hingeStart: false, hingeEnd: false,
  }] }));
  expect(envelopeRangeAt(data, 3, 0.5, states)).toEqual([-15, -15]);
  const midspan: number[] = [];
  const expected = envelopeRangeAt(data, 3, 0.5, states)!.map(v => -v * 60 / data.globalMax / 50);
  drawEnvelopeDiagrams(data, {
    ctx: fakeCtx(), worldToScreen: (x, y) => { if (x === 0.5 && y !== 0) midspan.push(y); return { x, y }; },
    getNode: id => ({ x: id - 1, y: 0 }), getElement: () => ({ nodeI: 1, nodeJ: 2 }),
  }, 1, false, false, states);
  expect(midspan).toEqual(expected);
});

it.each([[10, 20], [-20, -10], [10, 10], [-10, -10], [0, 10], [-10, 0]])(
  'known wrong result: #1927 — the canvas strokes both envelope bounds from %s to %s', async (low, high) => {
    const { drawEnvelopeDiagrams } = await import('../draw-diagrams');
    const strokes: number[] = [];
    let y = NaN;
    const ctx = new Proxy(fakeCtx(), {
      get(target, key) {
        if (key === 'moveTo') return (_x: number, ordinate: number) => { y = ordinate; };
        if (key === 'stroke') return () => strokes.push(y);
        return Reflect.get(target, key);
      },
    });
    const max = Math.max(Math.abs(low), Math.abs(high));
    const data = { kind: 'axial' as const, elements: [{ elementId: 1, tPositions: [0, 1],
      posValues: [high, high], negValues: [low, low] }], globalMax: max };
    drawEnvelopeDiagrams(data, {
      ctx, worldToScreen: (x, y) => ({ x, y }), getNode: id => ({ x: id - 1, y: 0 }),
      getElement: () => ({ nodeI: 1, nodeJ: 2 }),
    });
    const expected = [...new Set([high, low])].map(value => -value * 60 / max / 50);
    expect(strokes).toHaveLength(expected.length);
    expected.forEach((value, i) => expect(strokes[i]).toBeCloseTo(value, 12));
  },
);

it('a probe without source states reads every entry at a repeated station', async () => {
  const { envelopeRangeAt } = await import('../draw-diagrams');
  const shear = { kind: 'shear' as const, elements: [{ elementId: 3, tPositions: [0, 0.5, 0.5, 1],
    posValues: [10, 10, -10, -10], negValues: [10, 10, -10, -10] }], globalMax: 10 };
  expect(envelopeRangeAt(shear, 3, 0.5)).toEqual([-10, 10]);
  expect(envelopeRangeAt(shear, 3, 0.25)).toBeNull();
  expect(envelopeRangeAt(shear, 3, 0)).toEqual([10, 10]);
  const moment = { kind: 'moment' as const, elements: [{ elementId: 3, tPositions: [0, 0.5, 0.5, 1],
    posValues: [0, 30, 5, 0], negValues: [0, -2, -20, 0] }], globalMax: 30 };
  expect(envelopeRangeAt(moment, 3, 0.5)).toEqual([-30, 20]);
});
