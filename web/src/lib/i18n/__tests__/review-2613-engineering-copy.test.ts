import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { findPost } from '../../blog';
import { findStandingPage } from '../../blog/pages';
import { allDictFor } from '../locales/all';
import { readRegistry } from '../../../../scripts/result-changes/registry.mjs';

const notices = readRegistry().changes;

it.each([
  ["nl", "steps.m.displacement.opt.axial.help", "de mechanische axiale rek is nul en de vrije thermische uitzetting blijft behouden"],
  ["nl", "course.kinematics.dsm.rigid.help", "is de mechanische axiale rek nul en de vrije thermische uitzetting blijft behouden"],
  ["nl", "course.kinematics.dm.introRigid", "de mechanische axiale rek is nul en de vrije thermische uitzetting blijft behouden"],
  ["it", "steps.m.displacement.opt.axial.help", "la deformazione assiale meccanica è nulla e si conserva la dilatazione termica libera"],
  ["it", "course.kinematics.gic.switchToRigid", "la deformazione assiale meccanica è nulla e si conserva la dilatazione termica libera"],
  ["it", "course.kinematics.dm.introRigid", "la deformazione assiale meccanica è nulla e si conserva la dilatazione termica libera"],
  ["it", "course.kinematics.dm.s0.imposedRigid", "la deformazione assiale meccanica è nulla e si conserva la dilatazione termica libera"],
  ["it", "course.kinematics.dsm.rigid.help", "la deformazione assiale meccanica è nulla e si conserva la dilatazione termica libera"],
  ["nl", "course.second-order.opts.help.axial", "N = EA(δ/L − αΔT), met δ de totale verlenging"],
  ["nl", "course.second-order.opts.help.axial", "is de mechanische axiale rek nul"],
  ["nl", "course.second-order.doc.intro.elastic", "N = EA(δ/L − αΔT), met δ de totale verlenging"],
  ["nl", "course.second-order.doc.first.nElastic", "N = EA(δ/L − αΔT) (druk negatief)"],
  ["nl", "course.second-order.doc.bk.euler", "Equivalente kniklengte volgens Euler (K = {K})"],
  ["nl", "course.second-order.opts.help.method", "Bij lineaire knik wordt de eerste-orde-normaalkracht eenmaal berekend en met λ geschaald. Bij een P-Δ-iteratie wordt N telkens bijgewerkt."],
  ["nl", "course.second-order.doc.intro.so-buckling-phi", "de eerste kritieke factor λ₁ is de waarde van λ waarbij het aantal knikvormen voor het eerst toeneemt"],
  ["nl", "steps.m.so-buckling-phi.help", "het aantal inwendige eigenvormen van staven met vastgehouden uiteinden, die de determinant niet nul hoeven te maken"],
  ["nl", "course.second-order.refuse.trussCouple", "Breng het koppel alleen in een momentvaste knoop aan als het daar werkelijk aangrijpt. Behoud bij een koppel in het veld het aangrijpingspunt en modelleer de staaf en verbindingen die het door buiging overdragen."],
  ["it", "course.second-order.doc.bk.euler", "Lunghezza equivalente di Eulero (K = {K})"],
  ["it", "steps.m.so-buckling-phi.help", "Ricava la lunghezza equivalente dal carico critico calcolato mediante la formula di Eulero."],
  ["it", "course.second-order.refuse.trussCouple", "Applica la coppia al nodo resistente a momento solo se agisce fisicamente in quel nodo. Se agisce in campata, mantieni il punto di applicazione e modella il percorso di trasmissione per flessione."],
  ["nl", "steps.deformation.axialTrussAlways", "In een vakwerk blijft de mechanische bijdrage van de normaalkrachten behouden. Tel waar van toepassing de bijdragen van temperatuur, veren en voorgeschreven verplaatsingen erbij."],
  ["nl", "steps.deformation.axialTruss", "dus de mechanische staafbijdrage volgt uit de axiale virtuele arbeid. Tel ook temperatuur, veren en voorgeschreven verplaatsingen mee waar van toepassing. Sommeer"],
  ["nl", "steps.trusses.compat.qWhyInext", "Elke raamwerkstaaf met ten minste één momentvast uiteinde legt"],
  ["nl", "steps.m.joints.help", "Waar mogelijk volgen de reacties uit het totaalevenwicht. Anders begint de methode bij een oplosbare knoop en vindt ze de reacties bij de oplegknopen. Ze loopt de knopen door"],
  ["nl", "course.dynamics.mdof.mass.total", "Richtingsmassa rᵀM*r van het gereduceerde model"],
  ["nl", "course.dynamics.mdof.part.caption", "Richtingsmassa rᵀM*r van het gereduceerde model"],
  ["nl", "course.influence.doc.sign.uz", "Bij een neerwaartse last hangt het teken af van het waarnemingspunt en de positie van de last. Een last tussen de opleggingen kan het uiteinde van een overstek optillen."],
  ["it", "course.influence.doc.sign.uz", "Con un carico verso il basso il segno dipende dal punto di osservazione e dalla posizione del carico. Un carico tra gli appoggi può sollevare la punta dello sbalzo."],
  ["nl", "course.plastic.doc.sectionsLead", "één doorsnede waar twee staven samenkomen zonder aangebracht knoopkoppel, bij een knoopkoppel één per staafuiteinde"],
  ["nl", "course.plastic.doc.compareNote", "een piek tussen twee bemonsterde doorsneden kan eerder de vloeigrens bereiken"],
  ["nl", "course.plastic.trace.min", "kleinste Δλ over de bemonsterde doorsneden"],
  ["nl", "course.plastic.trace.help", "Bij ontlasting sluit een plastisch scharnier en krijgt het zijn elastische stijfheid terug. De berekening volgt deze gebeurtenissen tot een mechanisme ontstaat."],
  ["nl", "course.statics.err.unstable", "De gekozen vrijmaking laat een vrije beweging toe. Kies een andere vrijmaking."],
  ["nl", "course.statics.fm.terms.springRedundant", "bij een translatie is X een kracht en de verplaatsing −X/k, bij een rotatie is X een moment en de rotatie −X/kθ"],
  ["nl", "course.statics.fm.s9.rigidOk", "axiaal starre raamwerkstaven, dezelfde aanname"],
  ["nl", "course.statics.fm.s9.rigidBad", "axiaal starre raamwerkstaven, dezelfde aanname"],
  ["nl", "c301.lengthsPerAxis", "Onafgesteunde lengtes per as"],
  ["nl", "steel.workflow.clause.cbState", "waar toegestaan geldt Cb = 1. Bij enkelvoudige symmetrie en dubbele kromming moeten beide flenzen afzonderlijk worden getoetst"],
  ["nl", "steel.rows.why.shapeScope", "Deze toets vereist een lijf en flenzen van een I- of U-profiel. Voor druk in enkele of dubbele hoekprofielen zijn afzonderlijke toetsingen volgens §E.5 en §E.6 beschikbaar."],
  ["nl", "material.modal.noAuthority", "Een staalkwaliteit kiezen bepaalt de materiaaleigenschappen. De normtoetsing voer je afzonderlijk uit."],
  ["zh", "steel.rows.prop.flangeWidth.why", "翼缘宽厚比"],
  ["zh", "steel.rows.prop.flangeThickness.why", "翼缘宽厚比"],
  ["zh", "steel.f62.lambdaLabel", "翼缘宽厚比"],
  ["it", "course.dynamics.mass.conv.why", "Il motore usa la massa consistente per le aste senza svincoli e la massa concentrata per le aste con estremi svincolati."],
  ["it", "course.dynamics.mass.conv.captionExact", "Prima frequenza (Hz), con massa concentrata per le aste svincolate nella colonna del motore, e differenza rispetto"],
  ["it", "course.dynamics.mass.conv.captionRef", "Prima frequenza (Hz), con massa concentrata per le aste svincolate nella colonna del motore, e differenza rispetto"],
  ["it", "steps.trusses.compat.KWhy", "P − P⁰ = k p; p = A q. Q = Qj + Qe. Si risolve K q = Q con K = Aᵀ k A simmetrica."],
  ["it", "steps.m.joints.help", "Quando è possibile ricava prima le reazioni dall’equilibrio globale; altrimenti inizia da un nodo risolvibile e ricava le reazioni ai nodi vincolati. Percorre i nodi"],
  ["it", "steps.m.sections.help", "prende i momenti rispetto al punto in cui le altre due si incontrano oppure, se sono parallele, proietta le forze sulla direzione perpendicolare"],
  ["it", "steps.deformation.axialOff", "si omette solo il lavoro assiale meccanico delle aste di telaio; restano il lavoro assiale delle aste reticolari e gli eventuali contributi di molle, cedimenti e deformazioni termiche"],
  ["it", "steps.m.cuts.help", "gli estremi del momento cercati agli estremi dei tratti, su entrambi i lati delle discontinuità e negli zeri interni del taglio"],
  ["it", "steel.assume.noTests", "Sono disponibili benchmark automatici e test per singoli articoli. Resta da completare la validazione professionale indipendente."],
  ["it", "regulations.problem.experimentalAdapter", "per il ruolo selezionato questo adattatore registra la norma senza eseguire la verifica. I risultati sperimentali degli adattatori operativi richiedono validazione professionale."],
  ["it", "c301.refuse.qNonPositive", "il rapporto adimensionale tra area efficace e area lorda risulta Qa"],
  ["it", "c301.refuse.e6Connector", "bulloni serrati a contatto (E.6.1), oppure saldature o bulloni precaricati (E.6.2)"],
] as const)('known wrong result: #2613 — lesson %s / %s', (locale, key, expected) => {
  expect(allDictFor(locale)[key]).toContain(expected);
});

it.each([
  ["nl", "rc-other-codes-torsion-unchecked", "voor ACI 318 boven de toepasselijke torsiedrempel van 22.7.1.1. Voor massieve niet-voorgespannen staven zonder normaalkracht is die φ·0.083·λ·√f'c·Acp²/pcp, met f′c in MPa, Acp in mm² en pcp in mm. Deel het resultaat in N·mm door 10⁶ voor vergelijking met kN·m. Controleer bij normaalkracht de toepasselijke drempel met die normaalkracht"],
  ["nl", "aluminium-weak-axis-shear", "dwarskracht die buiging om de zwakke as veroorzaakt (bij een rechtopstaand I-profiel: dwarskracht evenwijdig aan de flenzen)"],
  ["nl", "buckling-3d-round-off-compression-refused", "binnen de krachtsonzekerheid uit de afrondfout van zijn verlenging maal EA/L"],
  ["nl", "footing-shear-lambda-s", "De weerstanden van funderingen tegen eenrichtingsdwarskracht en pons bevatten"],
  ["it", "aluminium-weak-axis-shear", "il taglio che provoca flessione attorno all’asse debole"],
  ["it", "buckling-3d-round-off-compression-refused", "entro l’incertezza sullo sforzo normale ottenuta moltiplicando per EA/L l’incertezza sull’allungamento"],
  ["it", "buckling-round-off-member-kg-omitted", "della maggiore tra la scala di allungamento convertita in forza con EA/L e la scala di forza di estremità"],
  ["it", "connectors-shear-and-dofs", "connettori di lunghezza non nulla con rigidezza a taglio senza gradi"],
  ["it", "gallery-slab-hard-walls", "lo spostamento verticale è impedito (w = 0) e si annulla la componente tangenziale dell’inclinazione della normale alla piastra. La rotazione attorno alla normale al bordo nel piano è impedita, mentre è libera la rotazione attorno alla tangente"],
  ["it", "invalid-static-shell-density", "quando la densità era mancante (valore JSON null)"],
  ["it", "plastic-collapse-corrected", "la plastica 3D rifiuta vincoli interni, connettori e molle"],
] as const)('known wrong result: #2613 — notice %s / %s', (locale, id, expected) => {
  expect(notices.find(change => change.id === id)?.explanation[locale]).toContain(expected);
});

it.each([
  ["it", "safety-advisories", "Fuori dal piano X–Z l’orientamento locale dei segmenti quasi verticali poteva essere errato. Nell’esempio nel piano Y–Z la rotazione di 90° scambiava Iy e Iz: nella semicirconferenza di 40 segmenti la freccia"],
  ["it", "safety-advisories", "lungo la direzione di eccitazione hanno lo stesso segno"],
  ["it", "safety-advisories", "il modello 2D è stato mappato nel piano X–Z del solutore 3D, con la rotazione piana mappata sull’asse globale −Y"],
  ["it", "safety-advisories", "A parità di valore assoluto della domanda governa la capacità minore. Per domande diverse governa il maggiore rapporto domanda/capacità."],
  ["nl", "jaie-2026-talk", "D/C voor buiging in het midden van de ligger"],
  ["nl", "bars-or-finite-elements", "Bij plaatbuiging interpoleert MITC4 de dwarsschuifrekken om vergrendeling te voorkomen. De hier getoonde ligger draagt dwarskracht door membraanwerking in zijn vlak. Beoordeel zijn nauwkeurigheid aan de hand van de netverfijning."],
  ["nl", "safety-advisories", "bleef constant, bij de gelijkmatig verdeelde belasting uit dit voorbeeld op het gemiddelde van zijn ware eindwaarden"],
  ["nl", "stabileo-0-3-0", "een moment op een vrije rotatievrijheidsgraad zonder rotatiestijfheid"],
  ["nl", "stabileo-0-3-0", "Herhaalde berekeningen met dezelfde invoer, solverbuild en runtime geven bit voor bit dezelfde getallen"],
  ["nl", "research-tools-and-checking-our-tests", "Mediane doorlooptijd van de samenvoegwachtrij teruggebracht tot twintig minuten"],
  ["nl", "stabileo-0-6-0", "Verifieer elk gebruikt dynamisch resultaat onafhankelijk, inclusief verplaatsingen, staafkrachten en oplegreacties,"],
  ["nl", "torsion-bredt-saint-venant", "Saint-Venant, nominale piek aan de stripoppervlakken: τmax ≈ |T|·t / J"],
  ["nl", "the-determinism-boundary", "Voor herleidbaarheid moet elke gerapporteerde waarde een gecontroleerde verwijzing naar de combinatie, snede en staaf van het solverresultaat behouden. Ook dat resultaat heeft een beperking"],
  ["nl", "the-determinism-boundary", "vereist een gecontroleerde verwijzing naar het solverresultaat: combinatie, snede, element"],
  ["nl", "tiic-2026-second-place", "daarvoor moet elke gerapporteerde waarde een gecontroleerde verwijzing naar de bijbehorende solveruitvoer behouden"],
  ["it", "bars-or-finite-elements", "nei due esempi con L/h = 3 e 2 il modello di Eulero–Bernoulli sottostima la freccia dal 19 al 34%"],
  ["it", "conceptual-side-advanced-tools", "non vede mai perché il solo conteggio è insufficiente"],
  ["it", "page-reliability", "La dimostrazione in Lean del limite per la statica lineare non si estende ai certificati P-Δ, spettrali, armonici o delle storie temporali."],
  ["it", "page-reliability", "con un limite dimostrato in Lean per la statica lineare; i certificati P-Δ, spettrali, armonici e delle storie temporali hanno un altro ambito"],
  ["it", "page-cirsoc", "Per gli articoli coperti dagli esempi svolti INTI-CIRSOC, le verifiche di progetto sono confrontate con quegli esempi"],
  ["it", "page-terms", "Questa impostazione comprende dati d’uso anonimi e, per gli utenti con account, eventi collegati all’account: prima analisi, primo salvataggio, prima esportazione e giorni di attività. I dati anonimi descrivono"],
  ["it", "stabileo-0-5-0", "La stessa struttura espressa in unità equivalenti, rinumerata, invertita o traslata deve dare la stessa risposta dopo la conversione in unità fisiche comuni"],
  ["it", "the-determinism-boundary", "il bilancio delle forze verticali è esatto: ΣRz"],
  ["it", "the-determinism-boundary", "il bilancio delle forze verticali vale prima e dopo (ΣRz"],
  ["it", "when-results-change", "può formare un meccanismo se il collegamento è libero di ruotare e gli altri vincoli non impediscono quella rotazione. In quel caso il solutore"],
  ["it", "stabileo-0-6-1", "controlla area e passo delle staffe nei disegni di armatura e usa questi valori per riverificare la capacità trasversale e tutti i casi di torsione interessati, inclusi quelli che in precedenza risultavano verificati"],
] as const)('known wrong result: #2613 — post %s / %s', (locale, slug, expected) => {
  expect(JSON.stringify((slug.startsWith('page-') ? findStandingPage('/' + slug.slice(5)) : findPost(slug))?.i18n[locale])).toContain(expected);
});

it.each([
  ["docs/releases/v0.6.0.nl.md", "voor contacttractie wordt de trekkende normaalkracht"],
  ["docs/releases/v0.6.0.nl.md", "tellen vastgezette vrijheidsgraden"],
  ["docs/releases/v0.6.0.it.md", "i fallimenti delle analisi per fasi dei cavi"],
  ["docs/releases/v0.6.1.nl.md", "Gelijktijdige toetsingen behouden de maatgevende snedekrachten en momenten"],
  ["docs/releases/v0.6.3.it.md", "la quota comune dei vincoli collegati alla massa partecipante"],
  ["docs/releases/v0.6.3.it.md", "il salto dello sforzo normale interno ai due lati del carico puntuale mobile"],
  ["docs/releases/v0.6.3.it.md", "La tensione tangenziale risultante e la tensione equivalente di von Mises usano"],
  ["docs/releases/v0.6.3.nl.md", "de gemeenschappelijke hoogte van de opleggingen die verbonden zijn met de deelnemende massa"],
  ["docs/releases/v0.6.3.nl.md", "behouden de sprong in de inwendige normaalkracht aan weerszijden van de bewegende puntlast"],
  ["docs/releases/v0.6.4.nl.md", "kwartpuntmomenten van elk zijdelings ongeschoord staafsegment"],
  ["docs/releases/v0.6.0.it.md", "ogni risposta dinamica utilizzata nei modelli misti telaio–guscio vincolati interessati, inclusi spostamenti, sollecitazioni delle aste e reazioni degli appoggi"],
  ["docs/releases/v0.6.1.it.md", "ogni risposta dinamica utilizzata nei modelli misti telaio–guscio vincolati interessati, inclusi spostamenti, sollecitazioni delle aste e reazioni degli appoggi"],
  ["docs/releases/v0.6.2.it.md", "ogni risposta dinamica utilizzata nei modelli misti telaio–guscio vincolati interessati, inclusi spostamenti, sollecitazioni delle aste e reazioni degli appoggi"],
  ["docs/releases/v0.6.3.it.md", "ogni risposta dinamica utilizzata nei modelli misti telaio–guscio vincolati interessati, inclusi spostamenti, sollecitazioni delle aste e reazioni degli appoggi"],
  ["docs/releases/v0.6.4.it.md", "ogni risposta dinamica utilizzata nei modelli misti telaio–guscio vincolati interessati, inclusi spostamenti, sollecitazioni delle aste e reazioni degli appoggi"],
  ["docs/releases/v0.6.1.it.md", "controlla area e passo delle staffe nei disegni di armatura e usa questi valori per riverificare la capacità trasversale e tutti i casi di torsione interessati, inclusi quelli che in precedenza risultavano verificati"],
] as const)('known wrong result: #2613 — document %s / %s', (file, expected) => {
  expect(readFileSync(new URL('../../../../../' + file, import.meta.url), 'utf8')).toContain(expected);
});
