import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Waar constructieregels breken: 19 open artikelen, Lean-bewijzen en 149 aardbevingsregistraties",
  "excerpt": "Met 1,3 % minder staal, herverdeeld langs een Legendre-omhullende, zakt het aandeel bezwijkingen in de bovenste helft van een 8-laags raamwerk van 73,2 % naar 3,4 %. Meer wrijving verlaagt een standaardgrens voor een stenen pijler. 19 open artikelen: waar constructieregels breken. Geen ontwerptool.",
  "blocks": [
    {
      "k": "p",
      "t": "Neem een geïdealiseerd momentvast stalen raamwerk van 8 verdiepingen, gedimensioneerd met het krachtenprofiel van de equivalente laterale kracht uit ASCE 7-22, en schud het tot bezwijken met 149 geregistreerde grondbewegingen. Met modale demping is de bovenste verdieping maatgevend voor het bezwijken bij 108 van de 149 registraties. Herverdeel nu de ontwerpdwarskracht langs een Legendre-omhullende, en je komt uit op 1,3 % minder staal. Het aandeel bezwijkingen dat zich in de bovenste helft concentreert, daalt van 73,2 % naar 3,4 %, en de bezwijkintensiteit stijgt met 24,4 %: er is sterkere grondbeweging nodig om het raamwerk te laten bezwijken."
    },
    {
      "k": "p",
      "t": "Neem een pijler van twee droog gestapelde stenen blokken en verhoog de wrijving ertussen. Meer wrijving kan de pijler alleen sterker maken. Toch daalt de gangbare convexe ondergrens voor zijn bezwijkbelasting met minstens 0,3685, precies waar de wrijvingscoëfficiënt 1/√2 bereikt."
    },
    {
      "k": "p",
      "t": "Zet twee identieke gebouwen naast elkaar, beide met een periode van 1,0 s. Volgens de lineaire theorie bewegen ze in de pas en raken ze elkaar nooit. Houd het ene elastisch, ontwerp het andere voor een sterktereductiefactor van 6 zodat het vloeit, en de combinatie volgens de vierkantswortel uit de som van de kwadraten (SRSS) waarmee de afstand tussen gebouwen wordt bepaald, wordt afhankelijk van het hysteresemodel bij 55,7 % tot 63,1 % van 149 geregistreerde grondbewegingen overschreden."
    },
    {
      "k": "p",
      "t": "Dit komt uit versie v8.3.0 van ons onderzoek in de constructiemechanica, gepubliceerd op 5 december: 19 open artikelen van Federico Carrone, Bautista Chesta en Diego Kingston (FIUBA en Stabileo), onder CC BY 4.0, met 18 Lean 4-bibliotheken die bouwen met nul sorry (62 618 regels, 1 603 bewezen declaraties) en, alleen al in de hoofdreeks van artikel 04, 99 028 niet-lineaire aardbevingsproeven op 149 geregistreerde accelerogrammen. Tien artikelen zijn toegepaste wiskunde en formele verificatie (spoor 1); negen zijn constructieleer, aardbevingstechniek en geotechniek (spoor 2). De verdeling is bewust. Een simulatie alleen kun je afdoen als de gevallen die toevallig zijn doorgerekend, en een stelling alleen als een geïdealiseerd model. Samen zegt de stelling waar een regel moet falen en met hoeveel, en zeggen de geregistreerde grondbewegingen hoe vaak dat gebeurt."
    },
    {
      "k": "p",
      "t": "Op Zenodo staan 20 records, één per artikel plus het volledige archief, allemaal vrij toegankelijk. Zenodo bevat de volledige openbare momentopname, en de repository van Stabileo op GitHub host een spiegel van de versie zonder de besloten interne bestanden."
    },
    {
      "k": "note",
      "t": "Onderzoek, geen ontwerptool. Dit zijn voorpublicaties: geen ervan heeft al de beoordeling door vakgenoten van een tijdschrift doorlopen, en de hieronder genoemde tijdschriften zijn beoogd, niet geaccepteerd. Niets hierin verandert hoe Stabileo een ontwerpresultaat berekent."
    },
    {
      "k": "h",
      "t": "Minder staal, geen bezwijken van de bovenste verdieping, en een fout in OpenSees"
    },
    {
      "k": "p",
      "t": "Geïdealiseerde vlakke kale momentvaste stalen raamwerken die zijn gedimensioneerd met het krachtenprofiel van de equivalente laterale kracht uit ASCE 7-22, hebben de neiging in hun bovenste verdiepingen te bezwijken. In het archetype van 8 verdiepingen met modale demping concentreert 73,2 % van de bezwijkingen zich in de bovenste helft, en is de bovenste verdieping alleen al maatgevend bij 108 van de 149 registraties. Artikel 04 verklaart waarom, met een stuk klassieke wiskunde."
    },
    {
      "k": "p",
      "t": "Modelleer het raamwerk als een afschuifcontinuüm waarvan de stijfheid parabolisch afneemt met de hoogte, en de trillingsvormen blijken oneven Legendre-polynomen te zijn. Naar het dak toe hebben de tweede en derde trillingsvorm 4 en 8 keer de hefboom op de verdiepingsdwarskracht van de eerste. Dat levert een vergroting in gesloten vorm voor de bovenste verdiepingen op, en een omhullende om ze op te dimensioneren. In het raamwerk van 8 verdiepingen met modale demping verlaagt het herverdelen van de dwarskracht volgens die omhullende de concentratie van bezwijken in de bovenste helft van 73,2 % naar 3,4 %, met 1,3 % minder staal en een 24,4 % hogere bezwijkintensiteit."
    },
    {
      "k": "img",
      "base": "blog/papers-legendre-collapse",
      "w": 1600,
      "h": 494,
      "alt": "Figuur in drie delen uit artikel 04: Legendre-trillingsvormen die aan het dak oplopen tot 4 en 8 keer de hefboom van de eerste trillingsvorm, een staafdiagram waarin het bezwijken op verdieping 8 daalt van 108 van 149 naar nul, en capaciteitswinst voor raamwerken van 4 tot 20 verdiepingen.",
      "caption": "Artikel 04. (a) Hefboom van de oneven Legendre-vormen aan het dak: trillingsvormen 2 en 3 bereiken aan het dak 4× en 8× de hefboom op de verdiepingsdwarskracht van de eerste trillingsvorm. (b) Maatgevende bezwijkverdieping in het raamwerk van 8 verdiepingen met modale demping, 149 registraties: het profiel uit ASCE 7-22 legt er 108 op verdieping 8; beide Legendre-omhullenden, die met 1,3 % minder staal en een die staal toevoegt, leggen er geen. (c) Capaciteitswinst van 4 tot 20 verdiepingen, met betrouwbaarheidsintervallen van 95 %."
    },
    {
      "k": "quote",
      "t": "Het staal hoefde niet meer te worden. Het moest naar een andere plek."
    },
    {
      "k": "p",
      "t": "De omhullende voor de bovenste verdiepingen elimineert maatgevend bezwijken van de bovenste verdieping (0 van 149) van 8 tot 20 verdiepingen. Ze presteert duidelijk beter dan de verdeling van Chao–Goel–Lee bij 8 en 12 verdiepingen; bij 20 verdiepingen is de vergelijking onbeslist. En dit zijn onderzoeksmodellen, geen ontwerpen: de archetypen laten de minimale dwarskracht aan de voet uit ASCE 7-22 weg, en elk archetype van 20 verdiepingen overschrijdt de grenswaarde van de stabiliteitscoëfficiënt."
    },
    {
      "k": "p",
      "t": "Die incrementele dynamische analyses draaien op de eigen niet-lineaire dynamische solver van Stabileo, met bandfactorisatie en Woodbury-bijwerkingen, dus werd die getoetst aan een onafhankelijke solver, OpenSeesPy 3.8.0. Hij kwam overeen in 47 van 48 referentiegevallen. Een afwijking in een verificatiesuite betekent meestal een fout in de code die wordt geverifieerd. Deze niet: ze bleek terug te gaan op OpenSees zelf. IMKBilin::revertToLastCommit() herstelt zijn tangentstijfheid niet, en de maximale relatieve verdiepingsverplaatsing (drift ratio) van de vierde verdieping van een controleraamwerk springt van 7,72 % naar 10,03 %. We hebben het beschreven in een foutrapport voor OpenSees."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Foutrapport over IMKBilin in OpenSees 3.8.0",
      "t": "De fout, hoe je hem reproduceert en de A/B-raamwerken die hem blootleggen:"
    },
    {
      "k": "p",
      "t": "Artikel 03 stelt een limiet ter discussie die raamwerkmodellen als vanzelfsprekend aannemen: de starre basis. Onder excitatie met begrensde energie is het star laten worden van de basis een singuliere limiet. De energie die nodig is om een verplaatsing te bereiken springt met minstens een massaverhouding, en het voorspelde bezwijkmechanisme kan omkeren."
    },
    {
      "k": "h",
      "t": "Het eerste vloeien zet de bezwijkklok in gang"
    },
    {
      "k": "p",
      "t": "De zwaartekracht maakt een raamwerk zwakker naarmate het verder overhelt: het P-Δ-effect. Artikel 01 brengt het probleem terug tot één elastoplastische oscillator die door de zwaartekracht wordt gedestabiliseerd, en stoot die aan met zwakke witte ruis. Elke uitwijking voorbij het vloeien laat een plastische verschuiving achter waaraan de zwaartekracht vasthoudt, zodat het evenwicht verschuift en de volgende uitwijking verder naar buiten begint: een ratel. Het artikel bewijst dat, zolang de versteviging onder de stijfheidsverhouding van de zwaartekracht blijft (α < θ), de gemiddelde tijden tot het eerste vloeien, tot het binnengaan van het instabiliteitsbekken en tot het bereiken van de bezwijkverplaatsing één Freidlin–Wentzell-exponent delen, S = c(1 − θ)·Fy·qy."
    },
    {
      "k": "quote",
      "t": "Op de exponentiële schaal die zeldzame gebeurtenissen beheerst, kost het eerste vloeien evenveel als bezwijken."
    },
    {
      "k": "p",
      "t": "Elk deterministisch pad naar bezwijken kost strikt meer, minstens vijf keer zoveel bij θ = 0,2 zonder versteviging. En wanneer de kinematische versteviging de stijfheidsverhouding van de zwaartekracht bereikt, springt de snelheidsfunctie: een faseovergang, met een eigen schaling."
    },
    {
      "k": "img",
      "base": "blog/papers-first-yield-ratchet",
      "w": 1600,
      "h": 719,
      "alt": "Figuur in twee delen uit artikel 01: een bilineair P-Δ-kracht-verplaatsingsdiagram dat na het vloeien verzwakt, en een tijdsverloop waarin verplaatsing en plastisch geheugen trapsgewijs stijgen van het eerste vloeien tot bezwijken.",
      "caption": "Artikel 01. (a) Bilineaire P-Δ-hysterese: voorbij het vloeien neemt de terugstelkracht af richting het op hol slaan door de zwaartekracht, en elke plastische uitwijking verschuift de elastische tak en zijn evenwicht. (b) Een voorbeeldtraject onder zwakke ruis: eerste vloeien, binnengaan van het instabiliteitsbekken en bezwijken, waarbij het plastische geheugen trapsgewijs omhoog ratelt."
    },
    {
      "k": "p",
      "t": "Hetzelfde artikel toont aan dat bij dubbele raamwerken van twee verdiepingen één herverdelingsgetal beslist welk van twee bezwijkmechanismen optreedt. Artikel 09 maakt van exponenten kansen: een niet-asymptotische grens voor de bezwijkkans boven een deterministische energiebarrière, opgebouwd uit de Gaussische maten van Mathlib."
    },
    {
      "k": "p",
      "t": "Artikel 14 gaat over een andere zeldzame gebeurtenis: een ligger op oplegblokken met willekeurige tussenruimten. Hij knikt onder een belasting die wordt bepaald door zijn ene langste tussenruimte, zodra elke tussenruimte is gecorrigeerd voor de flexibiliteit van zijn buren. Het bewijs loopt via symplectische 4×4-overdrachtsmatrices en een matrix-Riccati-recursie, en de gecentreerde kniklengte volgt een Gumbel-extreemwaardeverdeling die met die flexibiliteit is verschoven."
    },
    {
      "k": "h",
      "t": "Wanneer “conservatief” de verkeerde kant op gaat: wrijving, grond, schommelen en isolatoren"
    },
    {
      "k": "p",
      "t": "Terug naar de stenen pijler. De artikelen 10 en 11 bestuderen niet-geassocieerde grenstoestandsanalyse met wrijving, het soort dat maatgevend is voor droog gestapeld metselwerk, grond en gesteente. Bij de pijler van twee blokken daalt de gangbare convexe ondergrens met minstens 0,3685 precies waar de wrijving 1/√2 bereikt, hoewel meer wrijving de pijler alleen sterker kan maken. De oorzaak is een onbelast contact dat kosteloos gesplitst glijden toelaat. Een lokale tekenvoorwaarde neemt het weg, en exacte rationale certificaten leveren sluitende ondergrenzen van begin tot eind."
    },
    {
      "k": "img",
      "base": "blog/papers-friction-pier",
      "w": 1600,
      "h": 826,
      "alt": "Figuur in twee delen uit artikel 10: een pijler van twee stenen blokken onder een horizontale belasting, en een grafiek van de bezwijkbelasting tegen de wrijving waarin de gangbare ondergrens abrupt daalt bij een wrijvingscoëfficiënt van 1/√2.",
      "caption": "Artikel 10. (a) De gesteunde pijler van twee blokken. (b) Bezwijkbelastingsfactor tegen de wrijving: de herstelde grens volgt de exacte waarde, de convexe basisgrens daalt discontinu bij μ = 1/√2, en de geassocieerde grens schiet door tot in een onveilige zone. Groene punten zijn exacte rationale certificaten, gecontroleerd in Lean."
    },
    {
      "k": "p",
      "t": "Voor grond en gesteente blijkt de reductie van Davis uit 1968 onveilig over een heel bereik van dilatantiehoeken. Op een reproduceerbare blokopstelling overschat ze de werkelijke bezwijkbelasting bij twee daarvan met 9,1 % en 16,24 %, terwijl geassocieerde plasticiteit haar met 24,3 % overschat."
    },
    {
      "k": "quote",
      "t": "“Conservatief” is een bewering met een geldigheidsbereik. Deze artikelen vinden waar dat bereik ophoudt."
    },
    {
      "k": "p",
      "t": "De artikelen 06 en 07 vragen naar de kleinste energie van de grondbeweging, gemeten als Arias-intensiteit, die een slank schommelend blok doet omvallen of een wrijvingsslingerisolator tot een gegeven verplaatsing drijft, over alle mogelijke excitaties. Voor het blok is het infimum exact 2 in genormaliseerde eenheden bij een restitutiecoëfficiënt 0 < r ≤ 1/2, benaderd door omvallen in eindige tijd, en voor elke r boven 1/2 doet een enkele botsing het beter: een faseovergang."
    },
    {
      "k": "p",
      "t": "Voor de isolator groeit het optimale aantal omkeringen via een oneindige cascade van overgangen van de eerste orde naarmate de wrijving afneemt. Monotoon duwen is optimaal boven μ = 0,37315…, en naarmate de genormaliseerde wrijving naar nul gaat, nadert het minimum 16μ/π, het dubbele van de equivalent-lineaire voorspelling (Den Hartog). Artikel 05 formuleert de algemene wet: in de limiet van zwakke dissipatie schat equivalente linearisatie de voor bezwijken benodigde energie verkeerd in met een exacte factor 2/(α + 1) voor dempers met snelheidsexponent α. Ze is conservatief voor Coulomb-wrijving en sublineaire vloeistofdempers, exact alleen voor lineaire viskeuze demping, en niet-conservatief voor superlineaire weerstand."
    },
    {
      "k": "h",
      "t": "Twee gebouwen naast elkaar, en de prijs van een ontbrekende waarschuwing"
    },
    {
      "k": "p",
      "t": "Hier grijpen de twee sporen in elkaar. Artikel 17 vraagt hoe ver twee lineaire oscillatoren onder één responsspectrum ten opzichte van elkaar kunnen bewegen, de vraag achter de bepalingen voor de onderlinge afstand van gebouwen in ASCE 7-22 §12.12.2 en EN 1998-1 §4.4.2.7. Het is een probleem van minimale maat over Radon-maten, exact opgelost. In de limiet van een trage omhullende heeft het een gesloten vorm in twee regimes, met een expliciet punt waar de SRSS-regel wordt overschreden, en het extremum bij gelijke stralen is √2 keer de limietregel van het spectrale verschil."
    },
    {
      "k": "p",
      "t": "Artikel 19 brengt vloeiasymmetrie in hetzelfde paar. Twee identieke lineaire gebouwen botsen nooit, en artikel 17 geeft een veilige zone voor SRSS wanneer ze verschillen; vloeiasymmetrie vernietigt die opheffing. Het artikel bewijst vijf exacte stellingen en controleert ze met vier hysteresemodellen: een universele grens via de speloperator geldt met 0 overschrijdingen in 2 384 paren van registratie en configuratie, en 0 in 1 043 in een tweede studie. Met één gebouw elastisch en het andere ontworpen voor een sterktereductiefactor van 6, beide met een periode van 1,0 s, wordt de SRSS van de bereikte pieken afhankelijk van het model bij 55,7 % tot 63,1 % van de registraties overschreden. De equivalent-lineaire DDC ligt altijd onder SRSS, en 1 341 tijdsverlopen met OpenSeesPy bevestigen de trend."
    },
    {
      "k": "quote",
      "t": "Volgens de lineaire theorie bewegen de tweelingen in de pas. Laat er één vloeien, en de afstandsregel wordt bij de meeste registraties overschreden."
    },
    {
      "k": "p",
      "t": "Artikel 16 berekent de prijs van de waarschuwing zelf: wat het een isolator met beperkte slag kost om de grondbeweging laat te zien. Er is een scherpe slag waaronder de regelinspanning in het ongunstigste geval divergeert als 1/δ. Over het continuüm van pulsen in het artikel is de constante exact v²/4, het dubbele van de waarde voor de twee extreme pulsen. Zonder vooruitzicht en met een slag van 0,25 m toont een exact rationaal certificaat aan dat de kosten minstens 19,80 % hoger liggen dan die van het extreme paar met zuivere traagheid. Op 83 geregistreerde grondbewegingen die buiten het ontwerp zijn gehouden, verlaagt een vooruitzicht van 2 seconden de inspanningsverhouding van ongeveer 8,6 naar ongeveer 1,5; dat laatste getal is numeriek en voorwaardelijk, geen stelling."
    },
    {
      "k": "h",
      "t": "Een computer die het bewijs controleert: netten, vakwerken, kabels en sensoren"
    },
    {
      "k": "p",
      "t": "Artikel 08 vraagt niemand om de eindige-elementensolver te vertrouwen. Een onbetrouwbare solver voor 3D-elasticiteit met kwadratische tetraëders construeert spanningen in evenwicht op Alfeld-onderverdelingen, met elk evenwichtsresidu exact nul over de rationale getallen, en een in Lean 4 bewezen controleprogramma aanvaardt of verwerpt ze. Het rekent tot 50 400 deeltetraëders (245 889 vrijheidsgraden) na in 33,9 s, en op de Fichera-hoek verlaagde adaptieve verfijning de gecertificeerde grens voor de relatieve fout van 51,39 % naar 21,38 %."
    },
    {
      "k": "p",
      "t": "Artikel 12 pakt vakwerken met minimaal gewicht aan zodra Euler-knik wordt meegenomen. De voor de hand liggende kortere weg, de plastische Michell-oplossing herschalen, levert ontwerpen op die tot 39,7 % zwaarder zijn dan gecertificeerd toelaatbare ontwerpen. Globale optimaliteit wordt gecertificeerd met vertakkende Positivstellensatz-bomen, en bij elastische vakwerken ligt het optimum op een ontaarde tak die los staat van het inwendige van de ontwerpruimte."
    },
    {
      "k": "p",
      "t": "Artikel 13 controleert superstabiliteit volgens Connelly van tensegrity’s in exacte rationale rekenkunde, met grenzen voor het terugspringen van een paar kabels dat slap wordt. Artikel 15 vraagt wat trillingsmetingen kunnen certificeren. Bij een elastisch-volkomen plastisch afschuifgebouw legt een volledige set eigenfrequenties de plastische bezwijkbelasting niet vast, en het artikel begrenst die dubbelzinnigheid exact. Volledige modale gegevens gemeten op de eerste en de bovenste verdieping leggen wel elke stijfheids- en massaverhouding vast op een schaalfactor na, zonder voorkennis van de massa’s. Aaneengesloten reeksen sensoren aan de voet of op het dak hebben exacte drempels, uitgedrukt in het aantal geïnstrumenteerde verdiepingen, waarbij het reconstrueren van de stijfheden omslaat van mogelijk naar onmogelijk, bij bekende massa’s: de geïnstrumenteerde massa’s en de totale massa boven de reeks voor een reeks aan de voet, de geïnstrumenteerde dakmassa’s voor een reeks op het dak. Met twee gemeten trillingsvormen en bekende massa’s kan de bezwijkbelasting onder een vermelde voorwaarde worden gecertificeerd, ook wanneer de stijfheden van de bovenste verdiepingen niet te achterhalen zijn. Verschillende gevallen worden beslist met Krawczyk-intervalbewijzen tot op 55 cijfers."
    },
    {
      "k": "p",
      "t": "Artikel 02 vraagt wanneer de dynamische star-plastische limiet in een gedempte afschuifstaaf verwisselbaar is met energieminimalisatie. Het vindt een trikritisch punt nabij α = 0,3873 en een stralingskloof die de verwisselbaarheid verbreekt, bewezen voor een gereduceerd stationair contactmodel; het overeenkomstige resultaat voor de partiële differentiaalvergelijking van het continuüm is nog open. Artikel 18, over energetische ondergrenzen voor biaxiaal vloeien en torsie van vloerschijven, is een vroege werkversie: het heeft onze interne blinde audit nog niet doorlopen, en de resultaten moeten als concept worden gelezen."
    },
    {
      "k": "h",
      "t": "Twee sporen in één oogopslag"
    },
    {
      "k": "p",
      "t": "Spoor 1 formuleert stellingen en bewijst ze, met de gereedschappen van de toegepaste analyse: grote afwijkingen, minimaxregeling, dualiteit van Radon-maten, symplectische overdrachtsmatrices en inverse spectraaltheorie. Geselecteerde eindigdimensionale uitspraken, vastgelegd in de Lean-bibliotheek van elk artikel (algebra, matrices, energieongelijkheden en rationale getuigen), worden opnieuw bewezen in Lean 4, zodat de computer daarvan elke stap controleert. Getallen zonder gesloten vorm worden ingesloten met intervalrekenkunde met gerichte afronding, of exact berekend in rationale rekenkunde. De meeste zijn geschreven voor SIAM-tijdschriften (SIAP, SICON), JMPS, CMAME en Structural and Multidisciplinary Optimization."
    },
    {
      "k": "p",
      "t": "Spoor 2 vertrekt van een constructie en een regel die ingenieurs gebruiken. De modellen zijn niet-lineair: plastische scharnieren, contact, droge wrijving, schommelen, niet-geassocieerd vloeien. De grondbewegingen zijn geregistreerd, niet synthetisch: de artikelen 04 en 19 gebruiken 149 registraties van 21 aardbevingen tussen 1999 en 2023, en beide worden getoetst aan OpenSeesPy 3.8.0, terwijl de artikelen 10 en 11 steunen op exacte rationale certificaten en bezwijkgetuigen. De geteste regels worden artikel voor artikel benoemd (ASCE 7-22, Eurocode 8, SRSS, de DDC van Kasai, equivalente linearisatie, de reductie van Davis), en wanneer er een faalt, zegt het artikel waar en met hoeveel. De meeste zijn geschreven voor Earthquake Engineering and Structural Dynamics (EESD), het International Journal of Solids and Structures, Computers and Geotechnics en Engineering Structures."
    },
    {
      "k": "table",
      "caption": "Versie v8.3.0 in cijfers. Elke Lean-bibliotheek bouwt met nul sorry en gebruikt alleen de standaardaxioma’s propext, Classical.choice en Quot.sound.",
      "head": [
        "Onderdeel",
        "Aantal"
      ],
      "rows": [
        ["Artikelen", "19"],
        ["Zenodo-records (19 artikelen en het volledige archief)", "20"],
        ["Lean 4-bibliotheken", "18"],
        ["Lean-bestanden", "88"],
        ["Bewezen declaraties", "1 603"],
        ["waarvan theorem", "844"],
        ["waarvan lemma", "759"],
        ["Regels Lean", "62 618"],
        ["sorry", "0"],
        ["Geregistreerde accelerogrammen in de artikelen 04 en 19", "149"],
        ["Aardbevingen waarvan die registraties afkomstig zijn", "21"],
        ["Stabileo-proeven uit de hoofdreeks in artikel 04", "99 028"],
        ["Totaal van de campagne in artikel 04, met 54 proeven met verfijnde tijdstap", "99 082"],
        ["Tijdsverlopen met OpenSeesPy 3.8.0 in artikel 19", "1 341"],
        ["Bestanden met hash in het manifest met tijdstempel", "1 244"]
      ]
    },
    {
      "k": "table",
      "caption": "Spoor 1: toegepaste wiskunde, optimale regeling en formele verificatie. Elke DOI is op te vragen via doi.org.",
      "head": [
        "Artikel",
        "Vraag",
        "Beoogd tijdschrift",
        "DOI"
      ],
      "rows": [
        ["01", "Wanneer bezwijkt een elastoplastische oscillator onder zwaartekrachtbelasting bij zwakke willekeurige excitatie?", "JMPS / SIAP", "10.5281/zenodo.24876304"],
        ["02", "Is het minimaliseren van de excitatie-energie verwisselbaar met de star-plastische limiet in een gedempte afschuifstaaf?", "IJSS / JMPS", "10.5281/zenodo.24876314"],
        ["08", "Kunnen foutgrenzen voor 3D-eindige elementen exact worden gecertificeerd, met een machinaal gecontroleerd controleprogramma?", "CMAME", "10.5281/zenodo.24876344"],
        ["09", "Wat valt er te bewijzen over de bezwijkkans boven een deterministische energiebarrière?", "Structural Safety", "10.5281/zenodo.24876348"],
        ["12", "Is een vakwerk met minimaal gewicht en Euler-knik globaal optimaal, en kan dat worden gecertificeerd?", "SMO", "10.5281/zenodo.24876358"],
        ["13", "Is een tensegrity superstabiel, en hoe ver kan een paar kabels dat slap wordt terugspringen?", "IJSS / JSV", "10.5281/zenodo.24876360"],
        ["14", "Hoe knikt een staaf op willekeurig verdeelde opleggingen?", "SIAP", "10.5281/zenodo.24876362"],
        ["15", "Wat kan een volledig trillingsspectrum certificeren over het statische draagvermogen?", "SIAP", "10.5281/zenodo.24876365"],
        ["16", "Wat kost het een isolator met beperkte slag om de aardbeving niet vooraf te zien?", "SICON", "10.5281/zenodo.24876369"],
        ["17", "Hoe ver kunnen twee lineaire gebouwen onder een gemeenschappelijk responsspectrum ten opzichte van elkaar bewegen?", "SIAP", "10.5281/zenodo.24876375"]
      ]
    },
    {
      "k": "table",
      "caption": "Spoor 2: constructieleer, aardbevingstechniek en geotechniek, en het volledige archief van versie v8.3.0. Elke DOI is op te vragen via doi.org.",
      "head": [
        "Artikel",
        "Vraag",
        "Beoogd tijdschrift",
        "DOI"
      ],
      "rows": [
        ["03", "Is de limiet van elastische naar starre stijfheid regulier wanneer de excitatie-energie begrensd is?", "IJSS / JMPS", "10.5281/zenodo.24876316"],
        ["04", "Kan een omhullende voor de dwarskracht de concentratie van bezwijken in de bovenste verdiepingen van momentvaste stalen raamwerken tegengaan?", "EESD / Engineering Structures", "10.5281/zenodo.24876324"],
        ["05", "Wanneer schat equivalente linearisatie de seismische energie die voor bezwijken nodig is verkeerd in?", "EESD / Earthquake Spectra", "10.5281/zenodo.24876333"],
        ["06", "Wat is de kleinste Arias-intensiteit die een schommelend blok doet omvallen?", "EESD / PRSA", "10.5281/zenodo.24876337"],
        ["07", "Wat is de kleinste Arias-intensiteit die een wrijvingsslingerisolator tot een gegeven verplaatsing drijft?", "EESD / SIAP", "10.5281/zenodo.24876341"],
        ["10", "Waarom daalt een veilige ondergrens voor droog gestapeld metselwerk wanneer de wrijving toeneemt, en hoe wordt dat hersteld?", "IJSS / CMAME", "10.5281/zenodo.24876353"],
        ["11", "Wanneer is de geassocieerde reductie van Davis voor grond en gesteente onveilig?", "Computers and Geotechnics", "10.5281/zenodo.24876355"],
        ["18", "Energetische ondergrenzen voor biaxiaal vloeien en torsie van vloerschijven (werkversie)", "Engineering Structures", "10.5281/zenodo.24876377"],
        ["19", "Doorbreekt vloeiasymmetrie de afstandsregels voor naburige gebouwen?", "EESD", "10.5281/zenodo.24876385"],
        ["Volledig archief", "De complete openbare momentopname: manuscripten en bronnen, Lean-bibliotheken en verificatiescripts", "—", "10.5281/zenodo.24876554"]
      ]
    },
    {
      "k": "h",
      "t": "Wat bewezen is en wat niet"
    },
    {
      "k": "ul",
      "items": [
        "De Lean-bibliotheken controleren geselecteerde, vastgelegde eindigdimensionale uitspraken: algebra, matrices, energieongelijkheden, interval- en rationale getuigen, eindigdimensionale maattheorie. De analytische en stochastische delen, zoals de Freidlin–Wentzell-afschattingen in artikel 01, gemarkeerde Poisson-processen in artikel 14 en zwak-*-compactheid in artikel 16, zijn in de manuscripten met de hand bewezen en als zodanig aangeduid.",
        "De modellen zijn bewust geïdealiseerd: oscillatoren, afschuifketens, archetypische raamwerken, starre blokken. Een grens die voor hen is bewezen, is geen ontwerpwaarde voor een echt gebouw, en niets hiervan vervangt een normtoetsing.",
        "De niet-lineaire dynamische solver van artikel 04 is een onderzoekssolver die is ontwikkeld in pull request #2740; de ontwerpapp voert die analyses niet uit.",
        "Artikel 18 is een werkversie, en de beoogde tijdschriften zijn slechts beoogd."
      ]
    },
    {
      "k": "h",
      "t": "Waar je het leest, controleert en uitvoert"
    },
    {
      "k": "p",
      "t": "Elk artikel heeft een eigen Zenodo-record met het manuscript, een supplement waar dat er is, een archief met artefacten en SHA-256-controlesommen. Het volledige archief is de complete openbare momentopname: de manuscripten en hun bronnen, de Lean-bibliotheken en de verificatiescripts. De repository van Stabileo op GitHub host een spiegel van de versie onder research/papers, zonder de besloten interne bestanden. Op stabileo.com/research hebben de 19 artikelen een eigen sectie, “Eigen onderzoek van Stabileo”, met hun Zenodo-DOI’s en een filter per spoor. Ze staan daar als “Voorgesteld”: geciteerd, en geen ervan is al een uitvoerbare pagina."
    },
    {
      "k": "p",
      "t": "We hebben de manuscripten nog niet op arXiv of een andere preprintserver gezet. Om vast te leggen wanneer ze bestonden, hebben we de versie daarom op Zenodo gepubliceerd en de cryptografische hashes in Bitcoin verankerd. De lijst met DOI’s, ZENODO_DOIS.json, en een manifest dat alle 1 244 gepubliceerde bestanden hasht met SHA-256, hebben een tijdstempel van OpenTimestamps, ingediend bij vier onafhankelijke openbare kalenders. Beide bewijzen zijn nu bevestigd in Bitcoin, in de blokken 978935, 978939 en 978951: iedereen kan controleren dat precies deze bestanden uiterlijk bij die blokken bestond."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "De versie in de repository van Stabileo, met de Lean-bibliotheken en de controleprogramma’s:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/timestamps/README.md",
      "label": "Zo controleer je de tijdstempels",
      "t": "Controleer de bewijzen van OpenTimestamps zelf aan de hand van Bitcoin:"
    },
    {"k": "img", "base": "blog/research", "w": 1600, "h": 1000, "alt": "De pagina van Stabileo Research, “Onderzoek in de constructieleer”, met de opmerking “Onderzoek, geen ontwerptool” en het eerste uitvoerbare onderdeel, het Lee-raamwerk (1968), met zijn krachtenverloop.", "caption": "stabileo.com/research, waar de 19 artikelen een eigen sectie hebben."},
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Hoe Stabileo Research de artikelen controleert die het uitvoert, en zijn eigen tests:"
    }
  ]
};

export default body;
