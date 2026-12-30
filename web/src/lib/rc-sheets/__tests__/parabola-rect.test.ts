import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { is456Mat } from '../is456/basis';
import * as is456 from '../is456/biaxial';
import { nbrMat } from '../nbr6118/basis';
import * as nbr6118 from '../nbr6118/biaxial';
import { lawStress, rectConcrete, type ConcreteLaw } from '../parabola-rect';

const LAWS: ConcreteLaw[] = [{ peak: 15, ec2: 0.002, n: 2 }, nbrMat({ fc: 70, fy: 500 } as never).law, nbrMat({ fc: 90, fy: 500 } as never).law];

/** The same forces from a grid of small squares, with none of the module's geometry. */
function byFibres(b: number, h: number, nx: number, ny: number, c: number, top: number, l: ConcreteLaw, cells = 240) {
  const smax = (b * Math.abs(nx) + h * Math.abs(ny)) / 2, dA = b * h / cells ** 2;
  let n = 0, mx = 0, my = 0;
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
    const x = b * ((i + 0.5) / cells - 0.5), y = h * ((j + 0.5) / cells - 0.5);
    const f = lawStress(l, top * (c - smax + x * nx + y * ny) / c) * dA;
    n += f; mx += f * y; my += f * x;
  }
  return { n, mx, my };
}

const ring = (b: number, h: number, nx: number, ny: number, dia: number) => {
  const area = Math.PI * dia ** 2 / 4e6, bars: nbr6118.Bar2[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (i % (nx - 1) === 0 || j % (ny - 1) === 0) bars.push({ x: (b - 0.1) * (i / (nx - 1) - 0.5), y: (h - 0.1) * (j / (ny - 1) - 0.5), area });
  return bars;
};

describe('the parabola-rectangle over a rectangle', () => {
  it('gives what a grid of fibres gives, whatever the direction and the depth of the neutral axis', () => {
    fc.assert(fc.property(fc.constantFrom(...LAWS), fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }), fc.double({ min: 0.15, max: 4, noNaN: true }), fc.double({ min: 0.2, max: 1.5, noNaN: true }), (l, a, k, h) => {
      const b = 0.4, nx = Math.cos(a), ny = Math.sin(a), depth = b * Math.abs(nx) + h * Math.abs(ny), c = k * depth;
      const top = k <= 1 ? 0.0035 : Math.max(l.ec2, 0.0027), own = { ...rectConcrete(b, h, nx, ny, c, top, l) }, grid = byFibres(b, h, nx, ny, c, top, l);
      const scale = l.peak * b * h;
      expect(Math.abs(own.n - grid.n) / scale).toBeLessThan(2e-3);
      expect(Math.abs(own.mx - grid.mx) / scale / h).toBeLessThan(2e-3);
      expect(Math.abs(own.my - grid.my) / scale / b).toBeLessThan(2e-3);
    }), { numRuns: 60 });
  });

  it('is the closed form in a zone of constant width: 17/21 of the peak, 99/238 deep', () => {
    const r = rectConcrete(0.3, 0.6, 0, 1, 0.4, 0.0035, LAWS[0]!);
    expect(r.n).toBeCloseTo(17 / 21 * 15 * 0.3 * 0.4, 12);
    expect(r.mx / r.n).toBeCloseTo(0.3 - 99 / 238 * 0.4, 12);
    expect(r.my).toBeCloseTo(0, 12);
  });
});

describe('a column bent about both axes', () => {
  /** N, Mx, My of fib-international/structuralcodes 0.8.0 (Marin integration, NBR 6118's law and steel), which keeps the concrete the bars displace. */
  const REFERENCE = [
    [25, 0.3, 0.6, 20, 3, 4, 546.4, 368.29, 39.6],
    [25, 0.3, 0.6, 20, 3, 4, 546.4, 334.69, 65.85],
    [25, 0.3, 0.6, 20, 3, 4, 1639.3, 368.89, 37.05],
    [25, 0.3, 0.6, 20, 3, 4, 1639.3, 332.27, 63.09],
    [50, 0.4, 0.4, 16, 2, 2, 901.8, 166.42, 93.38],
    [50, 0.4, 0.4, 16, 2, 2, 901.8, 132.57, 132.57],
    [50, 0.4, 0.4, 16, 2, 2, 2705.4, 203.56, 99.57],
    [50, 0.4, 0.4, 16, 2, 2, 2705.4, 155.4, 155.4],
    [70, 0.4, 0.4, 20, 3, 3, 1128.6, 224.0, 127.98],
    [70, 0.4, 0.4, 20, 3, 3, 1128.6, 178.13, 178.13],
    [70, 0.4, 0.4, 20, 3, 3, 3385.7, 215.14, 119.44],
    [70, 0.4, 0.4, 20, 3, 3, 3385.7, 168.3, 168.3],
    [90, 0.5, 0.5, 25, 4, 4, 2085.0, 555.56, 316.42],
    [90, 0.5, 0.5, 25, 4, 4, 2085.0, 439.18, 439.18],
    [90, 0.5, 0.5, 25, 4, 4, 6255.0, 497.06, 279.06],
    [90, 0.5, 0.5, 25, 4, 4, 6255.0, 389.63, 389.63],
  ] as const;
  it.each(REFERENCE)('NBR 6118 C%i, %f × %f m, Ø%i: never over an independent solver of the same law', (fck, b, h, dia, nx, ny, n, mx, my) => {
    const bars = ring(b, h, nx, ny, dia), t = nbrMat({ fc: fck, fy: 500 } as never), u = nbr6118.utilisation({ b, h, bars }, t, n, mx, my);
    expect(u).toBeGreaterThan(0.999);
    expect(u).toBeLessThan(1.06);
  });

  const CODES = [['NBR 6118', nbr6118, nbrMat, [25, 50, 70, 90]], ['IS 456', is456, is456Mat, [20, 30, 50]]] as const;
  it.each(CODES)('%s: a turned axis never gives a jump, and turning the section turns the answer', (_, code, matOf, grades) => {
    const api = code as unknown as typeof nbr6118;
    for (const fck of grades) {
      const t = (matOf as (m: object) => never)({ fc: fck, fy: 500 }), s = { b: 0.3, h: 0.6, bars: ring(0.3, 0.6, 3, 4, 20) }, turned = { b: 0.6, h: 0.3, bars: s.bars.map((q) => ({ x: q.y, y: q.x, area: q.area })) };
      for (const share of [0, 0.2, 0.5, 0.7]) {
        const n = share * api.axialLimits(s, t).max;
        const straight = api.capacityAt(s, t, Math.PI / 2, n)!, nearly = api.capacityAt(s, t, Math.PI / 2 - 1e-5, n)!;
        expect(nearly.mx / straight.mx).toBeCloseTo(1, 3);
        for (const [mx, my] of [[80, 0], [60, 40], [20, 70]] as const) expect(api.utilisation(s, t, n, mx, my)).toBeCloseTo(api.utilisation(turned, t, n, my, mx), 9);
      }
    }
  });
});
