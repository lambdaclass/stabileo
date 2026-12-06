import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { allDictFor } from '../locales/all';

it.each(['beamSkin.title', 'plan.det.beam-skin.t'])('Italian %s calls skin reinforcement armatura di pelle', key => {
  const text = allDictFor('it')[key];
  expect(text).toContain('Armatura di pelle');
  expect(text).not.toMatch(/di parete/);
});

it('the Italian v0.6.4 notes call the plane workspace Base, never Basic', () => {
  const notes = readFileSync(new URL('../../../../../docs/releases/v0.6.4.it.md', import.meta.url), 'utf8');
  expect(notes).not.toMatch(/\bBasic\b/);
  expect(notes).toContain('I progetti Base riaperti');
});

it('the Dutch result-change notices spell knoopoplossingen', () => {
  const notices = readFileSync(new URL('../../provenance/result-change-translations/nl.json', import.meta.url), 'utf8');
  expect(notices).not.toContain('knooposplossingen');
});
