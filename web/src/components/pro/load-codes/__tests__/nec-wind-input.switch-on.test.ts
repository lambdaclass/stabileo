import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import NecWindInput from '../ecuador/NecWindInput.svelte';

it.each([0, -5])('a speed the plan refuses (%s m/s) shows no pressure table', (speed) => {
  const html = render(NecWindInput, { props: { value: { speed }, onchange: () => {} } }).body;
  expect(html).toContain('data-testid="nec-wind-refused"');
  expect(html).not.toContain('data-testid="nec-wind-bands"');
  expect(html).not.toContain('data-testid="nec-wind-min"');
});

it('a speed under the minimum is raised to it, and says so', () => {
  const html = render(NecWindInput, { props: { value: { speed: 15 }, onchange: () => {} } }).body;
  expect(html).toContain('data-testid="nec-wind-min"');
  expect(html).toContain('data-testid="nec-wind-bands"');
});
