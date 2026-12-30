import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { facets, finished, fullTurn, inBox, interactionSurface, project, surfaceSteps } from '../interaction-surface';
import type { Capacity } from '../interaction';
import { surfaceStepsOf, type InteractionSource } from '../interaction-view';
import { capacityLevels, capacityShearAlong, momentMarks, shearMarks } from '../line-chart-marks';
import { labelPast } from '../line-charts';
import { compressedPart, depthFrom, neutralAxis, strainAt, type P } from '../section-state';

const ball = (signed?: true): Capacity => ({
  limits: { max: 1000, min: -200 },
  along: (n, mx, my) => { const r = 300 * Math.sqrt(Math.max(0, 1 - ((n - 400) / 600) ** 2)), a = Math.atan2(my, mx); return signed ? r * (1 + 0.3 * Math.cos(a)) : r * (1 + 0.5 * Math.sin(2 * a) ** 2); },
  ...(signed ? { signed } : {}),
});

describe('the interaction surface', () => {
  it('holds at every level the strength the section has there, in the four quadrants', () => {
    for (const c of [ball(), ball(true)]) {
      const s = interactionSurface(c, 12, 32)!;
      expect(s.rings).toHaveLength(13);
      for (const r of s.rings) {
        expect(r.points).toHaveLength(32);
        for (const p of r.points) {
          const fold = (m: number) => (c.signed ? m : Math.abs(m));
          expect(Math.hypot(p.mx, p.my)).toBeCloseTo(c.along(r.n, fold(p.mx), fold(p.my))!, 6);
        }
        const turned = r.points.map((p, i) => { const q = r.points[(i + 1) % 32]!; return p.mx * q.my - p.my * q.mx; });
        if (Math.hypot(r.points[0]!.mx, r.points[0]!.my) > 1) for (const area of turned) expect(area).toBeGreaterThan(0);
      }
    }
  });

  it('a section much stronger one way than the other fills the box and is sampled evenly on both', () => {
    const flat: Capacity = { limits: { max: 100, min: 0 }, along: (n, mx, my) => { const m = Math.hypot(mx, my), k = 1 - n / 200; return k / Math.hypot(mx / m / 400, my / m / 8000); } };
    const s = interactionSurface(flat, 4, 32)!, box = s.rings[0]!.points.map((p) => inBox(s.reach, 0, p));
    expect(s.reach.mx).toBeCloseTo(400, 2); expect(s.reach.my).toBeCloseTo(8000, 1);
    box.forEach((p, i) => { const q = box[(i + 1) % box.length]!; expect(Math.hypot(p[0], p[1])).toBeCloseTo(1, 4); expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeCloseTo(2 * Math.sin(Math.PI / 32), 4); });
  });

  it('is none where the section has no range of axial force or no strength', () => {
    expect(interactionSurface({ limits: { max: 0, min: 0 }, along: () => 1 })).toBeNull();
    expect(interactionSurface({ limits: { max: 10, min: 0 }, along: () => 0 })).toBeNull();
    expect(interactionSurface({ limits: { max: 10, min: 0 }, along: () => null })).toBeNull();
  });

  it('closes at the end of the axial force where the section has no moment left, and keeps out a level it cannot read', () => {
    const c: Capacity = { ...ball(), along: (n, mx, my) => (n < -150 || (n > 250 && n < 350) ? null : ball().along(n, mx, my)) };
    const s = interactionSurface(c, 12, 32)!;
    expect(s.rings[0]!.n).toBeCloseTo(-200, 2);
    expect(s.rings[0]!.points).toEqual(Array(32).fill({ mx: 0, my: 0 }));
    expect(s.rings.map((r) => Math.round(r.n))).toEqual([-200, -100, 0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000].filter((n) => n !== 300));
  });

  it('is made a level at a time, the same as at once, and lets its section go when left halfway', () => {
    const steps = surfaceSteps(ball(true), 12, 32);
    for (let i = 0; i <= 12; i++) expect(steps.next().done).toBe(false);
    expect(steps.next()).toEqual({ done: true, value: interactionSurface(ball(true), 12, 32) });
    expect(finished(surfaceSteps(ball()))).toEqual(interactionSurface(ball()));
    let open = 0;
    const source: InteractionSource = { kind: 'pier', combos: [], open: () => { open++; return { ...ball(true), free: () => { open--; } }; } };
    const left = surfaceStepsOf(source);
    left.next(); left.next();
    expect(open).toBe(1);
    left.return(null);
    expect(open).toBe(0);
    expect(finished(surfaceStepsOf({ ...source, kind: 'wall' }))).toBeNull();
    expect(finished(surfaceStepsOf({ ...source, open: () => null }))).toBeNull();
  });

  it('turning keeps every length, and the faces come from the farthest to the nearest', () => {
    const s = interactionSurface(ball())!;
    fc.assert(fc.property(fc.double({ min: -4, max: 4, noNaN: true }), fc.double({ min: -1.4, max: 1.4, noNaN: true }), (yaw, pitch) => {
      const at = inBox(s.reach, 250, { mx: 120, my: -80 }), q = project(at, { yaw, pitch });
      expect(Math.hypot(q.x, q.y, q.depth)).toBeCloseTo(Math.hypot(...at), 9);
      const f = facets(s, { yaw, pitch });
      for (let i = 1; i < f.length; i++) expect(f[i]!.depth).toBeGreaterThanOrEqual(f[i - 1]!.depth);
      for (const x of f) { expect(x.light).toBeGreaterThanOrEqual(0); expect(x.light).toBeLessThanOrEqual(1 + 1e-9); }
    }), { numRuns: 25 });
    expect(project([0, 0, 1], { yaw: 1, pitch: 0 }).y).toBeCloseTo(1, 12);
  });

  it('a quadrant is mirrored without repeating the points on the axes', () => {
    const turn = fullTurn({}, [{ mx: 2, my: 0 }, { mx: 1, my: 1 }, { mx: 0, my: 2 }]);
    expect(turn.map((p) => [p.mx + 0, p.my + 0])).toEqual([[2, 0], [1, 1], [0, 2], [-1, 1], [-2, 0], [-1, -1], [0, -2], [1, -1]]);
  });
});

const area = (ps: readonly P[]) => Math.abs(ps.reduce((s, p, i) => { const q = ps[(i + 1) % ps.length]!; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
const RECT: P[] = [{ x: -3, y: -0.1 }, { x: 3, y: -0.1 }, { x: 3, y: 0.1 }, { x: -3, y: 0.1 }];
const ELL: P[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 0.2 }, { x: 0.2, y: 0.2 }, { x: 0.2, y: 3 }, { x: 0, y: 3 }];

describe('a section at its strength', () => {
  it('the compressed part of a rectangle is its depth by its width, at either end', () => {
    for (const theta of [0, Math.PI]) {
      const part = compressedPart(RECT, theta, 1.2);
      expect(area(part)).toBeCloseTo(1.2 * 0.2, 9);
      expect(Math.max(...part.map((p) => p.x * Math.cos(theta)))).toBeCloseTo(3, 9);
      const [a, b] = neutralAxis(RECT, theta, 1.2)!;
      expect(a.x).toBeCloseTo(1.8 * Math.cos(theta), 9); expect(b.x).toBeCloseTo(a.x, 9);
      expect(Math.abs(a.y - b.y)).toBeCloseTo(0.2, 9);
    }
    expect(neutralAxis(RECT, 0, 6)).toBeNull();
    expect(area(compressedPart(RECT, 0, 7))).toBeCloseTo(1.2, 9);
    expect(compressedPart(RECT, 0, 0)).toEqual([]);
  });

  it('what is compressed from one side and what is left over make up the whole section, an L too', () => {
    fc.assert(fc.property(fc.double({ min: -3.1, max: 3.1, noNaN: true }), fc.double({ min: 0.05, max: 0.95, noNaN: true }), (theta, part) => {
      const depth = depthFrom(ELL, theta), whole = Math.max(...ELL.map(depth)), c = part * whole;
      expect(area(compressedPart(ELL, theta, c)) + area(compressedPart(ELL, theta + Math.PI, whole - c))).toBeCloseTo(area(ELL), 6);
    }), { numRuns: 60 });
  });

  it('the strains are a plane through the crushing edge, nought at the neutral axis', () => {
    const s = { c: 0.4, dt: 1.6, strain: { edge: 0.003, far: 0.003 * (1 - 1.6 / 0.4) } };
    expect(strainAt(s, 0)).toBe(0.003);
    expect(strainAt(s, 0.4)).toBeCloseTo(0, 12);
    expect(strainAt(s, 1.6)).toBeCloseTo(-0.009, 12);
  });
});

describe('the values written on a beam\'s diagrams', () => {
  const spans = [{ name: 'a', x0: 0, x1: 5, b: 0.2, h: 0.5 }, { name: 'b', x0: 5, x1: 9, b: 0.2, h: 0.5 }];
  const envelope = Array.from({ length: 19 }, (_, i) => { const x = i / 2; return { x, pos: Math.max(0, 40 - 8 * (x - 2) ** 2) + Math.max(0, 25 - 9 * (x - 7) ** 2), neg: Math.max(0, 60 - 45 * Math.abs(x - 5)), phiPos: x < 4 ? 70 : 50, phiNeg: 90 }; });

  it('one positive per span and one negative at the support between them, each the largest there, with its capacity', () => {
    const marks = momentMarks({ spans, envelope });
    expect(marks.filter((m) => m.side === 1).map((m) => [m.x, m.v, m.cap])).toEqual([[2, 40, 70], [7, 25, 50]]);
    expect(marks.filter((m) => m.side === -1)).toEqual([{ x: 5, v: 60, cap: 90, side: -1 }]);
    expect(momentMarks({ spans, envelope: [] })).toEqual([]);
  });

  it('the shear of each half span is read where it is verified, not over the support', () => {
    const shear = [0, 0.4, 2.4, 2.6, 4.6, 5].map((x) => ({ x, v: 0, vPos: x < 2.5 ? 100 - 40 * x : 0, vNeg: x < 2.5 ? 0 : 40 * x - 100, phiVn: 150, checked: x > 0.3 && x < 4.7 }));
    expect(shearMarks({ spans: [spans[0]!], shear })).toEqual([{ x: 0.4, v: 84, cap: 150, side: -1 }, { x: 4.6, v: 84, cap: 150, side: 1 }]);
  });

  it('a capacity is written once on each stretch it holds, none over a ramp or where it is unbounded', () => {
    const at = (list: Array<[number, number]>) => capacityLevels(list.map(([x, v]) => ({ x, v })));
    expect(at([[0, 80], [1, 80], [2, 78], [2.5, 60], [3, 40], [6, 40], [7, Infinity], [8, 0]])).toEqual([{ from: 0, to: 2, v: 78 }, { from: 3, to: 6, v: 40 }]);
  });

  it('the capacity shear is whole at the faces and loses gravity\'s part at midspan', () => {
    expect(capacityShearAlong({ from: 0.2, to: 5.8, ve: 90, vg: 30 })).toEqual([{ x: 0.2, v: 90 }, { x: 3, v: 60 }, { x: 5.8, v: 90 }]);
  });

  it('a value never lands on the capacity line that passes beside it', () => {
    fc.assert(fc.property(fc.integer({ min: -60, max: 60 }).filter((v) => v !== 0), fc.integer({ min: 0, max: 60 }), (reach, gap) => {
      const axis = 100, tip = axis + reach, cap = tip + Math.sign(reach) * gap, y = labelPast(tip, cap, axis, 9);
      expect(cap <= y - 9 + 1 || cap >= y - 0.5, `tip ${tip} cap ${cap} y ${y}`).toBe(true);
    }));
  });
});
