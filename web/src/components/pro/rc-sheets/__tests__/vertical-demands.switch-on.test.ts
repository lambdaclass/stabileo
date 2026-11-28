import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import RcVerticalTable from '../RcVerticalTable.svelte';
import { columnRow, type ColumnCase } from '../../../../lib/rc-sheets/column-row';
import { wallRow, type WallComboForces } from '../../../../lib/rc-sheets/wall-row';
import { makeFmt } from '../../../../lib/rc-sheets/format';
import type { VerticalRow } from '../../../../lib/rc-sheets/vertical-list';
import type { SheetRows } from '../../../../lib/store/rc-sheets.svelte';

const fmt = makeFmt('.');
const mat = { fc: 30, fy: 420 };
const force = { combo: 'U', pu: -200, mxTop: 15, mxBot: -30, myTop: 0, myBot: 0, vx: 0 };
const wallForce = { combo: 'U', pu: -200, mu: 30, vu: 0, muV: 0, muH: 0 };
const column = (cases: ColumnCase[]) => columnRow({
  key: 'column:1:0', name: 'C1', b: 0.3, h: 0.3, length: 3, lu: 2.7, psiTop: 1, psiBot: 1, cases,
}, { mat, cover: 0.03, tieDia: 8, diameters: [16] }, undefined, fmt);
const wall = (combos: WallComboForces[]) => wallRow({
  key: 'wall:1:0', name: 'W1', length: 3, height: 3, thickness: 0.2, combos,
}, { mat, cover: 0.025, barDia: 10, diameters: [10] }, {
  curtains: 2, vertical: { diameter: 10, spacing: 0.125 }, horizontal: { diameter: 8, spacing: 0.175 },
}, fmt);

function cells(row: VerticalRow) {
  const html = render(RcVerticalTable, { props: {
    items: [{ kind: 'row', row }], rows: {} as SheetRows, code: 'aci318-19',
    endZones: false, slabCover: 0.025, edited: new Set(), nothingFits: () => false,
    onpick() {}, onleave() {},
  } }).body;
  const body = html.slice(html.indexOf('<tbody'));
  return Array.from(body.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g), m => m[1]!.replace(/<[^>]+>/g, '').trim().replace(/(\d),(\d)/g, '$1.$2'));
}

it('column demands retain signed end extrema and distinguish missing shear from zero', () => {
  expect(cells(column([force])).slice(4, 7)).toEqual(['-200.0', '30.0 · 0.0', '0.0 · —']);
  expect(cells(column([{ ...force, pu: 100, puMin: -250, vy: 5 }])).slice(4, 7)).toEqual(['-250.0 … 100.0', '30.0 · 0.0', '0.0 · 5.0']);
  const incomplete = column([force]);
  incomplete.demand.missing = ['U2'];
  expect(cells(incomplete).slice(4, 7)).toEqual(['—', '— · —', '— · —']);
  expect(cells(column([])).slice(4, 7)).toEqual(['—', '— · —', '— · —']);
});

it('wall demands distinguish missing combinations, tension and compression', () => {
  expect(cells(wall([wallForce])).slice(4, 7)).toEqual(['-200.0', '30.0', '0.0']);
  expect(cells(wall([wallForce, { ...wallForce, pu: 60 }]))[4]).toBe('-200.0 … 60.0');
  expect(cells(wall([{ ...wallForce, pu: 60 }]))[4]).toBe('60.0');
  const incomplete = wall([wallForce]);
  incomplete.demand.missing = ['U2'];
  expect(cells(incomplete).slice(4, 7)).toEqual(['—', '—', '—']);
  expect(cells(wall([])).slice(4, 7)).toEqual(['—', '—', '—']);
});

it('both adopted wall meshes retain millimetre resolution', () => {
  expect(cells(wall([wallForce])).slice(8, 10)).toEqual(['2× V Ø10 c/12.5', 'H Ø8 c/17.5']);
});
