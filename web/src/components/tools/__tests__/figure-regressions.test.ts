import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import LineChart from '../../research/shauer2025/LineChart.svelte';
import { exampleStrings } from '../../examples/strings';
import { batchModel, DEFAULT_BATCH } from '../batch';
import { batchTranslations } from '../batch-i18n';
import { calculateBatch } from '../batch-solve';
import FigureBoard from '../figures/FigureBoard.svelte';
import { batchFigures } from '../figures/batch-figures';
import { chartFigure } from '../figures/figure';
import { LOAD, RESULT, structureView } from '../figures/structure';
import { fixed } from '../studio/kit/units';
import { toolTranslations } from '../translations';

type Drawing = ReturnType<typeof structureView>;
const strokes = (view: Drawing, category: number) => view.values.flatMap((c, k) => {
  if (c !== category) return [];
  const at = (n: number) => [view.xy[2 * view.cells[2 * k + n]], view.xy[2 * view.cells[2 * k + n] + 1]] as const;
  return [[at(0), at(1)] as const];
});

describe('figures of the tools', () => {
  it('draws the markers a chart brings, as the demand on a column in its interaction diagram', () => {
    const figure = chartFigure('interaction', 'N–M', 'kN', [[0, 1], [5, 3], [0, 6]]);
    figure.chart!.series.push({ name: 'Demand', color: 'var(--fg)', points: [[2, 2]], markers: true });
    const { body } = render(FigureBoard, { props: { figures: [figure], label: 'Results' } });
    expect(body.match(/data-testid="chart-marker"/g)).toHaveLength(1);
  });

  it('ends an axis where the beam ends and leaves the peak at its edge whole', () => {
    const points: [number, number][] = [[0, 0], [12, -9]];
    const { body } = render(LineChart, { props: { ariaLabel: 'M', series: [{ name: 'M', color: 'red', points }], xLabel: 'x', yLabel: 'M', point: [12, -9], xExact: true } });
    const clipped = body.slice(body.indexOf('clip-path="url('), body.lastIndexOf('data-testid="chart-point"'));
    expect(clipped).toContain('</g>');
    expect(body).not.toContain('>12.5<');
    expect(render(LineChart, { props: { ariaLabel: 'M', series: [{ name: 'M', color: 'red', points }], xLabel: 'x', yLabel: 'M' } }).body).toContain('>12.5<');
  });

  it('starts the arrows of a uniform load on its line', () => {
    const view = structureView(batchModel('continuous-beam', { ...DEFAULT_BATCH }));
    const drawn = strokes(view, LOAD), line = drawn.filter(([a, b]) => Math.abs(a[1] - b[1]) < 1e-12), shafts = drawn.filter(([a, b]) => Math.abs(a[0] - b[0]) < 1e-12 && Math.abs(b[1]) < 1e-12);
    expect(line.length).toBeGreaterThan(1);
    expect(shafts.length).toBeGreaterThan(8);
    for (const at of [...line.flat(), ...shafts.map(([tail]) => tail)]) expect(at[1]).toBeCloseTo(line[0][0][1], 9);
  });

  it('draws the moment of a portal on the side in tension: under the beam at midspan, outside at the corners', async () => {
    const result = await calculateBatch('portal-frame', { ...DEFAULT_BATCH, horizontal: 0 });
    const view = batchFigures('portal-frame', result, key => key, 'm').find(f => f.key === 'moment')!.sketch!;
    const nodes = [...result.model.nodes.values()], top = Math.max(...nodes.map(n => n.z)), right = Math.max(...nodes.map(n => n.x));
    const points = strokes(view, RESULT).flat();
    const middle = points.filter(([x, z]) => Math.abs(x - right / 2) < 0.05 * right && z > top / 2);
    expect(middle.length).toBeGreaterThan(0);
    expect(Math.min(...middle.map(([, z]) => z))).toBeLessThan(top - 0.01);
    expect(Math.max(...middle.map(([, z]) => z))).toBeLessThan(top + 1e-9);
    expect(Math.max(...points.map(([, z]) => z))).toBeGreaterThan(top + 0.01);
    expect(Math.min(...points.map(([x]) => x))).toBeLessThan(-0.01);
  });
});

describe('numbers and words of the tools', () => {
  it('never prints rounding noise or a negative zero', () => {
    for (const v of [-7.1e-15, -0, 0, 4e-9, -0.004]) expect(fixed(v, 2)).toBe('0');
    expect(fixed(-0.006, 2)).toBe('-0.01');
  });

  it('speaks to the reader as vos in every Spanish string', () => {
    for (const [name, strings] of Object.entries({ batch: batchTranslations.es, tools: toolTranslations.es, examples: exampleStrings.es }))
      for (const [key, text] of Object.entries(strings)) expect(text, `${name} ${key}`).not.toMatch(/(^|[.:;(¿¡] ?|\by )(Usa|usa|Pega|pega|Revisa|revisa|Elige|elige|Calcula|calcula|Define|define|Escribe|escribe|Cambia|cambia|Prueba|Mueve|mueve|Ingresa|ingresa|Agrega|agrega|Corrige|corrige) |\b(tú|puedes|quieres|tienes|debes)\b/);
  });
});
