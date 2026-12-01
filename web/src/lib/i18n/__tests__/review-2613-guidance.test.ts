import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { exampleStrings } from '../../../components/examples/strings';
import { riserHook } from '../../../components/research/gayNeto2014/card';
import { translations as riser } from '../../../components/research/gayNeto2014/strings';
import { translations as strip } from '../../../components/research/feher2026/strings';
import { translations as cqc } from '../../../components/research/cqc1981/strings';
import { STRINGS } from '../../../components/research/i18n';
import { strings as lee } from '../../../components/research/lee1968/i18n';
import { translations as riks } from '../../../components/research/riksCrisfield/article';
import { findPost } from '../../blog';
import { findStandingPage } from '../../blog/pages';
import { CHANGELOG } from '../../changelog';
import { ADVISORIES } from '../../provenance/advisories';
import { readRegistry } from '../../../../scripts/result-changes/registry.mjs';
import { unfinishedProClaims } from '../pro-copy';
import { allDictFor } from '../locales/all';

const registry = readRegistry().changes;

it.each([
  ["docs/releases/v0.4.0.nl.md", "Ze combineerde eindkrachten en eindmomenten uit verschillende belastinggevallen en meldde een"],
  ["docs/releases/v0.4.0.nl.md", "buigend moment van 320,59 kN·m op een ligger met een omhullendepiek van 49,16 kN·m"],
  ["docs/releases/v0.4.0.nl.md", "modale resultaten, spectra of tijdsdomeinanalyses steunden. Genereer seismische en windbelastingen uit de getroffen modale stappen opnieuw en herhaal de afhankelijke analyses."],
  ["docs/releases/v0.4.0.nl.md", "eenassige buiging"],
  ["docs/releases/v0.6.0.nl.md", "Fasen waarin alle vrijheidsgraden zijn vastgezet"],
  ["docs/releases/v0.6.1.nl.md", "Staaftoetsingen vereisen volledige gelijktijdige snedekrachten en momenten. Versie 0.6.1 kon onvolledige gegevens accepteren. Controleer onafhankelijk of herbereken met 0.6.2 of later"],
  ["docs/releases/v0.6.1.it.md", "Le verifiche delle aste richiedono sollecitazioni concomitanti complete in ogni sezione. La 0.6.1 poteva accettare dati incompleti. Verifica in modo indipendente o ricalcola con la 0.6.2 o successiva"],
  ["changelog.d/dutch.md", "Switching the display language preserves numerical results."],
  ["docs/releases/v0.6.2.nl.md", "zonder expliciet verhinderde vrijheidsgraden"],
  ["docs/releases/v0.6.2.nl.md", "hun expliciet verhinderde vrijheidsgraden"],
  ["docs/releases/v0.6.2.nl.md", "Staaftoetsingen vereisen alle vereiste gelijktijdige snedekrachten en momenten per snede en actieve combinatie"],
  ["docs/releases/v0.6.3.nl.md", "uit elke toepasselijke actieve combinatie. Bepaal vervolgens welke combinatie maatgevend is en"],
  ["docs/releases/v0.6.4.nl.md", "uit elke toepasselijke actieve combinatie. Bepaal vervolgens welke combinatie maatgevend is en"],
] as const)('known wrong result: #2613 — document %s preserves %s', (file, expected) => {
  expect(readFileSync(new URL('../../../../../' + file, import.meta.url), 'utf8')).toContain(expected);
});

it.each([
  [exampleStrings.nl["rc-column.p.pu"], "Rekenwaarde normaalkracht Pu"],
  [exampleStrings.nl["rc-column.p.mu"], "Rekenwaarde buigend moment Mu"],
  [exampleStrings.it["earthquake-frame.about"], "smorzamento di Rayleigh calibrato sulle prime due frequenze modali"],
  [exampleStrings.nl["earthquake-frame.about"], "Rayleigh-demping gekalibreerd op de eerste twee eigenfrequenties"],
  [riserHook.nl, "Vergelijk het grootste absolute buigmoment in het vrijhangende deel met het halve plateaumoment waarmee het raakpunt op de bodem wordt geschat."],
  [riser.nl.checkLabels["T1 tip X and Z at t = 0.1 … 1.0 vs reference Figure 1-6 [m, max abs]"], "maximale absolute afwijking van de eindcoördinaten X en Z over tien belastingstappen (m)"],
  [riser.nl.checkLabels["T16 step 3: M(e1) per element vs reference Figure 16-12 data [N·m, max abs over 134 elements]"], "maximale absolute afwijking over 134 elementen"],
  [riser.nl.checkLabels["T16 step 3: V(e2) per element vs reference Figure 16-13 data [N, max abs over 134 elements]"], "maximale absolute afwijking over 134 elementen"],
  [strip.it.strip, "Lamina deformata"],
  [strip.nl.strip, "Vervormde strip"],
  [strip.it.halfShort, 'Prima metà della lunghezza d’arco'],
  [strip.nl.halfShort, 'Eerste helft van de booglengte'],
  [strip.it.half, "carico sulla prima metà della lunghezza d’arco"],
  [strip.it.optimumRow, "massimo, carico sulla prima metà della lunghezza d’arco"],
  [strip.nl.half, "belasting op de eerste helft van de booglengte"],
  [strip.nl.optimumRow, "grenslast, belasting op de eerste helft van de booglengte"],
  [cqc.nl.title, "Dicht bij elkaar liggende eigenfrequenties"],
  [cqc.nl.metaDescription, "Dicht bij elkaar liggende eigenfrequenties"],
  [STRINGS.it.formMethod, "La densità di forza è la forza assiale di trazione divisa per la lunghezza dell’asta."],
  [STRINGS.nl.lengthStrength, "bij gelijke E en Gc verlaagt een grotere ℓ de voorspelde piekspanning"],
  [STRINGS.nl.damageLimitation, "Bij negatieve schade wordt de berekende stijfheid groter dan de onbeschadigde stijfheid."],
  [lee.it.lead, "tracciato oltre il primo punto limite"],
  [lee.nl.paperWhy, "Niet vergeleken: Lee, Manuel & Rossow (1968) was voor ons niet beschikbaar."],
  [lee.nl.provenance, "geeft de last bij het eerste grenspunt tot op 0,01 kN; die wordt vergeleken met onze waarde, geëxtrapoleerd naar elementlengte nul, binnen de helft van die eenheid."],
  [lee.nl.description, "Weergave: 20 elementen."],
  [riks.nl.shallowCase, "het historische ondiepe raamwerk"],
  [CHANGELOG.flatMap(entry => entry.i18n.nl.items).join('\n'), "piekmomenten en momenten op de kwartpunten van elk zijdelings ongeschoord staafsegment"],
  [CHANGELOG.flatMap(entry => entry.i18n.it.items).join('\n'), "calcola la risposta a ciascuna frequenza di eccitazione richiesta"],
  [CHANGELOG.flatMap(entry => entry.i18n.nl.items).join('\n'), "berekent de respons bij elke gevraagde excitatiefrequentie"],
  [ADVISORIES.map(advisory => advisory.title.nl).join('\n'), "de bijdrage van afschuifvervorming aan de helling van de staaf"],
] as const)('known wrong result: #2613 — published label agrees with its engineering quantity', (label, expected) => {
  expect(label).toContain(expected);
});

it.each([
  ["it", "end-to-end-certificates", "i modelli supportati di telai e reticoli"],
  ["it", "bars-or-finite-elements", "Per questi carichi e vincoli il modello a gusci prevede il 17,6%"],
  ["it", "bars-or-finite-elements", "di quello previsto dal modello a gusci"],
  ["it", "stabileo-0-3-0", "Mensola di gusci curvi: m_x nell’elemento adiacente all’incastro"],
  ["it", "safety-advisories", "mantieni l’armatura effettiva e verifica entrambi i segni del momento. A parità di valore assoluto della domanda governa la capacità minore. Per domande diverse governa il maggiore rapporto domanda/capacità. Una disposizione simmetrica è un’opzione di riprogettazione solo se la gabbia sarà costruita così."],
  ["it", "stabileo-0-5-0", "Riparti dal modello 3D originale e risolvi un nuovo ritaglio, oppure risolvi direttamente quel modello originale in 3D."],
  ["it", "when-results-change", "sovrastimava il fattore per la compressione crescente verso l’estremità libera e lo sottostimava per il peso proprio con compressione maggiore presso l’incastro"],
  ["it", "verificacion-flexion-cirsoc-201", "il rapporto minimo è 1,4/fy e l’area minima è As,min = (1,4/fy)·bw·d, con fy in MPa"],
  ["nl", "safety-advisories", "temperatuurverschil van 20 °C over de doorsnedehoogte: eindmoment"],
  ["nl", "safety-advisories", "3D-raamwerk- en schaalmodellen met kinematische koppelingen"],
  ["nl", "safety-advisories", "Gefaseerde en niet-lineaire analyses met kinematische koppelingen"],
  ["nl", "safety-advisories", "controleer de berekende normaalkrachten op druk in kabels die alleen trek kunnen opnemen bij"],
  ["nl", "safety-advisories", "de dwarskrachtweerstand van het lijf werd tot 60 % overschat"],
  ["nl", "page-sap2000-alternative", "raamwerken en vakwerken is Stabileo gratis en open source. Gebruik PRO 3D om vloeren en wanden met hun volledige schaalnet mee te rekenen."],
  ["nl", "the-determinism-boundary", "Statisch evenwicht: ΣR + ΣF_applied = 0"],
  ["nl", "the-determinism-boundary", "ongeacht geometrie, materialen of opleggingen. Bij dynamisch evenwicht tellen ook traagheid en demping mee."],
  ["nl", "the-determinism-boundary", "de garantie zou gelden voor de bewerkingen en invoer die het bewijs omvat. De selectie van resultaten voor een rapport vergt een eigen controle."],
  ["nl", "torsion-bredt-saint-venant", "Bij een dunwandig open profiel draagt elke strip b·t³/3 bij aan J. De nominale piekschuifspanning |T|·t/J is het grootst in de dikste strip."],
  ["nl", "verificacion-flexion-cirsoc-201", "en εt kan dalen. φ blijft 0,90 zolang de doorsnede trekgestuurd is en begint pas in het overgangsgebied te dalen."],
] as const)('known wrong result: #2613 — publication %s preserves %s', (locale, slug, expected) => {
  const page = slug.startsWith('page-') ? findStandingPage('/' + slug.slice(5)) : findPost(slug);
  expect(JSON.stringify(page?.i18n[locale])).toContain(expected);
});

it.each([
  ["it", "course.influence.doc.mb.fig", "Deformata della struttura liberata e ordinate estreme della linea d’influenza. Per una reazione, imponendo +1 nel suo verso positivo, l’ordinata è l’opposto della proiezione dello spostamento sul verso del carico mobile."],
  ["nl", "course.influence.states.env", "Toets voor interactie in dezelfde doorsnede het gelijktijdige paar N en M uit elke combinatie. Een combinatie kan maatgevend zijn zonder een van beide afzonderlijke extremen te leveren."],
  ["nl", "course.dynamics.sdof.engine.how", "Bij één vrijheidsgraad leveren verschillende coëfficiëntenparen dezelfde demping als ze op dezelfde ξ = a₀/(2ω) + a₁ω/2 zijn gekalibreerd."],
  ["it", "course.dynamics.mass.cut.why", "lineare lungo l’asse e cubica in flessione"],
  ["it", "steps.m.so-buckling-phi.help", "non annullano necessariamente il determinante"],
  ["nl", "course.dynamics.sdof.damp.wdLabel", "Gedempte cirkelfrequentie (rad/s)"],
  ["nl", "course.dynamics.mdof.orth.tableCaption", "K_i/M_i = ω_i²"],
  ["nl", "course.dynamics.mdof.mass.guyan.why", "vergelijk de frequenties met die van het volledige consistente massamodel als een eigenvorm door rotaties wordt gedomineerd."],
  ["nl", "course.dynamics.mdof.k.condWhyGuyan", "Ook een lage eigenvorm kan door rotaties worden gedomineerd. Vergelijk de frequenties met die van het volledige consistente massamodel."],
  ["nl", "course.dynamics.mass.guyan.why", "kan ook een lage eigenvorm door rotaties worden gedomineerd. Vergelijk de frequenties met die van het volledige consistente massamodel."],
  ["it", "course.dynamics.mdof.mass.guyan.why", "ma anche un modo basso può essere dominato dalle rotazioni. Confronta le frequenze con quelle del modello a massa consistente completa."],
  ["it", "course.dynamics.mdof.k.condWhyGuyan", "Anche un modo basso può essere dominato dalle rotazioni. Confronta le frequenze con quelle del modello a massa consistente completa."],
  ["it", "course.dynamics.mass.guyan.why", "anche un modo basso può essere dominato dalle rotazioni. Confronta le frequenze con quelle del modello a massa consistente completa."],
  ["it", "course.kinematics.gic.transRigid", "con una variazione uniforme di temperatura il vincolo totale è (u_j − u_i)·n = αΔTL. Solo l’incremento indipendente di spostamento ha proiezione assiale nulla."],
  ["it", "course.plastic.doc.assumptions", "|M| = Mp, poi ruota mantenendo il segno del momento durante la plasticizzazione"],
  ["it", "course.plastic.trace.help", "porta una sezione a |M| = Mp"],
  ["it", "course.plastic.trace.help", "ruota mantenendo il segno del momento plastico finché continua la plasticizzazione"],
  ["it", "course.second-order.opts.help.axial", "N = EA(δ/L − αΔT), dove δ è l’allungamento totale"],
  ["zh", "course.second-order.opts.help.axial", "采用刚性杆件时，与手算相同，杆件保持长度：其杆端位移相互联系，N 由平衡得出"],
  ["it", "course.statics.gh.redundants", "esattamente {g} componenti scalari indipendenti di reazione o di sollecitazione interna"],
  ["nl", "course.kinematics.dm.stiff.threeWhy", "De momentcorrectie bij vrijgave is tegengesteld aan het vrij te geven eindmoment. De helft van die correctie wordt op het vastgehouden andere uiteinde overgedragen"],
  ["nl", "course.statics.vw.why.relDisp", "Bij samenvallende knopen is de hefboomarm nul en is het moment in elke richting nul. Bij verschillende knoopposities geldt: als de krachten langs de verbindingslijn werken"],
  ["nl", "course.statics.fm.terms.bielaRedundant", "en de verlenging onder eenheidslast, L/EA, is de bijdrage van de staaf aan de flexibiliteitscoëfficiënt δᵢᵢ"],
  ["nl", "course.statics.fm.fund.how", "wordt een onbekende X. De selectievolgorde bepaalt de nummering X₁, X₂, …"],
  ["nl", "course.second-order.doc.bk.modes.what", "Voor een door knoopverplaatsingen weergegeven knikvorm geldt K(λᵢ)·φ = 0 met φ ≠ 0. Bij een inwendige knikvorm kunnen alle knoopverplaatsingen nul zijn."],
  ["it", "steel.rows.prop.weakInertia.why", "Per l’instabilità flessionale confronta KL/r per entrambi gli assi: governa il rapporto maggiore."],
  ["it", "steel.e4.gap.torsionalUnbracedLength", "Quando manca una lunghezza torsionale specificata, il motore usa Lz = L, la lunghezza dell’asta."],
  ["it", "steel.workflow.clause.cbState", "nei casi ammessi si può usare Cb = 1. Per sezioni a simmetria singola in doppia curvatura occorre comunque verificare entrambe le ali."],
  ["tr", "c301.d.rupture", "{Fu}·{Ae}·10⁻³ = {Pn}"],
  ["tr", "c301.d.yield", "{Fy}·{Ag}·10⁻³ = {Pn}"],
  ["tr", "c301.f.ltbInelastic", "Mn = min(Cb·[Mp − (Mp − Mr)·(Lb − Lp)/(Lr − Lp)], Mp) = {Mn}"],
  ["tr", "c301.f.ltbElastic", "Mn = min(Mcr, Mp) = {Mn}"],
  ["nl", "steel.b41.c17", "volgens geval 17; de huidige berekening gebruikt de waarde voor dubbel symmetrische profielen en de classificatie blijft voorlopig totdat λp met de werkelijke hc/hp is getoetst)"],
  ["nl", "steel.checker.experimentalBody", "een experimentele toetser met benchmarks en gekoppelde normartikelen waarvoor professionele validatie nog ontbreekt"],
  ["nl", "steel.grades.note.shearModulusDerived", "G = E / (2·(1 + ν))"],
  ["nl", "c301.f.f4Rpc", "§F.4: bij symmetrie van de doorsnede om de buigas geldt Sxt = Sxc = Sx"],
  ["it", "steps.m.crossBeams.converged", "la massima correzione da distribuire è inferiore a 10⁻⁹ volte il maggiore valore assoluto tra i momenti di estremità dopo gli svincoli e le coppie applicate ai nodi liberi"],
  ["it", "steps.m.castigliano.help", "la condizione di spostamento vincolato nullo (∂U/∂Xⱼ = 0)"],
  ["it", "steps.m.castigliano.help", "in una isostatica la stessa derivata rispetto al carico (δ = ∂U/∂P)"],
  ["it", "steps.m.castigliano.whatSecond", "con la derivata dell’energia rispetto al carico e lo spostamento vincolato nullo"],
  ["it", "steps.m.castigliano.whatFirst", "con la derivata dell’energia rispetto al carico"],
  ["it", "steps.m.castigliano.subtitleSecond", "Iperstatica di grado {g}: spostamenti vincolati nulli"],
  ["it", "steps.m.castigliano.subtitleFirst", "Isostatica: derivata rispetto al carico"],
  ["it", "steps.m.castigliano.s3", "Energia di deformazione e spostamenti vincolati nulli"],
  ["it", "steps.m.castigliano.f2", "Energia di deformazione e derivata rispetto al carico"],
  ["nl", "steps.trusses.compat.inext.mechanism", "Het gereduceerde stelsel kon niet worden opgelost. De getoonde oplossing gebruikt axiaal vervormbare staven."],
  ["nl", "steps.trusses.compat.pLeadInext", "Bij axiaal starre raamwerkstaven blijft alleen de rotatie aan elk momentvast uiteinde behouden: p₁ = θ_I − ψ aan I en p₂ = θ_J − ψ aan J. Een staaf met twee scharnieren behoudt, net als een vakwerkstaaf, alleen de axiale verlenging δ."],
] as const)('known wrong result: #2613 — lesson %s preserves %s', (locale, key, expected) => {
  expect(allDictFor(locale)[key]).toContain(expected);
});

it.each([
  ["it", "rc-other-codes-torsion-unchecked", "φ·0.083·λ·√f'c·Acp²/pcp (f'c in MPa, Acp in mm² e pcp in mm, soglia in N·mm). Dividi per 10⁶ per convertirla in kN·m."],
  ["it", "governing-envelope-true-peak", "Il massimo con segno può aumentare"],
  ["it", "snow-companion-basis", "quando la neve è l’azione di accompagnamento si usa il carico lineare separato ricavato dalla pressione su copertura piana"],
  ["nl", "governing-envelope-true-peak", "Het maximum kan stijgen en het minimum met teken kan dalen. De absolute piekwaarde kan stijgen of gelijk blijven."],
  ["nl", "modal-mechanism-refused", "behalve bij zeer lage frequenties: de engine liet positieve eigenwaarden met ω² ≤ 1e-10 rad²/s² weg en de app filterde daarnaast eigenfrequenties onder 1e-3 Hz. Die stabiele eigenvormen blijven nu behouden"],
  ["nl", "seismic-member-mass", "Het onderverdelen van staven door tussenknopen toe te voegen"],
] as const)('known wrong result: #2613 — notice %s preserves %s', (locale, id, expected) => {
  expect(registry.find(change => change.id === id)?.explanation[locale]).toContain(expected);
});

it.each([
  ['nl', 'PRO wordt nog ontwikkeld', true],
  ['it', 'L’ASSISTENTE AI RESTA IN BETA', false],
  ['it', 'PRO È IN BETA', true],
] as const)('known wrong result: #2613 — %s evaluates %s', (locale, text, flagged) => {
  expect(unfinishedProClaims(text, locale, { aboutPro: true })).toEqual(flagged ? [text] : []);
});

it.each(['compatibility-lesson-force-balance', 'gallery-column-tie-spacing', 'compatibility-lesson-moment-balance'] as const)(
  'known wrong result: #2613 — new notice %s ships its Dutch recheck inline', id => {
    const file = new URL('../../provenance/result-changes/' + id + '.json', import.meta.url);
    const notice = JSON.parse(readFileSync(file, 'utf8'));
    expect(notice.title.nl?.trim()).toBeTruthy();
    const action = {
      'compatibility-lesson-force-balance': 'Maak overgenomen rekenbladen opnieuw. Kleine axiale puntlasten',
      'compatibility-lesson-moment-balance': 'Maak overgenomen rekenbladen opnieuw. De evenwichtsnotitie toetst nu de momenten',
      'gallery-column-tie-spacing': 'Controleer de aanzichten en beugelafstanden',
    } as const;
    expect(notice.explanation.nl).toContain(action[id]);
  },
);

it.each(['en', 'es', 'pt', 'de', 'fr', 'hu', 'it', 'tr', 'zh', 'nl'])(
  'known wrong result: #2613 — %s converts tensile forces to kN and caps the nominal buckling moment', locale => {
    const dict = allDictFor(locale);
    expect.soft(dict['c301.d.yield']).toMatch(/\{Fy\}·\{Ag\}(?:\/1000|·10⁻³) = \{Pn\} kN/);
    expect.soft(dict['c301.d.rupture']).toMatch(/\{Fu\}·\{Ae\}(?:\/1000|·10⁻³) = \{Pn\} kN/);
    expect.soft(dict['c301.f.ltbElastic']).toContain('Mn = min(Mcr, Mp) = {Mn}');
    expect(dict['c301.f.ltbInelastic']).toContain('Mn = min(Cb·[Mp − (Mp − Mr)·(Lb − Lp)/(Lr − Lp)], Mp) = {Mn}');
  },
);

it.each([
  ["105", "../advisories/SA-2026-105-restored-planar-moment-edits.md", "Verifieer en voer de bedoelde momenten opnieuw in, en bereken daarna getroffen analyses en ontwerptoetsingen opnieuw."],
  ["106", "../advisories/SA-2026-106-complementary-plate-remesh-arc.md", "Verifieer het net tegen de opgegeven hoek, bouw getroffen netten opnieuw op, en bereken analyse en ontwerptoetsingen opnieuw."],
  ["107", "../advisories/SA-2026-107-plate-remesh-shell-edits.md", "Verifieer en herstel de bedoelde schaaleigenschappen voordat je analyse en ontwerptoetsingen opnieuw uitvoert."],
])('known wrong result: #2613 — both Dutch releases link and explain the recheck for SA-2026-%s', (number, destination, action) => {
  const row = (version: string) => readFileSync(new URL('../../../../../docs/releases/v' + version + '.nl.md', import.meta.url), 'utf8')
    .split('\n').find(line => line.startsWith('| [SA-2026-' + number + ']'));
  for (const version of ['0.6.3', '0.6.4']) {
    expect(row(version)).toContain(`[SA-2026-${number}](${destination})`);
    expect(row(version)).toContain(action);
  }
  expect(row('0.6.4')).toBe(row('0.6.3'));
});

it.each([
  ["en", "axial and transverse", "member line load"],
  ["es", "axial y transversal", "carga lineal"],
  ["pt", "axial e transversal", "carga linear"],
  ["de", "axiale und transversale", "Streckenlast"],
  ["fr", "axiale et transversale", "charge linéique"],
  ["tr", "eksenel ve enine", "çizgisel yük"],
  ["zh", "轴向和横向", "线荷载"],
  ["hu", "tengelyirányú és keresztirányú", "vonalmenti"],
  ["nl", "axiale en dwarse", "lijnlast"],
  ["it", "assiale e trasversale", "carico lineare"],
] as const)('known wrong result: #2613 — %s identifies the planar load components and the pressure used for a companion member load', (locale, components, lineLoad) => {
  const explanation = (id: string) => registry.find(change => change.id === id)!.explanation[locale];
  expect.soft(explanation('cancelling-generated-load-terms')).toContain(components);
  expect.soft(explanation('snow-companion-basis')).toContain(lineLoad);
  expect(explanation('snow-companion-basis')).toContain('p_f');
});

it.each(['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'zh', 'nl', 'it'] as const)(
  'known wrong result: #2613 — %s uses torque magnitude for the strip peak and separates the outer and mean tube stresses',
  locale => {
    const article = findPost('torsion-bredt-saint-venant')!.i18n[locale]!;
    const equations = article.blocks.find(block => block.k === 'ul');
    expect.soft(JSON.stringify(equations)).toContain('τmax ≈ |T|·t / J');
    expect.soft(article.excerpt).toContain('τₒ');
    const quote = article.blocks.find(block => block.k === 'quote');
    const ratio = (1 + (0.5 / 2) ** 2) / (1 + 0.5 / 2);
    const meanRatio = 1 + (0.5 / 2) ** 2;
    const numbers = JSON.stringify(quote).replaceAll(',', '.');
    expect.soft(numbers).toContain(ratio.toFixed(2));
    expect(numbers).toContain(meanRatio.toFixed(4));
  },
);

it.each(['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'zh', 'it', 'nl'] as const)(
  'known wrong result: #2613 — %s identifies the pressure basis in the companion snow notice title',
  locale => {
    expect(registry.find(change => change.id === 'snow-companion-basis')!.title[locale]).toContain('p_f');
  },
);

it.each(['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'zh', 'it', 'nl'] as const)(
  'known wrong result: #2613 — %s relates the unsafe compression distribution to the buckling mode slope',
  locale => {
    const blocks = findPost('stabileo-0-5-0')!.i18n[locale]!.blocks;
    const rows = blocks.flatMap(block => block.k === 'table' ? block.rows : []);
    expect(rows.find(row => row[0] === 'SA-2026-042')?.[2]).toContain('|w′|');
  },
);

it.each(['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'zh', 'it', 'nl'] as const)(
  'known wrong result: #2613 — %s safety advisories page describes SA-2026-042 as the 0.5.0 release notes do',
  locale => {
    const row = (slug: string) => findPost(slug)!.i18n[locale]!.blocks
      .flatMap(block => block.k === 'table' ? block.rows : [])
      .find(r => r[0] === 'SA-2026-042')!;
    const release = row('stabileo-0-5-0')[2];
    const advisory = row('safety-advisories')[1];
    expect(advisory).toBe(release);
    expect(advisory).toMatch(/43\D[\s\S]*37\D/);
  },
);

it.each(['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'zh', 'it', 'nl'] as const)(
  'known wrong result: #2613 — %s gives the conservative Cb for unknown brace positions throughout the release guidance',
  locale => {
    const source = readFileSync(new URL('../../../../../docs/releases/v0.6.1' + (locale === 'en' ? '' : '.' + locale) + '.md', import.meta.url), 'utf8');
    expect.soft(source.split('\n').find(line => line.startsWith('| [SA-2026-064]'))).toContain('Cb = 1');
    for (const slug of ['stabileo-0-6-1', 'safety-advisories']) {
      const rows = findPost(slug)!.i18n[locale]!.blocks.flatMap(block => block.k === 'table' ? block.rows : []);
      expect(rows.find(row => row[0] === 'SA-2026-064')?.join(' ')).toContain('Cb = 1');
    }
  },
);

it.each([
  ['en', 'each applicable active combination'], ['es', 'cada combinación activa aplicable'],
  ['pt', 'cada combinação ativa aplicável'], ['de', 'jede anwendbare aktive Kombination'],
  ['fr', 'chaque combinaison active applicable'], ['hu', 'minden alkalmazható aktív kombináció'],
  ['tr', 'geçerli her etkin birleşim'], ['zh', '每个适用的启用的荷载组合'],
  ['nl', 'elke toepasselijke actieve combinatie'], ['it', 'ogni combinazione attiva applicabile'],
] as const)('known wrong result: #2613 — %s rechecks each concurrent reinforcement demand before selecting the governing case', (locale, scope) => {
  const blocks = findPost('safety-advisories')!.i18n[locale]!.blocks;
  const rows = blocks.flatMap(block => block.k === 'table' ? block.rows : []);
  for (const [version, advisory] of [['0.6.3', '098'], ['0.6.3', '103'], ['0.6.4', '103']]) {
    const suffix = locale === 'en' ? '' : '.' + locale;
    const note = readFileSync(new URL('../../../../../docs/releases/v' + version + suffix + '.md', import.meta.url), 'utf8');
    expect.soft(note.split('\n').find(line => line.startsWith('| [SA-2026-' + advisory + ']'))?.toLocaleLowerCase(locale)).toContain(scope.toLocaleLowerCase(locale));
    expect.soft(rows.find(row => row[0] === 'SA-2026-' + advisory)?.[1].toLocaleLowerCase(locale)).toContain(scope.toLocaleLowerCase(locale));
  }
});

it('the Dutch moment-balance notice keeps the unavailable reference moments and the member-couple jumps', () => {
  const notice = JSON.parse(readFileSync(new URL('../../provenance/result-changes/compatibility-lesson-moment-balance.json', import.meta.url), 'utf8'));
  expect(notice.explanation.nl).toContain('Ontbrekende referentie-eindmomenten worden als niet beschikbaar gemarkeerd.');
  expect(notice.explanation.nl).toContain('Koppels op staven verschijnen als sprongen op de plaats van de belasting.');
});
