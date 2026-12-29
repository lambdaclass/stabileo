import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import LineChart from '../../research/shauer2025/LineChart.svelte';
import { exampleStrings } from '../../examples/strings';
import { batchTranslations } from '../batch-i18n';
import FigureBoard from '../figures/FigureBoard.svelte';
import type { Figure } from '../figures/figure';
import { fixed } from '../studio/kit/units';
import { toolTranslations } from '../translations';

describe('figures of the tools', () => {
  it('draws the markers a chart brings, as the demand on a column in its interaction diagram', () => {
    const figure: Figure = { key: 'interaction', title: 'N–M', unit: 'kN', chart: { xLabel: 'M', yLabel: 'N', series: [
      { name: 'Capacity', color: 'red', points: [[0, 1], [5, 3], [0, 6]] }, { name: 'Demand', color: 'var(--fg)', points: [[2, 2]], markers: true },
    ] } };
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
