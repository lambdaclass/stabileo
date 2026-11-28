import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import { setLocale } from '../../../../lib/i18n';
import Asce7SeismicInputs from '../asce7/Asce7SeismicInputs.svelte';
import EcSeismicInput from '../eurocode/EcSeismicInput.svelte';

const onchange = () => {};

it.skip.each([undefined, -1, 0, 0.5])('known wrong result: #2670 publish a design category only with a valid S1 (%s)', s1 => {
  setLocale('en');
  const html = render(Asce7SeismicInputs, { props: { value: { sds: 1, sd1: 0.6, s1 }, onchange } }).body;
  expect(html.includes('Seismic Design Category D')).toBe(s1 !== undefined && s1 >= 0);
});

it.skip.each(['II', 'III'] as const)('known wrong result: #2670 show the overridden importance factor for class %s', importance => {
  setLocale('en');
  const html = render(EcSeismicInput, { props: { value: { importance, gammaI: 1.37 }, onchange } }).body;
  expect(html).toMatch(new RegExp(importance + ' · γI = 1\\.37[^<]*override', 'i'));
});
