import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import RcWallDetail from '../RcWallDetail.svelte';
import RcPierSection from '../RcPierSection.svelte';
import { wallElevationPrimitives, wallSectionPrimitives, type WallPlanOptions } from '../../../../lib/rc-sheets/plans/wall-detail';
import { makeFmt } from '../../../../lib/rc-sheets/format';
import type { WallRow } from '../../../../lib/rc-sheets/wall-row';
import type { WallAdopted } from '../../../../lib/rc-sheets/types';
import { wallDetail } from '../../../../lib/rc-sheets/wall-detail';
import { wallHorizontalShapes } from '../../../../lib/rc-sheets/schedule/pieces';
import { rulesFor } from '../../../../lib/rc-sheets/codes';

const adopted: WallAdopted = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 8, spacing: 0.2 }, curtains: 2 };
const B = 0.4, H = 0.6, L = 3, T = 0.2;
const outline = [{ x: -B / 2, y: T / 2 - H / 2 }, { x: B / 2, y: T / 2 - H / 2 }, { x: B / 2, y: T / 2 + H / 2 }, { x: -B / 2, y: T / 2 + H / 2 }];
const bars = [[-0.15, -0.15], [0.15, -0.15], [0.15, 0.35], [-0.15, 0.35]].map(([x, y]) => ({ x: x!, y: y!, dia: 16 }));
const row = {
  family: 'wall', key: 'wall:1:0', name: 'M1', level: 'N0', length: L, height: 3, thickness: T, cover: 0.025, hLap: 0.4, adopted,
  demand: { key: 'wall:1:0', name: 'M1', length: L, height: 3, thickness: T, combos: [], plan: { x1: 2, y1: 5, x2: 2, y2: 5 + L } },
  pier: { key: 'pier:wall:1:0', name: 'M1 + C1', ratio: 0.4, ok: true, combo: 'U1', columns: [{ key: 'column:1:0', name: 'C1', host: true, outline, bars, tieDia: 8, tieSpacing: 0.15, label: '4 Ø16' }] },
} as unknown as WallRow;

const num = (s: string, attr: string) => Number(new RegExp(`\\b${attr}="([-\\d.e]+)"`).exec(s)![1]);
const svgs = (html: string, testid: string) => [...html.matchAll(new RegExp(`<svg[^>]*data-testid="${testid}"[\\s\\S]*?</svg>`, 'g'))].map((m) => m[0]);
const polygon = (svg: string, testid: string) => {
  const pts = /<polygon points="([^"]+)"[^>]*data-testid="([^"]+)"/g;
  for (let m = pts.exec(svg); m; m = pts.exec(svg)) if (m[2] === testid) return m[1]!.trim().split(' ').map((p) => p.split(',').map(Number) as [number, number]);
  throw new Error(`no ${testid}`);
};
const extent = (ps: Array<[number, number]>) => ({ w: Math.max(...ps.map((p) => p[0])) - Math.min(...ps.map((p) => p[0])), h: Math.max(...ps.map((p) => p[1])) - Math.min(...ps.map((p) => p[1])) });

describe('a pier\'s wall drawn in plan', () => {
  const html = render(RcWallDetail, { props: { row, code: 'aci318-19' } }).body;

  it('draws its length and thickness and the column inside it at one scale, the column b × h as it is', () => {
    const views = [...svgs(html, 'rc-wall-plan'), ...svgs(html, 'rc-wall-plan-detail')];
    expect(views.length).toBeGreaterThan(1);
    for (const svg of views) {
      const k = num(svg, 'data-scale');
      const wall = /<rect x="[^"]+" y="[^"]+" width="([^"]+)" height="([^"]+)" class="conc[^"]*"/.exec(svg)!;
      expect(Number(wall[1]) / k).toBeCloseTo(L, 6);
      expect(Number(wall[2]) / k).toBeCloseTo(T, 6);
      const c = extent(polygon(svg, 'rc-wall-plan-column'));
      expect(c.w / c.h).toBeCloseTo(B / H, 6);
      expect(c.w / k).toBeCloseTo(B, 6);
      expect(c.h / k).toBeCloseTo(H, 6);
    }
  });

  it('names the column with its size', () => {
    expect(html).toContain('C1 40×60');
  });

  it('magnifies a thin wall in a detail at a larger scale, never in one direction', () => {
    const [all] = svgs(html, 'rc-wall-plan'), [detail] = svgs(html, 'rc-wall-plan-detail');
    expect(num(detail!, 'data-scale')).toBeGreaterThan(1.3 * num(all!, 'data-scale'));
  });
});

describe('a pier drawn whole', () => {
  it('draws the column at its b × h and the walls at the same scale, where the model has them', () => {
    const html = render(RcPierSection, { props: { name: 'M1 + C1', walls: [row], code: 'aci318-19' } }).body;
    const k = num(html, 'data-scale');
    const c = extent(polygon(html, 'rc-pier-section-column'));
    const w = extent(polygon(html, 'rc-pier-section-wall'));
    expect(c.w / k).toBeCloseTo(H, 6);
    expect(c.h / k).toBeCloseTo(B, 6);
    expect(w.w / k).toBeCloseTo(T, 6);
    expect(w.h / k).toBeCloseTo(L, 6);
    expect(html).toContain('C1 40×60');
  });
});

const wallOptions: WallPlanOptions = { code: 'aci318-19', scale: 25, fmt: makeFmt('.'), tr: key => key, group: 'wall' };

for (const lap of [0.4, 1.6]) {
  const placed = { ...row, hLap: lap };
  const bend = 0.025 + 0.008 / 2;
  const stations = [bend, bend + lap, L - bend, L - bend - lap];
  it('wall detail projects both scheduled U-bar legs at lap ' + lap, () => {
    const html = render(RcWallDetail, { props: { row: placed, code: 'aci318-19' } }).body;
    const [elev] = svgs(html, 'rc-wall-elevation');
    const concrete = elev!.match(/<rect [^>]+/g)![0]!;
    const origin = num(concrete, 'x'), scale = num(concrete, 'width') / L;
    const ends = elev!.split('data-testid="rc-wall-elev-ends"')[1]!.split('</g>')[0]!.match(/<line [^>]+/g)!;
    const actual = ends.slice(0, 2).flatMap(line => ['x1', 'x2'].map(attr => (num(line, attr) - origin) / scale));
    for (const [i, station] of stations.entries()) expect(actual[i]).toBeCloseTo(station, 9);
    for (const svg of [...svgs(html, 'rc-wall-plan'), ...svgs(html, 'rc-wall-plan-detail')]) {
      const conc = svg.match(/<rect [^>]+class="conc[^>]+/g)![0]!;
      const origin = num(conc, 'x'), scale = num(svg, 'data-scale');
      const paths = svg.split('data-testid="rc-wall-plan-ends"')[1]!.split('</g>')[0]!.match(/<path d="[^"]+"/g)!;
      expect(paths).toHaveLength(2);
      for (const [i, path] of paths.entries()) {
        const x = Number(path.split('M ')[1]!.split(' ')[0]);
        expect((x - origin) / scale).toBeCloseTo(stations[2 * i + 1]!, 9);
      }
    }
  });

  it('exported section and elevation locate each U-bar leg at lap ' + lap, () => {
    const section = wallSectionPrimitives(placed, wallOptions);
    const profiles = section.filter(p => p.kind === 'polyline' && p.layer === 'ST-ARM-HOR-Ø8');
    expect(profiles).toHaveLength(2);
    for (const [i, p] of profiles.entries()) {
      if (p.kind !== 'polyline') throw new Error(p.kind);
      const origin = stations[2 * i]!, tip = stations[2 * i + 1]!;
      expect(p.points).toHaveLength(4);
      for (const [j, x] of [tip, origin, origin, tip].entries()) expect(p.points[j]!.x / 1000).toBeCloseTo(x, 9);
    }
    const horizontal = wallElevationPrimitives(placed, wallOptions, [placed]).filter(p => p.kind === 'line' && p.layer === 'ST-ARM-HOR-Ø8');
    for (const i of [0, 1]) expect(horizontal.some(p => p.kind === 'line'
      && Math.abs(p.a.x / 1000 - stations[2 * i]!) < 1e-9 && Math.abs(p.b.x / 1000 - stations[2 * i + 1]!) < 1e-9)).toBe(true);
  });
}

it('keeps single-curtain wall hooks separate from lapped U-bars', () => {
  const placed = { ...row, adopted: { ...row.adopted, curtains: 1 as const } };
  const html = render(RcWallDetail, { props: { row: placed, code: 'aci318-19' } }).body;
  expect(html).not.toContain('data-testid="rc-wall-elev-ends"');
  const ends = html.split('data-testid="rc-wall-plan-ends"')[1]!.split('</g>')[0]!;
  expect(ends).not.toContain('<path');
  expect(ends.match(/data-testid="rc-wall-plan-hook"/g)).toHaveLength(2 * wallDetail(placed, 'aci318-19').horizontals.y.length);
  const shape = wallHorizontalShapes(placed, wallDetail(placed, 'aci318-19'), rulesFor('aci318-19').bends).horizontal;
  const hooks = wallSectionPrimitives(placed, wallOptions).filter(p => p.kind === 'polyline' && p.layer === 'ST-ARM-HOR-Ø8');
  expect(hooks).toHaveLength(wallDetail(placed, 'aci318-19').horizontals.y.length);
  for (const p of hooks) if (p.kind === 'polyline') expect(p.points.map(q => q.x)).toEqual(shape.pts.map(([u]) => expect.closeTo(placed.cover * 1000 + u * 1000, 6)));
  expect(shape.pts.length).toBeGreaterThan(2);
  expect(hooks.every(p => p.kind === 'polyline' && p.points.every(q => q.y === p.points[0]!.y))).toBe(true);
});

it('known wrong result: #2670 the column is centred on the first wall endpoint in every projection', () => {
  const centre = (points: [number, number][], axis: 0 | 1) => points.reduce((sum, p) => sum + p[axis], 0) / points.length;
  const detail = render(RcWallDetail, { props: { row, code: 'aci318-19' } }).body;
  const views = [...svgs(detail, 'rc-wall-plan'), ...svgs(detail, 'rc-wall-plan-detail')];
  expect(views.length).toBeGreaterThan(1);
  for (const svg of views) {
    const wall = svg.match(/<rect\b[^>]*class="conc[^"]*"[^>]*>/)![0];
    const column = polygon(svg, 'rc-wall-plan-column');
    expect(centre(column, 0)).toBeCloseTo(num(wall, 'x'), 6);
    expect(centre(column, 1)).toBeCloseTo(num(wall, 'y') + num(wall, 'height') / 2, 6);
  }
  const whole = render(RcPierSection, { props: { name: 'M1 + C1', walls: [row], code: 'aci318-19' } }).body;
  const wall = polygon(whole, 'rc-pier-section-wall'), column = polygon(whole, 'rc-pier-section-column');
  expect(centre(column, 0)).toBeCloseTo(centre(wall, 0), 6);
  expect(centre(column, 1)).toBeCloseTo(Math.max(...wall.map(p => p[1])), 6);
});
