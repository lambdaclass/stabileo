import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { translations as ferrari } from '../../../components/research/ferrari2025/strings';
import { translations as riser } from '../../../components/research/gayNeto2014/strings';
import { springTranslations } from '../../../components/research/grossman2026/translations';
import { nl as heyman } from '../../../components/research/heyman1966/strings-nl';
import { strings as shell } from '../../../components/research/shell1985/i18n';
import { findPost } from '../../blog';
import dutch from '../../provenance/result-change-translations/nl.json';
import steelPt from '../locales/steel/pt';

const release = (file: string) => readFileSync(new URL('../../../../../docs/releases/' + file, import.meta.url), 'utf8');

it('the Dutch fillet-weld entry credits an effective leg length in the release notes and the advisories page', () => {
  const phrase = 'een te grote effectieve beenlengte toegerekend';
  expect(release('v0.6.2.nl.md')).toContain(phrase);
  expect(release('v0.6.2.nl.md')).not.toContain('effectieve been ');
  expect(JSON.stringify(findPost('safety-advisories')?.i18n.nl)).toContain(phrase);
});

it('the Dutch gravity-carrier notice says rounding decides whether a member carries the load', () => {
  expect(dutch['gravity-carrier-slope-limit'].explanation).toContain('of een staaf de zwaartekrachtbelasting wel of niet draagt');
});

it('the Italian shell check counts hemisphere meshes that at least one runtime does not refuse', () => {
  expect(shell.it.checkRefusals).toContain('almeno uno dei due ambienti non rifiuta con #798');
  expect(shell.it.checkRefusals).not.toContain('senza rifiuto');
});

it('the Turkish foam comparison claims only the upper error bounds plus the allowance', () => {
  expect(springTranslations.tr.springsFoamComparison).toContain('hata çubuğunun üst sınırlarının {allowance} karşılaştırma payı');
  expect(springTranslations.tr.springsFoamComparison).not.toContain('işaretin hata çubukları');
});

it('the Dutch Ferrari rows call λ₁ a critical load factor', () => {
  expect(ferrari.nl.rows['lambda-numerical']).toContain('Kritieke lastfactor λ₁');
  expect(ferrari.nl.rows['lambda-closed']).toContain('Kritieke lastfactor λ₁');
});

it('the Dutch riser cantilever names the applied transverse force, not the internal shear', () => {
  expect(riser.nl.cantileverNote).toContain('een dwarse kracht van 1000 N');
});

it('the Dutch Heyman copy uses decimal commas', () => {
  expect(heyman.tableIntro).toContain('0,01° voor β');
  expect(heyman.ringText).toContain('2,35 m');
  expect(heyman.ringText).toContain('0,30 m');
  expect(heyman.neverStands).toContain('t/r = 1,99');
  for (const text of [heyman.tableIntro, heyman.ringText, heyman.neverStands]) expect(text).not.toMatch(/\d\.\d/);
});

it('the Portuguese steel guidance requires declared thicknesses and Fu and never assumes Ae = Ag', () => {
  const pt = steelPt as Record<string, string>;
  expect(pt['steel.assume.webAndFlangeThicknessInferred']).toContain('exige as espessuras de alma e mesa declaradas');
  expect(pt['steel.assume.ultimateStrengthInferred']).toContain('exige a resistência à ruptura Fu declarada');
  expect(pt['steel.assume.netAreaEqualsGross']).toContain('Ae = An·U');
  expect(pt['steel.assume.netAreaEqualsGross']).toContain('Ae = Ag nunca é assumida');
  for (const key of ['steel.assume.webAndFlangeThicknessInferred', 'steel.assume.ultimateStrengthInferred']) {
    expect(pt[key]).not.toMatch(/inferid/);
  }
});

it('the Dutch free-body labels follow the English and drop the Spanish term despiece', async () => {
  const { default: nl } = await import('../locales/nl');
  for (const key of ['advHelp.despiece.label', 'viewExport.despieceNote', 'figures.despiece', 'calcReport.partDespieceLong']) {
    expect(nl[key], key).not.toMatch(/despiece/i);
  }
  expect(nl['viewExport.despieceNote']).toContain('Geavanceerd › ' + nl['advHelp.despiece.label']);
});
