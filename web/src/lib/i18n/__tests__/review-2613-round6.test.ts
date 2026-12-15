import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { nl as heyman } from '../../../components/research/heyman1966/strings-nl';
import { translations as riser } from '../../../components/research/gayNeto2014/strings';
import { RESEARCH_DICTIONARIES, STRINGS } from '../../../components/research/i18n';
import { strings as lee } from '../../../components/research/lee1968/i18n';
import { strings as navier } from '../../../components/research/navier1823/strings';
import { strings as macneal } from '../../../components/research/macneal1985/i18n';
import { pastranaLocales } from '../../../components/research/pastrana2026/locales';
import { it as vellaIt } from '../../../components/research/vella2024/strings-it';
import { findPost } from '../../blog';
import { allDictFor } from '../locales/all';
import { findStandingPage } from '../../blog/pages';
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

it('the Dutch Heyman copy names the resultant, not the thrust line, as tangent to the intrados', () => {
  expect(heyman.heyman).toContain('maakt die de resultante, en niet de drukkrachtlijn, rakend aan de buik (intrados).');
});

it('the Dutch riser method limits the strain-energy Hessian to the elastic rod and linearizes friction separately', () => {
  expect(riser.nl.method).toContain('De elastische tangent van de staaf is de Hessiaan van zijn vervormingsenergie. Glijdende Coulomb-wrijving vereist een aparte linearisering.');
  expect(riser.nl.method).not.toContain('elementenergie');
});

it('the Italian Lee provenance gives the reporting precision of Galvão’s first limit load, not the load', () => {
  expect(lee.it.provenance).toContain('riporta il primo carico limite con una precisione di 0,01 kN');
});

it('the Italian and Dutch history mode states one update rule, the shared formula', () => {
  expect(STRINGS.it.hybridModel).toContain('La modalità storia aggiorna il massimo secondo Hₙ = max(Hₙ₋₁, ψₙ⁺), H₀ = 0:');
  expect(STRINGS.nl.hybridModel).toContain('wordt H bij elke stap bijgewerkt volgens Hₙ = max(Hₙ₋₁, ψₙ⁺), H₀ = 0:');
  expect(STRINGS.nl.hybridModel.trim().endsWith('Hij legt geen grenzen aan de knoopschade op.')).toBe(true);
});

it('the Italian and Dutch comparison heading names the published values', () => {
  expect(STRINGS.it.againstPaper).toBe('Rispetto ai valori pubblicati nell’articolo');
  expect(STRINGS.nl.againstPaper).toBe('Tegenover de gepubliceerde waarden van het artikel');
});

it('the German Pastrana fallback notice is the one the published page shows', () => {
  expect(pastranaLocales.de.researchLanguages).toBe(RESEARCH_DICTIONARIES.de.researchLanguages);
});

it('the Dutch Navier control and limitations match the English scope', () => {
  expect(navier.nl.linkCoarse).toBe('MITC4 met zachte oplegging op een net van 2 × 2');
  expect(navier.nl.limitations[1]).toContain('de buigende momenten van het uitgewerkte voorbeeld (pp. 4–5)');
});

it('the Italian and Dutch MacNeal copy withholds the in-plane cases and names the pinched cylinder', () => {
  expect(macneal.it.validationDescription).toContain('Entrambi i motori devono trattenere i due casi nel piano.');
  expect(macneal.nl.validationDescription).toContain('Beide versies moeten de twee gevallen in het vlak achterhouden.');
  expect(macneal.nl['solid-pinched_cylinder_with_diaphragms']).toBe('SHB8 · ingeknepen cilinder');
});

it('the Italian Vella copy writes decimals with a comma', () => {
  const text = JSON.stringify(vellaIt).replace('arXiv:2312.13908v2', '');
  expect(text).not.toMatch(/(?<![\w.])\d+\.\d+(?![\w.])/);
  expect(text).toContain('√3348,04 = 57,862');
  expect(text).toContain('|µ̇| = 2,358 s/m');
});

it('the Spanish and Portuguese reliability pages say the independent assembly verifies the equations only under the end-to-end label', () => {
  const page = findStandingPage('/reliability');
  expect(JSON.stringify(page?.i18n.es)).toContain('verifica las ecuaciones del modelo solo cuando ese resultado muestra');
  expect(JSON.stringify(page?.i18n.pt)).toContain('verifica as equações do modelo somente quando esse resultado mostra');
});

it.each([
  ['en', '43 % high for maximum compression at the tip and 37 % low for maximum compression at the support'],
  ['es', '43 % alto con compresión máxima en la punta y 37 % bajo con compresión máxima en el apoyo'],
  ['pt', '43 % alto com compressão máxima na ponta e 37 % baixo com compressão máxima no apoio'],
] as const)('the %s 0.5.0 post gives both SA-2026-042 cantilever errors with their sign and location', (locale, claim) => {
  expect(JSON.stringify(findPost('stabileo-0-5-0')?.i18n[locale])).toContain(claim);
});

it('every 0.5.0 post edition gives the SA-2026-042 errors as 43 % and then 37 %', () => {
  const post = findPost('stabileo-0-5-0')!;
  for (const [locale, body] of Object.entries(post.i18n)) {
    const text = JSON.stringify(body);
    const row = text.slice(text.indexOf('SA-2026-042'), text.indexOf('SA-2026-042') + 600);
    expect(row, locale).toMatch(/43[\s\u00a0]*%[^]*37[\s\u00a0]*%|%[\s\u00a0]*43[^]*%[\s\u00a0]*37/);
    expect(row, locale).not.toMatch(/68/);
  }
});

it.each([
  ['en', 'The independently calculated torsional-buckling resistance (CIRSOC 301 E.4) is unaffected.'],
  ['es', 'La resistencia al pandeo torsional calculada de forma independiente (CIRSOC 301 E.4) se conserva.'],
  ['pt', 'A resistência à flambagem torcional calculada independentemente (CIRSOC 301 E.4) se mantém.'],
] as const)('the %s SA-2026-007 bullet names the E.4 torsional-buckling resistance without "only"', (locale, sentence) => {
  const text = JSON.stringify(findPost('safety-advisories')?.i18n[locale]);
  expect(text).toContain(sentence);
  expect(text).not.toContain('Only the independently calculated');
});

it('the Italian articles quote the end-to-end status line as the app shows it', () => {
  const label = 'Verificato da capo a capo';
  expect(allDictFor('it')['certificate.e2eCertified'].startsWith(label + ':')).toBe(true);
  for (const slug of ['end-to-end-certificates', 'how-stabileo-checks-its-results']) {
    const text = JSON.stringify(findPost(slug)?.i18n.it);
    expect(text, slug).toContain('“' + label);
    expect(text, slug).not.toMatch(/Verificato end-to-end|Verificato da capo a fondo/);
  }
  expect(JSON.stringify(findStandingPage('/reliability')?.i18n.it)).toContain('“' + label);
});

it('the Italian blog names the 2D cut, the Base mode and the usage-data page as the rest of the Italian copy does', () => {
  expect(JSON.stringify(findPost('same-model-same-numbers')?.i18n.it)).toContain('ricrea il ritaglio 2D dal modello 3D');
  expect(JSON.stringify(findPost('safety-advisories')?.i18n.it)).toContain('I progetti Base riaperti');
  expect(JSON.stringify(findPost('safety-advisories')?.i18n.it)).not.toContain('progetti Basic');
  expect(JSON.stringify(findStandingPage('/terms')?.i18n.it)).toContain('“' + findStandingPage('/usage-data')?.i18n.it?.title + '”');
});

it('the Dutch safety advisories and 0.5.0 post write measured magnitudes with a decimal comma', () => {
  const advisories = JSON.stringify(findPost('safety-advisories')?.i18n.nl);
  for (const value of ['y = 0,0995 m', '4,5697 MPa', '7,9149 MPa', '6,4625 MPa', '11,1934 MPa', 'Av = 0,5·A', 'Cb = 2,55', '−4,599884347090908 kN', '0,9 D + 1,6 H', '1,2 D + 1,6 H', '101,57 kN·m', '78,57', '1,2D + 1,6W', '75,9 tot 424,3', '176,47', 'A = 0,9', '4,34 kN', '5,18 kN']) {
    expect(advisories, value).toContain(value);
  }
  const post = JSON.stringify(findPost('stabileo-0-5-0')?.i18n.nl);
  for (const value of ['2,3 Hz', '13,5 keer', '0,1 rad', '4,6 keer']) expect(post, value).toContain(value);
});

it('the Dutch changelog calls a roller’s directions restrained and the legacy models shell models', () => {
  const text = readFileSync(new URL('../../changelog/index.ts', import.meta.url), 'utf8');
  expect(text).toContain('de verhinderde richtingen van een dubbelzinnige roloplegging');
  expect(text).toContain('Zeven oude modellen met schalen hebben');
  expect(text).not.toMatch(/ingeklemde richtingen|schaalmodellen/);
});

it.each([
  ['de', 'Stäbe ohne Endfreigaben verwenden die konsistente Massenmatrix, Stäbe mit Endfreigaben konzentrierte Massen.'],
  ['hu', 'A végfelszabadítás nélküli rudak konzisztens, a felszabadított végű rudak koncentrált tömeggel szerepelnek.'],
] as const)('the %s mass rule lumps any member with an end release, as the engine does', (locale, rule) => {
  const dict = allDictFor(locale);
  expect(dict['course.dynamics.mdof.eig.engineOther']).toBe(rule);
  expect(dict['course.dynamics.ui.explain.mass']).toContain(rule);
});

it('the Dutch frame-swing refusal says the member rotates without straining and the supports do not move', () => {
  const block = readFileSync(new URL('../engine-text.ts', import.meta.url), 'utf8').split('const frameSwingMechanism')[1].split('\n};')[0];
  const line = block.split('\n').find(l => l.startsWith('  nl: '));
  expect(line).toContain('draaien zonder zelf te vervormen of de opleggingen te verplaatsen.');
});

it('the Italian lumped-mass caption keeps assigned nodal inertia outside the exact condensation case', () => {
  const text = allDictFor('it')['course.dynamics.mass.lumped.why'];
  expect(text).toBe('La condensazione statica delle rotazioni è esatta solo se hanno inerzia nulla nella matrice di massa assemblata. Un’inerzia rotazionale nodale assegnata resta anche con la massa concentrata delle aste.');
});

it('the Turkish lumped and Guyan captions use the file’s word for static condensation', () => {
  for (const key of ['course.dynamics.mass.lumped.why', 'course.dynamics.mass.guyan.why']) {
    expect(allDictFor('tr')[key]).toContain('Dönmelerin statik yoğunlaştırılması');
  }
});

it.each([['it', 'Prova Includi la rigidezza assiale'], ['nl', 'Probeer Axiale stijfheid meenemen']] as const)('the %s mechanism refusal offers the axial-stiffness remedy', (locale, remedy) => {
  expect(allDictFor(locale)['course.kinematics.req.mechanism']).toContain(remedy);
});

it('the Italian no-mechanism trace limits the negative result to the current load pattern', () => {
  expect(allDictFor('it')['course.plastic.trace.noMechanism']).toContain('con questo schema di carico');
});

it('the Italian 2D stiffness-method banner names the front-plane DOFs, as English does', () => {
  expect(allDictFor('it')['dsm.mode2dBanner3dof']).toContain('(ux, uz, θy)');
  expect(allDictFor('en')['dsm.mode2dBanner3dof']).toContain('(ux, uz, θy)');
});

it.each(['de', 'fr', 'hu', 'it', 'nl'])('%s writes the compression and shear resistance factors with decimal commas, like yield and rupture', locale => {
  const dict = allDictFor(locale);
  expect(dict['c301.e.pn']).toContain('φPn = 0,85·Pn');
  expect(dict['c301.g.vn']).toContain('Vn = 0,6·Fy·Aw·Cv = 0,6·');
  expect(dict['c301.g.vn']).toContain('φVn = 0,90·Vn');
});

it('the Italian E.4 gap states when E.4 applies instead of asking for a longer torsional length', () => {
  const text = allDictFor('it')['steel.e4.gap.torsionalUnbracedLength'];
  expect(text).toContain('la E.4 si applica quando la lunghezza efficace torsionale kz·Lz supera la lunghezza efficace flessionale pertinente.');
  expect(text).not.toContain('la condizione da verificare');
});

it('the Italian double-integration and moment-area steps call the upward-positive v a deflection, not a downward displacement', () => {
  const dict = allDictFor('it');
  expect(dict['steps.deformation.signs.beam']).toContain('freccia v positiva verso l’alto');
  for (const key of ['steps.m.doubleIntegration.what', 'steps.m.doubleIntegration.int2', 'steps.m.doubleIntegration.s3', 'steps.m.doubleIntegration.s6', 'steps.m.doubleIntegration.bcV', 'steps.m.momentArea.what', 'steps.m.momentArea.s5', 'steps.m.momentArea.nodesLead', 'steps.m.momentArea.deflection']) {
    expect(dict[key], key).not.toMatch(/abbassament/i);
  }
});

it('the Dutch step refusal names internal constraints and connectors, not boundary conditions', () => {
  expect(allDictFor('nl')['steps.req.constraints']).toBe('Het model heeft koppelingen of connectoren, die deze methode niet dekt.');
});

it('the Dutch steel bracing hint states the flange compressed by each moment sign and the F.1(4) check', () => {
  const hint = allDictFor('nl')['steel.bracing.hint'];
  expect(hint).toContain('Een positief buigend moment drukt de bovenflens, een negatief de onderflens.');
  expect(hint).toContain('beide flenzen volgens F.1(4)');
});

it('the Dutch channel-modulus notice defines cmax from the weak axis and keeps to the channel', async () => {
  const notice = (await import('../../provenance/result-changes/f62-channel-minimum-modulus.json')).default;
  expect(notice.title.nl).toBe('F.6 vermeldt het kleinste weerstandsmoment om de zwakke as van kanaalprofielen');
  expect(notice.explanation.nl).toContain('cmax de grootste loodrechte afstand van de zwakke zwaartepuntsas tot een uiterste vezel');
  expect(notice.explanation.nl).not.toContain('I/H');
});
