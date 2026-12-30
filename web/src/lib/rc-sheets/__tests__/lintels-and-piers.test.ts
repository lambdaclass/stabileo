import { describe, expect, it } from 'vitest';
import { couplingLines } from '../wall-openings-row';
import { pierHeight } from '../wall-openings';
import { hogZones } from '../rib-demands';
import { render } from 'svelte/server';
import RcSlabOpenings from '../../../components/pro/rc-sheets/RcSlabOpenings.svelte';
import { barArea } from '../bars';
import { lintelPieces } from '../schedule/pieces';
import RcWallOpenings from '../../../components/pro/rc-sheets/RcWallOpenings.svelte';
import { makeFmt } from '../format';
import { sideBarsPlaced } from '../side-bars';
import type { BeamContext, BeamDemand, BeamRow } from '../beam-row';
import type { WallRow } from '../wall-row';
import { rulesFor } from '../codes';

const row = (vu: number) => ({ demand: { length: 1, h: 0.9, b: 0.25, vu: { value: vu } } }) as unknown as BeamRow;
const opts = { seismic: true, fc: 30, fy: 420, cover: 0.05, diameters: [12, 16, 20, 25] };

describe('a coupling beam that needs diagonal bars', () => {
  for (const code of ['aci318-19', 'cirsoc201-2025'] as const) {
    it(`under ${code}, is given groups of at least four bars with the area each needs, developed into the piers`, () => {
      const r = couplingLines(row(900), { code, ...opts });
      const g = r.diagonal!;
      expect(g, 'the diagonals are designed').toBeDefined();
      expect(g.bars).toBeGreaterThanOrEqual(4);
      expect(g.bars * barArea(g.dia) * 100).toBeGreaterThanOrEqual(g.required);
      expect(g.length).toBeGreaterThan(Math.hypot(1, 0.8));
      expect(r.lines.find((l) => l.label === 'rcSheets.v.couplingDiagonal')?.capacity).toContain(`Ø${g.dia}`);
    });
  }

  it('lists its two groups in the bending schedule', () => {
    const g = couplingLines(row(900), { code: 'aci318-19', ...opts }).diagonal!;
    const lintel = { demand: { length: 1, b: 0.25, h: 0.9 }, adopted: { bottom: [], top: [], stirrups: { dia: 10, spacing: 0.1, legs: 2 } }, diagonal: g };
    const pieces = lintelPieces({ lintels: [lintel], hLap: 0.6, cover: 0.03 } as unknown as WallRow, rulesFor('aci318-19').bends);
    expect(pieces.find((p) => p.kind === 'couplingDiagonal')?.count).toBe(2 * g.bars);
  });

  it('with a small shear, takes none and is the beam its row designs', () => {
    expect(couplingLines(row(50), { code: 'aci318-19', ...opts })).toEqual({ lines: [] });
  });
});

describe('a lintel deep enough for skin bars', () => {
  const env = (x: number, pos: number) => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: 0, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
  const demand = { key: 'wall:1:l0', name: 'L0', length: 2, b: 0.25, h: 1.2, start: env(0, 0), span: env(1, 200), end: env(2, 0), negAny: { value: 0 }, nNegAny: 0, vu: { value: 150 }, nAtV: 0, tu: { value: 0 }, combos: [] } as unknown as BeamDemand;
  it.each(['aci318-19', 'en1992-1-1', 'nsr10-c-2010'] as const)('%s: schedules them on both sides and draws them in its section', (code) => {
    const lintel = rulesFor(code).beamRow(demand, { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' } as unknown as BeamContext, undefined, makeFmt('.'));
    const { perSide, dia } = sideBarsPlaced(lintel.adopted), wall = { name: 'M1', demand: { openings: [] }, length: 4, height: 3, lintels: [lintel], hLap: 0.6, cover: 0.03 } as unknown as WallRow;
    expect(perSide).toBeGreaterThan(0);
    const side = lintelPieces(wall, rulesFor(code).bends).filter((p) => p.kind === 'side');
    expect(side).toHaveLength(1);
    expect(side[0]).toMatchObject({ count: 2 * perSide, shape: { dia } });
    expect(side[0]!.shape.pts.at(-1)![0] - side[0]!.shape.pts[0]![0]).toBeCloseTo(2 + 2 * 0.6, 9);
    const html = render(RcWallOpenings, { props: { row: wall } }).body;
    expect(html.match(/data-side="true"/g)).toHaveLength(2 * perSide);
  });
});

describe('how tall a pier stands', () => {
  const door = { u0: 1, u1: 2, z0: 0, z1: 2.1 }, window = { u0: 3.5, u1: 4.7, z0: 0.9, z1: 2.1 };
  it('to the head of the opening beside it, and to the storey\'s top with none beside it', () => {
    expect(pierHeight([door, window], 0, 3, [2, 3.5])).toBeCloseTo(2.1, 9);
    expect(pierHeight([door, window], 0, 3, [4.7, 6]), 'the door far away does not bound it').toBeCloseTo(3, 9);
  });
});

describe('where a rib hogs', () => {
  it('is one zone over a support though the mesh puts several stations in it, and two supports apart stay two', () => {
    const st = (xs: number[], neg: (x: number) => boolean) => xs.map((x) => ({ x, m: neg(x) ? -5 : 5 }));
    const xs = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8];
    expect(hogZones([st(xs, (x) => x >= 3 && x <= 5)])).toEqual([[3, 5]]);
    expect(hogZones([st(xs, (x) => x <= 0.5 || x >= 7.5)])).toEqual([[0, 0.5], [7.5, 8]]);
    expect(hogZones([st(xs, (x) => x >= 3 && x <= 4), st(xs, (x) => x >= 4 && x <= 5)]), 'two combinations hogging side by side').toEqual([[3, 5]]);
  });
});

describe('the drawing of a slab\'s openings', () => {
  it('leaves out an opening with no outline instead of drawing it at infinity', () => {
    const row = { name: 'L1', demand: { lx: 6, ly: 5, openings: [[], [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 2 }]] }, slabOpenings: [] };
    const html = render(RcSlabOpenings, { props: { row: row as never } }).body;
    expect(html).not.toContain('Infinity');
    expect(html).not.toContain('NaN');
  });
});
