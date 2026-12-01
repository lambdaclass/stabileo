import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { gameStrings } from '../../../components/diagram-game/strings';
import { HEIGHT, TIE_MM, tieLevels } from '../../../components/examples/rc-column';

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

it('the Italian and Dutch SA-2026-106 rechecks compare the mesh with the specified arc, not an angle', () => {
  for (const [file, arc, angle] of [
    ['docs/releases/v0.6.3.it.md', 'rispetto all’arco specificato', /angolo/],
    ['docs/releases/v0.6.4.it.md', 'rispetto all’arco specificato', /angolo/],
    ['docs/releases/v0.6.3.nl.md', 'tegen de opgegeven boog', /\bhoek\b/],
    ['docs/releases/v0.6.4.nl.md', 'tegen de opgegeven boog', /\bhoek\b/],
  ] as const) {
    expect(row(file, 'SA-2026-106'), file).toContain(arc);
    expect(row(file, 'SA-2026-106'), file).not.toMatch(angle);
  }
  expect(repo('docs/releases/v0.6.4.it.md')).toContain('Un arco ambiguo blocca la ridiscretizzazione');
  expect(repo('docs/releases/v0.6.4.nl.md')).toContain('Een dubbelzinnige boog blokkeert opnieuw meshen');
});

it('the column results-change note states the tie rule the elevation draws', () => {
  const note = repo('docs/results-changes/2026-11-column-example-and-compatibility.md');
  expect(note).toContain('first and last ties at the cover plus half a tie diameter from each end, or half the maximum spacing if that is smaller');
  expect(note).not.toContain('half a nominal spacing from each end');
  expect(note).not.toContain('centers the run of ties');
  const endCover = 0.04 + TIE_MM / 2000;
  const ties = tieLevels(0.32, endCover);
  expect(ties[0]).toBeCloseTo(endCover, 12);
  expect(HEIGHT - ties.at(-1)!).toBeCloseTo(endCover, 12);
  expect(tieLevels(0.06, endCover)[0]).toBeCloseTo(0.03, 12);
});

it('the Dutch misplaced-inflection hint says the option puts the inflection point in the wrong place', () => {
  expect(gameStrings.nl['tag.inflectionMisplaced']).toMatch(/^Het buigpunt ligt op de verkeerde plaats: het hoort waar de kromming van het diagram van teken wisselt\./);
});
