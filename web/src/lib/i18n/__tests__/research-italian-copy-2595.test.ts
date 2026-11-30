import { expect, it } from 'vitest';
import { strings as plastic } from '../../../components/research/plastic-collapse/i18n';
import { strings as lee } from '../../../components/research/lee1968/i18n';
import { strings as macneal } from '../../../components/research/macneal1985/i18n';
import { strings as shell } from '../../../components/research/shell1985/i18n';

it('Italian plastic-collapse limits do not deny the load ratio the page lets readers vary', () => {
  expect(plastic.it.limits.join(' ')).not.toMatch(/solo rapporto di carico/);
  expect(plastic.it.limits[1]).toMatch(/^Una sola campata/);
});

it('Italian lee1968 provenance gives 0,01 kN as the tabulation resolution, not as the load', () => {
  const text = JSON.stringify(lee.it);
  expect(text).toContain('con una risoluzione di 0,01 kN');
  expect(text).not.toMatch(/limite a 0,01 kN/);
});

it('Italian shell1985 refusal check counts the meshes at least one runtime does not refuse, as in English', () => {
  expect(shell.en.checkRefusals).toMatch(/not withheld by both runtimes/);
  expect(shell.it.checkRefusals).toContain('almeno uno dei due ambienti non rifiuta');
  expect(shell.it.checkRefusals).not.toMatch(/non rifiutate/);
  expect(shell.it.checkRefusals).not.toMatch(/senza rifiuto/);
});

it.each([
  ['modelDescription', ['0,2 m', '0,1 m', '0,3']],
  ['accuracyDescription', ['1,99%']],
  ['referenceProvenance', ['0,4321', '0,1081', '0,43209', '0,10809']],
] as const)('Italian macneal1985 %s writes decimals with a comma', (key, values) => {
  expect(macneal.it[key]).not.toMatch(/\d\.\d/);
  for (const value of values) expect(macneal.it[key]).toContain(value);
});
