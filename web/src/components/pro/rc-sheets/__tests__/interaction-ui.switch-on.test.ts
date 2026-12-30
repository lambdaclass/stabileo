import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import RcInteraction from '../RcInteraction.svelte';
import RcCombos from '../RcCombos.svelte';
import RcVerdictCells from '../RcVerdictCells.svelte';
import { columnRow, type ColumnDemand } from '../../../../lib/rc-sheets/column-row';
import { interactionOf } from '../../../../lib/rc-sheets/interaction-view';
import { readRow } from '../../../../lib/rc-sheets/governing';
import { check } from '../../../../lib/rc-sheets/types';
import { makeFmt } from '../../../../lib/rc-sheets/format';

const col: ColumnDemand = {
  key: 'column:1:0', name: 'C1', b: 0.3, h: 0.5, length: 3, lu: 2.7, psiTop: 1, psiBot: 1,
  cases: [['U1', 900, 40], ['U2', 700, 900], ['U3', 300, 10]].map(([combo, pu, m]) => ({ combo: combo as string, pu: pu as number, mxTop: m as number, mxBot: m as number, myTop: 5, myBot: 5, vx: 10, vy: 10 })),
};
const row = columnRow(col, { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [16, 20] }, { corner: 20, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 8, tieSpacing: 0.15 }, makeFmt('.'));
const count = (html: string, s: string) => html.split(s).length - 1;

describe('a column row with its diagram', () => {
  it('draws each combination on each plot, with the failing one marked and the chosen one read', () => {
    const html = render(RcInteraction, { props: { source: interactionOf(row, 'aci318-19')!, selected: 1, onpick: () => {} } }).body;
    expect(count(html, 'data-testid="rc-interaction-plot"')).toBe(3);
    expect(count(html, 'data-testid="rc-interaction-point"')).toBe(3 * row.combos.rows.length);
    expect(html).toMatch(/rc-interaction-reading[^]*<strong[^>]*>U2/);
    expect(html).not.toContain('NaN');
    expect(html).not.toContain('Infinity');
  });

  it('the combination table keeps one row per combination and offers those with a point', () => {
    const html = render(RcCombos, { props: { table: row.combos, selected: 1, onpick: () => {} } }).body;
    expect(count(html, 'class="pick')).toBe(3);
    expect(count(html, 'aria-pressed="true"')).toBe(1);
    expect(render(RcCombos, { props: { table: row.combos } }).body).not.toContain('class="pick');
  });

  it('a filter only where the table is long', () => {
    expect(render(RcCombos, { props: { table: row.combos } }).body).not.toContain('rc-combos-filter');
    const long = { ...row.combos, rows: Array.from({ length: 12 }, () => row.combos.rows[0]!) };
    expect(render(RcCombos, { props: { table: long } }).body).toContain('rc-combos-filter');
  });
});

it('a table row says its strength ratio and names what governs', () => {
  const html = render(RcVerdictCells, { props: { reading: readRow({ verifications: [check('rcSheets.v.biaxial', true, { ratio: 0.22 }), check('rcSheets.v.rhoMin', false, { ratio: 1.3 })] }) } }).body;
  expect(html).toContain('>0.22<');
  expect(html).toContain('data-check="rcSheets.v.rhoMin"');
  expect(html).toMatch(/class="gov[^"]*bad/);
});
