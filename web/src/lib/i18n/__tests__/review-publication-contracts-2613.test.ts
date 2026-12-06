import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { translations as feher } from '../../../components/research/feher2026/strings';
import { translations as riser } from '../../../components/research/gayNeto2014/strings';
import { STRINGS } from '../../../components/research/i18n';
import { strings as macneal } from '../../../components/research/macneal1985/i18n';
import { strings as plastic } from '../../../components/research/plastic-collapse/i18n';
import { CHANGELOG } from '../../changelog';
import { findPost } from '../../blog';
import { findStandingPage } from '../../blog/pages';
import italian from '../../provenance/result-change-translations/it.json';
import dutch from '../../provenance/result-change-translations/nl.json';
import { allDictFor } from '../locales/all';

it.each([
  ["nl", "course.dynamics.sdof.dataCaption", "hoekfrequentie (rad/s) van de harmonische kracht, met Ω = 2π f_exc"],
  ["nl", "course.dynamics.sdof.regime.is.critical", "dit is de grens tussen een oscillerende en een niet-oscillerende vrije respons"],
  ["nl", "course.dynamics.mdof.part.why", "neemt sterk deel aan de beweging bij basisexcitatie in die richting"],
  ["nl", "course.dynamics.mass.conv.why", "De engine gebruikt consistente massa voor staven zonder eindvrijgaven en geconcentreerde massa voor staven met eindvrijgaven. De consistente kolom is dus alleen rechtstreeks vergelijkbaar als alle staven consistente massa gebruiken."],
  ["nl", "course.dynamics.ui.mass.tableCaption", "Bij dezelfde onderverdeling gebruikt de engine consistente massa voor staven zonder eindvrijgaven en geconcentreerde massa voor staven met eindvrijgaven."],
  ["it", "course.dynamics.ui.mass.tableCaption", "A parità di suddivisioni il motore usa la massa consistente per le aste senza svincoli e la massa concentrata per le aste con svincoli di estremità."],
  ["it", "course.dynamics.mdof.mass.total", "Massa direzionale rᵀM*r del modello ridotto"],
  ["it", "course.dynamics.mdof.part.caption", "Massa direzionale rᵀM*r del modello ridotto"],
  ["it", "course.dynamics.ui.sdof.toResonance", "Imposta Ω = ω"],
  ["nl", "course.dynamics.ui.sdof.toResonance", "Stel Ω = ω in"],
  ["nl", "course.influence.doc.mb.determinate", "Het vrijmaken van de bijbehorende binding (bij een snedekracht ter plaatse van de snede)"],
  ["nl", "course.influence.doc.mb.indeterminate", "Als de vrijgemaakte binding overtallig is (bij een snedekracht wordt de overeenkomstige binding in de snede vrijgemaakt)"],
  ["nl", "course.plastic.st.elasticLead", "Een momentenveld in evenwicht levert een ondergrens voor λ als de vloeigrens wordt gerespecteerd aan de uiteinden, bij alle inwendige extrema en aan beide zijden van elke discontinuïteit."],
  ["nl", "course.plastic.st.elasticWhy", "De eerste vloeilast uit de bemonsterde doorsneden is een schatting. Een piek tussen de meetpunten kan bij een lagere belasting al vloeien veroorzaken."],
  ["nl", "course.plastic.mech.manyDof", "de getekende richting maximaliseert de arbeid van de belastingen bij een vaste euclidische norm van de kinematische coördinaten"],
  ["nl", "course.plastic.user.ignored.zero", "een scharnier of een vrij uiteinde zonder aangebracht koppel"],
  ["nl", "course.kinematics.gic.switchToRigid", "is de mechanische axiale rek van de raamwerkstaven nul"],
  ["nl", "course.kinematics.dsm.rigid.axial", "De mechanische axiale rek van starre staven is nul"],
  ["it", "course.kinematics.dsm.rigid.axial", "La deformazione assiale meccanica delle aste rigide è nulla"],
  ["it", "course.second-order.doc.bk.compare.why", "rappresenta un numero limitato di modi. Per calcolare con precisione i modi superiori serve una mesh più fine"],
  ["nl", "course.second-order.refuse.rigidSettlement", "Deze onderwijssolver ondersteunt geen opgelegde opleggingszettingen bij axiaal starre staven."],
  ["it", "course.statics.fm.terms.springRedundant", "per una molla traslazionale X è una forza (kN) e −X/k uno spostamento (m). Per una molla rotazionale X è un momento (kN·m) e −X/kθ una rotazione (rad)"],
  ["nl", "course.statics.err.count", "Met minder blijft een stabiele basisconstructie onbepaald, maar ongunstig gekozen vrijmakingen kunnen al een mechanisme vormen"],
  ["nl", "course.statics.vw.why.relDisp", "het evenwicht bepaalt de resulterende oplegkracht en het resulterende moment. Voor afzonderlijke statisch onbepaalde reacties is ook compatibiliteit nodig"],
  ["nl", "course.statics.fm.axial.help", "Stap 9 vermeldt welke referentie wordt gebruikt. Bij axiaal starre raamwerkstaven vervalt hun mechanische axiale rek ook in de referentie. Bij axiaal vervormbare raamwerkstaven neemt de referentie die rek wel mee."],
  ["it", "course.statics.fm.axial.help", "Il Passo 9 indica il riferimento utilizzato. Con aste di telaio assialmente rigide anche il riferimento annulla la deformazione assiale meccanica. Con aste deformabili il riferimento la include."],
  ["nl", "c301.f.cbDefault", "Cb = 1 ("],
  ["nl", "steel.assume.momentGradientIsUnity", "berekening uit de momentenlijn geldt alleen binnen het toepassingsgebied van F.1.1. Bij enkelvoudige symmetrie en dubbele kromming moeten de flenzen afzonderlijk worden getoetst"],
  ["nl", "steel.e4.gap.warpingConstant", "voor deze doorsnede ontbreekt Cw"],
  ["nl", "steel.e4.gap.torsionalUnbracedLength", "wanneer de effectieve torsielengte kz·Lz groter is dan de effectieve buiglengte ky·L"],
  ["nl", "c301.refuse.e5Ratio", "de voor deze hoekprofielverbinding vereiste toets volgens hoofdstuk H is niet geïmplementeerd"],
  ["nl", "steps.trusses.sections.intro", "Snijden de andere twee staafassen elkaar, neem dan momenten om hun snijpunt. Zijn ze evenwijdig, projecteer dan het krachtenevenwicht loodrecht op die assen."],
  ["nl", "steps.trusses.compat.pLeadFrame", "Een raamwerkstaaf zonder eindscharnieren heeft drie eigen coördinaten"],
  ["nl", "steps.trusses.compat.pLeadFrame", "Met één eindscharnier vervalt één eindrotatie. Met twee eindscharnieren blijft alleen δ over, zoals bij een vakwerkstaaf."],
  ["nl", "steps.trusses.compat.aLead", "Pas eerst alle afhankelijke knoopverplaatsingen toe. Projecteer daarna voor elke staaf de relatieve beweging van haar uiteinden."],
  ["nl", "steps.m.cuts.help", "en de momentextrema bepaald uit inwendige stationaire punten, segmentgrenzen en belastingsdiscontinuïteiten"],
  ["it", "steps.trusses.compat.qWhyInext", "Una trave orizzontale lega le traslazioni orizzontali degli estremi: uₓ,I = uₓ,J. Traslazioni verticali e rotazioni possono differire."],
  ["it", "steps.deformation.axialLeftOut", "si omette, per le sole aste di telaio, il contributo Σ∫N(x)n(x)/(EA) dx. Il contributo delle aste reticolari rimane incluso"],
  ["it", "steps.cuts.seg.extreme", "Punto stazionario di M (V(x) = 0). È un estremo se V cambia segno."],
  ["it", "steps.cuts.ml.caption", "e, per R ≠ 0, x̄ è la posizione della risultante. Per R = 0 può restare una coppia e x̄ non è definita"],
  ["it", "steps.cuts.tab.extreme", "Punto stazionario di M (V = 0). È un estremo se V cambia segno."],
  ["it", "steel.assume.notInferable.bracingPoints", "inserisci Lb oppure le posizioni dei controventi per ciascuna ala. Verifica separatamente quale elemento fornisce il ritegno e se è efficace"],
  ["it", "steel.assume.notInferable.effectiveLength", "per ciascun asse vale 1,0 se lasci vuoto il relativo campo"],
  ["nl", "steel.workflow.results.noCertifiable", "Een afzonderlijke grenstoestand kan voldoen. De professionele validatie van het ontwerp staat nog open."],
  ["it", "steel.workflow.results.noCertifiable", "Una singola verifica di stato limite può risultare soddisfatta. La certificazione professionale resta da eseguire."],
  ["it", "material.modal.noAuthority", "La scelta imposta le proprietà del materiale e da sola non avvia una verifica secondo norma."],
  ["it", "c301.refuse.e5Ratio", "la verifica del Capitolo H richiesta per questo collegamento dell’angolare non è implementata"],
] as const)('known wrong result: #2613 — %s %s explains its engineering condition', (locale, key, phrase) => {
  expect(allDictFor(locale)[key]).toContain(phrase);
});

it.each([
  ["v0.6.0.nl.md", "SA-2026-051", "maatgevende snedekrachten en momenten en de daarop gebaseerde staafdimensionering"],
  ["v0.6.0.nl.md", "SA-2026-060", "de maatgevende snedekrachten en momenten en de daarop gebaseerde ontwerpen"],
  ["v0.4.0.nl.md", "CIRSOC 301-staaloordelen (#461)", "dwarskracht evenwijdig aan de flenzen"],
  ["v0.6.0.it.md", "SA-2026-049", "Un vincolo rigido e una molla sullo stesso grado di libertà"],
  ["v0.6.1.nl.md", "SA-2026-068", "controleer de beugeloppervlakte en de beugelafstand op de wapeningstekeningen. Gebruik die waarden om de dwarscapaciteit en alle getroffen torsiegevallen opnieuw te toetsen, ook eerder geslaagde gevallen"],
  ["v0.6.3.nl.md", "SA-2026-044", "Het 3D-certificaat dekt de ondergrens van de bezwijklastfactor. De berekende geschiedenis van de plastische scharnieren is niet gecertificeerd."],
  ["v0.6.4.nl.md", "SA-2026-044", "Het 3D-certificaat dekt de ondergrens van de bezwijklastfactor. De berekende geschiedenis van de plastische scharnieren is niet gecertificeerd."],
  ["v0.6.2.nl.md", "93", "de bedoelde verhinderde vrijheidsgraden"],
  ["v0.6.1.it.md", "SA-2026-068", "la capacità trasversale e tutti i casi di torsione interessati, inclusi quelli che in precedenza risultavano verificati"],
  ["v0.6.0.nl.md", "SA-2026-056", "waaronder verplaatsingen, staafkrachten en oplegreacties"],
  ["v0.6.1.nl.md", "SA-2026-056", "waaronder verplaatsingen, staafkrachten en oplegreacties"],
  ["v0.6.2.nl.md", "SA-2026-056", "waaronder verplaatsingen, staafkrachten en oplegreacties"],
  ["v0.6.3.nl.md", "SA-2026-056", "waaronder verplaatsingen, staafkrachten en oplegreacties"],
  ["v0.6.4.nl.md", "SA-2026-056", "waaronder verplaatsingen, staafkrachten en oplegreacties"],
])('known wrong result: #2613 — %s includes the recheck in its %s entry', (file, entry, phrase) => {
  const markdown = readFileSync(new URL('../../../../../docs/releases/' + file, import.meta.url), 'utf8');
  expect(markdown.split('\n').some(line => line.includes(entry) && line.includes(phrase))).toBe(true);
});

it.each([
  ["nl", "end-to-end-certificates", "Hoe Stabileo ondersteunde raamwerken en vakwerken onafhankelijk opnieuw opbouwt en de verplaatsingen certificeert als de modelgebonden controle slaagt"],
  ["nl", "learn-structural-analysis-step-by-step", "De invloedslijn voor het buigend moment is positief"],
  ["nl", "learn-structural-analysis-step-by-step", "de invloedslijn voor het buigend moment in de doorsnede op 2 m"],
  ["nl", "bars-or-finite-elements", "De resultaten voor de raamwerken en schalen komen uit de rekenkern van Stabileo."],
  ["nl", "safety-advisories", "met gekwadrateerde momentverhoudingen. Bij eenassige buiging met N = 0,5·Np kwam de belasting bij eerste vloeien ongeveer 15 % te hoog uit. Bij tweeassige buiging onderschatte het oude criterium de benutting ten opzichte van de gecorrigeerde 3D-interactieformule."],
  ["nl", "safety-advisories", "inclusief volledige en gedeeltelijke trapeziumbelastingen en geconcentreerde momenten tussen de staafuiteinden."],
  ["nl", "stabileo-0-3-0", "bogen met bijna verticale segmenten (krommen in het horizontale vlak zijn niet getroffen)"],
  ["nl", "page-terms", "De anonieme gebruiksgegevens bevatten nooit de inhoud van je modellen."],
  ["nl", "stabileo-0-5-0", "de absolute piekwaarde kan stijgen of gelijk blijven. Ze steeg met"],
  ["nl", "stabileo-0-5-0", "zolang deze versterkingswaarschuwing actief is, toont Stabileo geen CIRSOC 301-toetsresultaten"],
  ["nl", "torsion-bredt-saint-venant", "Geavanceerd → Doorsnedeanalyse → Torsie"],
  ["nl", "torsion-bredt-saint-venant", "De nominale piekschuifspanning |T|·t/J"],
  ["it", "page-usage-data", "Nome, e-mail o indirizzo IP negli eventi anonimi di utilizzo degli strumenti. Per la comunicazione a Meta del primo salvataggio con consenso pubblicitario, consulta l’informativa sulla privacy."],
  ["it", "stabileo-0-3-0", "e gli elementi MITC9 curvi. Per i carichi di temperatura sulle aste, chi ha usato direttamente il motore o la sua API o ha calcolato il modello nell’app web prima del 7 ottobre 2026 deve ricontrollare le sollecitazioni termiche."],
  ["it", "page-reliability", "per telai e travature reticolari lineari il limite sugli spostamenti vale rispetto al modello solo quando il singolo risultato mostra “Verificato da capo a capo” dopo il riassemblaggio indipendente"],
  ["it", "learn-structural-analysis-step-by-step", "dove c conta gli svincoli indipendenti: una cerniera interna comune a tre estremi d’asta introduce due svincoli di momento indipendenti. Il conteggio è presentato con le cerniere interne scritte per esteso"],
  ["it", "safety-advisories", "Nell’esempio monoassiale con N = 0,5·Np il carico al primo snervamento risultava superiore di circa il 15 %. In flessione biassiale il vecchio criterio sottostimava l’utilizzo rispetto al criterio 3D corretto."],
  ["it", "safety-advisories", "le combinazioni sommavano i contributi fattorizzati senza quel caso e gli inviluppi selezionavano gli estremi da risultati incompleti"],
  ["it", "stabileo-0-5-0", "le combinazioni sommavano i contributi fattorizzati senza quel caso e gli inviluppi selezionavano gli estremi da risultati incompleti"],
  ["it", "safety-advisories", "vincoli allo spostamento laterale"],
  ["it", "torsion-bredt-saint-venant", "Nelle quattro righe Bredt sottostima il picco esterno. Per t/rₘ = 0,50 sovrastima invece la media esatta nello spessore del 6,25 %."],
] as const)('known wrong result: #2613 — %s %s preserves %s', (locale, slug, phrase) => {
  const article = slug.startsWith('page-') ? findStandingPage('/' + slug.slice(5)) : findPost(slug);
  expect(JSON.stringify(article?.i18n[locale])).toContain(phrase);
});

it.each([
  [CHANGELOG.flatMap(entry => entry.i18n.it.items).join(' '), "carichi distribuiti con un intervallo di carico troppo corto"],
  [CHANGELOG.flatMap(entry => entry.i18n.nl.items).join(' '), "Verdeelde belastingen met een te kort belast interval"],
  [JSON.stringify(feher.nl), "Bij Θ = {t}, Δ = {d} veranderde het berekende pad van evenwichtstak. Dit kan op fysische doorslag wijzen."],
  [JSON.stringify(feher.nl), "Met de belasting op de eerste helft van de booglengte bij"],
  [riser.it.checkLabels["T16 step 3: suspended shape vs elastic catenary hung from the computed fairlead [m, max distance]"], "Riser: distanza massima dalla catenaria elastica sospesa al passacavo calcolato (m)"],
  [riser.nl.checkLabels["T16 step 3: suspended shape vs elastic catenary hung from the computed fairlead [m, max distance]"], "Riser: maximale afstand tot de elastische kettinglijn vanaf het berekende ophangpunt (m)"],
  [STRINGS.nl.springsSelectOrdered, "om vgl. (9) te vergelijken met de uitkomsten van beide veerwetten"],
  [macneal.nl.validationDescription, "Voor de zes MITC4-schaalgevallen zijn er referenties. Vier leveren verplaatsingen op en twee resultaten in het vlak worden niet vrijgegeven. De vier berekende waarden worden vergeleken met"],
  [macneal.it.validationDescription, "Tutti e sei i casi di gusci MITC4 hanno riferimenti. Quattro restituiscono spostamenti e due risultati nel piano sono trattenuti. I quattro valori calcolati sono confrontati con"],
  [plastic.nl.checks.equilibrium, "ΣFx en ΣFz binnen 1 × 10⁻⁹ kN, ΣMy binnen 1 × 10⁻⁹ kN·m"],
  [plastic.it.checks.equilibrium, "ΣFx e ΣFz entro 1 × 10⁻⁹ kN, ΣMy entro 1 × 10⁻⁹ kN·m"],
  [dutch["cirsoc301-ltb-top-flange"].explanation, "bovenflens (ongunstig bij neerwaartse belasting)"],
  [dutch["ground-motion-coupled-mass"].explanation, "bevat nu de krachtbijdrage −(M_fr·r_r)·a_g, met a_g de grondversnelling"],
  [dutch["rc-other-codes-torsion-unchecked"].explanation, "Acp²/pcp, met f′c in MPa, Acp in mm² en pcp in mm. Deel het resultaat in N·mm door 10⁶ voor vergelijking met kN·m. Controleer"],
  [dutch["staged-cable-refusal-and-contact-tolerance"].explanation, "Voor gesloten oppervlaktparen wordt de geassembleerde normaalkracht met teken gebruikt. Trek gedeeld door de contactstijfheid mag de openingstolerantie niet overschrijden. Bij actief bevroren contact geldt F/k ≤ −penetratie + contacttolerantie, met F positief bij trek. Extra druk door de multiplicator is toegestaan. Een inconsistente toestand geeft contact_state_invalid."],
  [italian["planar-member-projection-equilibrium"].explanation, "i carichi a direzione globale fissa perpendicolari alla corda corrente"],
  [italian["shell-edge-load-sign"].explanation, "Si inverte il contributo di qn. Nei modelli salvati controlla il suo segno rispetto alla normale uscente"],
  [italian["wind-endpoint-arithmetic"].explanation, "Sono ancora rifiutati gli intervalli di carico che superano un estremo dell’asta oltre quanto spiega l’arrotondamento e quelli sotto il limite di lunghezza"],
  [italian["wind-endpoint-arithmetic"].title, "Gli estremi arrotondati dei carichi da vento sulle aste restano risolvibili"],
  [dutch["staged-cable-refusal-and-contact-tolerance"].title, "gesloten contact wordt gecontroleerd op trek en consistentie met de uiteindelijke penetratie"],
  [JSON.stringify(feher.it), "Con il carico sulla prima metà della lunghezza d’arco in"],
])('known wrong result: #2613 — published guidance includes %s', (value, phrase) => {
  expect(value).toContain(phrase);
});

it.each(['de', 'fr', 'hu', 'it', 'nl'])('known wrong result: #2613 — %s uses decimal commas for each tension resistance factor', locale => {
  for (const prefix of ['steel.tc.calc.', 'c301.d.']) {
    expect(allDictFor(locale)[prefix + 'yield']).toContain('0,90·');
    expect(allDictFor(locale)[prefix + 'rupture']).toContain('0,75·');
  }
});

it.each(['es', 'en', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl'])('known wrong result: #2613 — %s cuts table caption names the V = 0 stationary rows, not only extrema', (locale) => {
  const caption = allDictFor(locale)['steps.cuts.tab.caption'];
  expect(caption).toMatch(/[(（]V = 0[)）]/);
  expect(caption).not.toMatch(/máximos|maxima|minima|maximum|minimum|最大值|maximumain|massimi/i);
});

const trussExtraTerms: Record<string, RegExp> = {
  es: /temperatura, resortes y desplazamientos impuestos/, en: /temperature, spring and prescribed-displacement terms/,
  pt: /temperatura, molas e deslocamentos impostos/, de: /Temperatur, Federn und vorgeschriebenen Verschiebungen/,
  fr: /température, de ressorts et de déplacements imposés/, hu: /hőmérsékleti, rugó- és előírt elmozdulási/,
  tr: /sıcaklık, yay ve öngörülen yer değiştirme/, zh: /温度、弹簧和给定位移/, it: /termici, delle molle e dei cedimenti/,
  nl: /temperatuur, veren en voorgeschreven verplaatsingen/,
};

it.each(Object.keys(trussExtraTerms))('known wrong result: #2613 — %s keeps the truss temperature, spring and settlement terms beside the axial term', (locale) => {
  expect(allDictFor(locale)['steps.deformation.axialTrussAlways']).toMatch(trussExtraTerms[locale]);
});

const jointReactionsFallback: Record<string, RegExp> = {
  es: /si no, empieza por un nudo resoluble/, en: /otherwise it starts at a solvable joint/, pt: /senão, começa por um nó resolúvel/,
  de: /sonst beginnt das Verfahren an einem lösbaren Knoten/, fr: /sinon elle commence par un nœud résoluble/,
  hu: /ha nem, egy megoldható csomópontból indul/, tr: /değilse çözülebilir bir düğümden başlar/, zh: /否则从一个可解的结点开始/,
  it: /altrimenti inizia da un nodo risolvibile/, nl: /Anders begint de methode bij een oplosbare knoop/,
};

it.each(Object.keys(jointReactionsFallback))('known wrong result: #2613 — %s joints method does not promise reactions from global equilibrium in every truss', (locale) => {
  expect(allDictFor(locale)['steps.m.joints.help']).toMatch(jointReactionsFallback[locale]);
});
