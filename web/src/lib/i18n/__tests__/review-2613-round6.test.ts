import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const repo = (file: string) => readFileSync(new URL('../../../../../' + file, import.meta.url), 'utf8');
const row = (file: string, id: string) => repo(file).split('\n').find((line) => line.startsWith(`| [${id}]`)) ?? '';

it('both thermal-gradient changelog fragments give the same IPE 300 moment error', () => {
  expect(repo('changelog.d/2613-review-224dd4ce9e.md')).toContain('about 31 % low');
  expect(repo('changelog.d/2613-review-224dd4ce9e.md')).not.toContain('30 % low');
});

it('the Italian 0.6.2 wind advisories reclassify the enclosure from the opening records before regenerating W and Wa', () => {
  for (const id of ['SA-2026-076', 'SA-2026-077', 'SA-2026-078']) {
    expect(row('docs/releases/v0.6.2.it.md', id)).toContain('Rivedi ogni registrazione delle aperture di pareti e copertura, riclassifica la chiusura, rigenera W e Wa');
  }
});

it('the Italian 0.6.2 snow advisory corrects the snow share of seismic weight before rebuilding combinations', () => {
  expect(row('docs/releases/v0.6.2.it.md', 'SA-2026-082')).toContain('Correggi il contributo della neve al peso sismico e rigenera pesi sismici, azioni sismiche e casi sismici interessati prima di ricostruire le combinazioni');
});

it('the Dutch 0.6.1 concurrent-force row names SA-2026-071', () => {
  const line = repo('docs/releases/v0.6.1.nl.md').split('\n').find((l) => l.includes('2026-11-complete-concurrent-demands.md'));
  expect(line).toContain('(SA-2026-071)');
});
