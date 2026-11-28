import { expect, it } from 'vitest';
import { render } from 'svelte/server';
import RcSlabLayers from '../RcSlabLayers.svelte';
import { rulesFor } from '../../../../lib/rc-sheets/codes';
import { makeFmt } from '../../../../lib/rc-sheets/format';

const mesh = { dia: 12, spacing: 0.2 };
const moment = { value: 6 };
const demand = { key: 's', name: 'S', lx: 4, ly: 3, h: 0.25, m: { bottomX: moment, bottomY: moment, topX: moment, topY: moment } };
const adopted = { bottomX: mesh, bottomY: mesh, topX: mesh, topY: mesh };
function attr(tag: string, key: string) {
  const value = tag.match(new RegExp(`\\b` + key + '="([^"]+)"'));
  expect(value).toBeTruthy();
  return Number(value![1]);
}

it('known wrong result: #2670 both ends of each slab layer have the specified clear cover in plan and section', () => {
  for (const cover of [0.025, 0.065]) {
    const row = rulesFor('cirsoc201-2025').slabRow(demand, { mat: { fc: 25, fy: 420 }, cover, diameters: [12] }, adopted, makeFmt('.'));
    const html = render(RcSlabLayers, { props: { row, cover } }).body;
    const views = [...html.matchAll(/<svg\b[^>]*data-testid="rc-slab-(plan-bottom|plan-top|cut)"[^>]*>([\s\S]*?)<\/svg>/g)];
    expect(views).toHaveLength(3);
    for (const [, view, svg] of views) {
      const rect = svg!.match(/<rect\b[^>]+>/)![0];
      const groups = [...svg!.matchAll(/<g\b[^>]*class="layer layer-(bottomX|bottomY|topX|topY)[^"]*"[^>]*>([\s\S]*?)<\/g>/g)];
      expect(groups).toHaveLength(view === 'cut' ? 4 : 2);
      for (const [, face, group] of groups) {
        const x = face!.endsWith('X');
        if (view === 'cut' && !x) continue;
        const axis = x ? 'x' : 'y', extent = attr(rect, x ? 'width' : 'height');
        const scale = extent / (x ? demand.lx : demand.ly), origin = attr(rect, axis);
        const lines = [...group!.matchAll(/<line\b[^>]+>/g)];
        expect(lines.length).toBeGreaterThan(0);
        for (const [line] of lines) {
          expect((attr(line, axis + '1') - origin) / scale).toBeCloseTo(cover, 9);
          expect((origin + extent - attr(line, axis + '2')) / scale).toBeCloseTo(cover, 9);
        }
      }
    }
  }
});

it.each([0.049, 0.05, 0.051])('only draws an axial run with positive length at end cover %s m', cover => {
  const row = rulesFor('cirsoc201-2025').slabRow({ ...demand, lx: 0.1 }, { mat: { fc: 25, fy: 420 }, cover, diameters: [12] }, adopted, makeFmt('.'));
  const html = render(RcSlabLayers, { props: { row, cover } }).body;
  expect(html.includes('data-testid="rc-slab-plan-topX"')).toBe(2 * cover < row.lx);
  expect(html.includes('data-testid="rc-slab-plan-topY"')).toBe(true);
});
