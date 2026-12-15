import { expect, it } from 'vitest';
import { tAt, ensureLocale } from '../store.svelte';
import { teAt } from '../engine-text';
import { OFFERED_LOCALES } from '../offered';

it.each(OFFERED_LOCALES)('retains every required result parameter in %s', async locale => {
  await ensureLocale(locale);
  const required = {
    'project.adoptedReinforcementIgnored': [],
    'wall.tensionRequiresBarLayout': [],
    'wall.boundaryBarCount': [],
    'wall.boundaryOverlap': [],
    'wall.tensionAtOpenings': [],
    'wall.tensionShearEdition': ['edition'],
    'detailing.cutoff.unverified': ['element', 'x'],
    'detailing.schedule.spliceNote': ['mark', 'length', 'stock'],
  };
  for (const [key, names] of Object.entries(required)) {
    const template = tAt(key, locale);
    expect.soft(template, key).not.toBe(key);
    expect.soft(template, key).toBeTruthy();
    const params = Object.fromEntries(names.map(name => [name, name + '-token']));
    const rendered = teAt({ key, params }, locale);
    for (const name of names) {
      expect(template, key).toContain('{' + name + '}');
      expect(rendered, key).toContain(params[name]);
    }
    expect(rendered).not.toMatch(/\{\w+\}/);
  }
});
