import { expect, it } from 'vitest';
import { strings as plastic } from '../../../components/research/plastic-collapse/i18n';
import { strings as lee } from '../../../components/research/lee1968/i18n';
import { strings as macneal } from '../../../components/research/macneal1985/i18n';
import { strings as shell } from '../../../components/research/shell1985/i18n';
import { strings as dadeppo } from '../../../components/research/dadeppo1975/i18n';
import { translations as fairclough } from '../../../components/research/fairclough2026/translations';
import { translations as feher } from '../../../components/research/feher2026/strings';
import feherMain from '../../../components/research/feher2026/main-copy.json';
import { translations as newmark } from '../../../components/research/newmark1959/i18n';
import { translations as riser } from '../../../components/research/gayNeto2014/strings';
import { it as vellaIt } from '../../../components/research/vella2024/strings-it';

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

const pointDecimals = (value: unknown) =>
  JSON.stringify(value).replace(/Sezione \d+\.\d+|arXiv:\d+\.\d+v\d+|GPL-\d+\.\d+/g, '').match(/\d\.\d+/g) ?? [];

it.each([
  ['dadeppo1975', dadeppo.it, ['8,97', '0,6116', '1,1372', '0,0498', '1,25', '+0,46%']],
  ['fairclough2026', fairclough.it, ['ρgL/σ = 1,65', 'ν = 0,3']],
  ['feher2026 main copy', feherMain.it, ['circa 0,08 più in basso', '(0,64; 1,16)', 'curvatura 14,1, non 7,6', 'circa 10,6']],
  ['newmark1959', newmark.it, ['entro lo 0,5%', 'Δt/T = 0,025']],
  ['plastic-collapse', plastic.it, ['fino a 1,4 × 10⁻¹¹']],
  ['vella2024', vellaIt, ['h = 0,0508 mm', 'α = −0,1', '√3348,04 = 57,862', 'Prova |µ̇| = 0,005', '0,04 ≤ |µ̇| ≤ 0,1']],
  ['feher2026', feher.it, ['(0,64; 1,16)', 'curvatura 14,1, mentre', '(1,3; 1,3)', '(≈ 2,5; ≈ 4,0)', 'Prova Δ = 0,6']],
] as const)('Italian %s research prose writes decimals with a comma and separates tuples with semicolons', (_page, dict, values) => {
  expect(pointDecimals(dict)).toEqual([]);
  const text = JSON.stringify(dict);
  for (const value of values) expect(text).toContain(value);
});

it('Italian gayNeto2014 tutorial defaults write the friction coefficient with a decimal comma', () => {
  expect(riser.it.defaults).toContain('μ = 0,2');
  expect(riser.it.defaults).not.toMatch(/\d\.\d/);
});
