import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { translations as ferrari } from '../../../components/research/ferrari2025/strings';
import { translations as riser } from '../../../components/research/gayNeto2014/strings';
import { springTranslations } from '../../../components/research/grossman2026/translations';
import { nl as heyman } from '../../../components/research/heyman1966/strings-nl';
import { shellStrings, strings as shell } from '../../../components/research/shell1985/i18n';
import { cardHook } from '../../../components/research/card-hook';
import { cardTitle } from '../../../components/research/card-title';
import { EXPERIMENTS } from '../../../components/research/experiments';
import { PUBLIC_LOCALES } from '../offered';
import { publicI18n, setLocale } from '../store.svelte';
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

it('the Portuguese steel guidance applies the 1,5·My cap and limits Cb to the scope of F.1.1', () => {
  const pt = steelPt as Record<string, string>;
  expect(pt['steel.assume.noPlasticMomentCap']).toContain('limita Mp a 1,5·My onde a F.2.1 ou a F.6.1');
  expect(pt['steel.assume.noPlasticMomentCap']).not.toMatch(/não é aplicado|sem limite|não tem limite/);
  expect(pt['steel.assume.momentGradientIsUnity']).toContain('só dentro do âmbito da F.1.1');
  expect(pt['steel.assume.momentGradientIsUnity']).toContain('monossimétrica em curvatura dupla');
});

it('the Dutch free-body labels follow the English and drop the Spanish term despiece', async () => {
  const { default: nl } = await import('../locales/nl');
  for (const key of ['advHelp.despiece.label', 'viewExport.despieceNote', 'figures.despiece', 'calcReport.partDespieceLong']) {
    expect(nl[key], key).not.toMatch(/despiece/i);
  }
  expect(nl['viewExport.despieceNote']).toContain('Geavanceerd › ' + nl['advHelp.despiece.label']);
});

it('the Dutch and Italian copy reads as the English it translates', async () => {
  const [{ default: nl }, { default: it }, { default: stepsNl }, { STRINGS }, { zh: heymanZh }] = await Promise.all([
    import('../locales/nl'), import('../locales/it'), import('../locales/steps/nl'),
    import('../../../components/research/i18n'), import('../../../components/research/heyman1966/strings-zh'),
  ]);
  const dutch = nl as Record<string, string>, italian = it as Record<string, string>, steps = stepsNl as Record<string, string>;
  expect(dutch['demo.basics3d.desc']).toBe('Hetzelfde in 3D: openen, het beeld draaien, berekenen en aflezen.');
  expect(dutch['direct.state.unstable']).toBe('instabiel');
  expect(Object.values(dutch).join('\n')).not.toMatch(/\bonstabiel/);
  expect(steps['steps.frames.axial.why']).toContain('de dwarskracht V dwars erop');
  expect(italian['account.google.signedInAs']).toBe('L’accesso avviene con il tuo account Google ({email}).');
  for (const key of ['beamSkin.none', 'beamSkin.add', 'beamSkin.remove']) expect(italian[key]).toContain('di pelle');
  expect(STRINGS.nl.springsHoneySeries).toBe('Ons resultaat, periodiek netwerk, k_radiaal = 10⁻³');
  expect(heymanZh.tableIntro).toContain('半张角 α 列出');
});

const shellSharedWithEnglish: Record<string, string[]> = {
  es: ['errorPct'], de: ['editorLoadCase'], hu: ['editorLoadCase'], fr: ['verdict', 'verdictHeading', 'validationHeading'],
  tr: ['viewer'], nl: ['viewer', 'editorLoadCase'], id: ['viewer', 'editorLoadCase'], pl: ['viewer'],
};

it.each(PUBLIC_LOCALES.filter(locale => locale !== 'en'))('%s renders the shell benchmark page and card in its own language', locale => {
  const page = shellStrings(locale);
  expect(page).toBe(shell[locale as keyof typeof shell]);
  const read = (dictionary: object) => Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(dictionary))
    .map(([key, descriptor]) => [key, descriptor.get ? descriptor.get.call(dictionary) : descriptor.value]));
  const english = read(shell.en), own = read(page);
  const same = Object.keys(english).filter(key => typeof english[key] === 'string' && /\p{L}{4}/u.test(english[key]) && own[key] === english[key]);
  expect(same).toEqual(shellSharedWithEnglish[locale] ?? []);
  const experiment = EXPERIMENTS.find(e => e.paperId === 'shell-obstacle-course')!;
  const original = publicI18n.locale;
  try {
    setLocale('en');
    const englishCard = [cardTitle(experiment), cardHook(experiment)];
    setLocale(locale);
    expect(cardTitle(experiment)).not.toBe(englishCard[0]);
    expect(cardHook(experiment)).not.toBe(englishCard[1]);
  } finally {
    setLocale(original);
  }
});
