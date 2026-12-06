import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "19 open artikelen: bewezen stellingen en echte aardbevingsregistraties",
  "excerpt": "We hebben 19 artikelen over constructiemechanica gepubliceerd onder CC BY 4.0, met 18 bewijsbibliotheken in Lean 4. Tien zijn toegepaste wiskunde en formele verificatie, negen constructieleer, aardbevingstechniek en geotechniek. Wat elk spoor vond, en wat geen ervan is: een ontwerptool.",
  "blocks": [
    {
      "k": "p",
      "t": "Op 5 december hebben we versie v8.3.0 van ons onderzoek in de constructiemechanica gepubliceerd: 19 manuscripten van Federico Carrone, Bautista Chesta en Diego Kingston (FIUBA en Stabileo), met hun bewijzen, controleprogramma’s en gegevens. Op Zenodo staan 20 records, één per artikel plus het volledige archief, allemaal vrij toegankelijk onder CC BY 4.0. Zenodo bevat de volledige openbare momentopname, en de repository van Stabileo op GitHub host een spiegel van de versie zonder de besloten interne bestanden."
    },
    {
      "k": "note",
      "t": "Onderzoek, geen ontwerptool. Dit zijn voorpublicaties: geen ervan heeft al de beoordeling door vakgenoten van een tijdschrift doorlopen, en de hieronder genoemde tijdschriften zijn beoogd, niet geaccepteerd. Niets hierin verandert hoe Stabileo een ontwerpresultaat berekent."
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
      "k": "h",
      "t": "Twee soorten artikelen"
    },
    {
      "k": "p",
      "t": "De 19 artikelen zijn niet naar onderwerp verdeeld, maar naar wat ze beweren en hoe die bewering wordt gecontroleerd. Tien zijn toegepaste wiskunde: ze vragen wat exact geldt voor een mechanisch model en antwoorden met een stelling, een scherpe constante en, voor geselecteerde eindigdimensionale uitspraken, een bewijs dat de computer controleert. De meeste zijn geschreven voor SIAM-tijdschriften (SIAP, SICON), JMPS, CMAME en Structural and Multidisciplinary Optimization. Negen zijn techniek: ze vragen wat er met raamwerken, isolatoren, metselwerk en grond gebeurt onder geregistreerde aardbevingen of werkelijke belastingen, en waar de regels uit de praktijk tekortschieten. Ze antwoorden met niet-lineaire simulatie onder geregistreerde grondbewegingen, exacte certificaten, een onafhankelijke tweede solver waar die van toepassing is, en de normartikelen zelf. De meeste zijn geschreven voor Earthquake Engineering and Structural Dynamics (EESD), het International Journal of Solids and Structures, Computers and Geotechnics en Engineering Structures."
    },
    {
      "k": "p",
      "t": "Aardbevingen komen in beide sporen voor, en daar draait de verdeling juist om. Artikel 17 bewijst hoe ver twee lineaire gebouwen onder een gemeenschappelijk responsspectrum ten opzichte van elkaar kunnen bewegen; artikel 19 past dezelfde vraag toe op vloeiende gebouwen en 149 geregistreerde grondbewegingen, en vindt waar het lineaire antwoord niet meer opgaat."
    },
    {
      "k": "h",
      "t": "Spoor 1: wat exact geldt"
    },
    {
      "k": "p",
      "t": "Een artikel uit spoor 1 formuleert een stelling en bewijst die. De gereedschappen zijn die van de toegepaste analyse: grote afwijkingen, minimaxregeling, dualiteit van Radon-maten, symplectische overdrachtsmatrices en inverse spectraaltheorie. Geselecteerde eindigdimensionale uitspraken, vastgelegd in de Lean-bibliotheek van elk artikel (algebra, matrices, energieongelijkheden en rationale getuigen), worden opnieuw bewezen in Lean 4, zodat de computer daarvan elke stap controleert. Getallen die niet in gesloten vorm te schrijven zijn, worden ingesloten met intervalrekenkunde met gerichte afronding, of exact berekend in rationale rekenkunde. Elk artikel vermeldt welke uitspraken machinaal zijn gecontroleerd en welke met de hand zijn bewezen."
    },
    {
      "k": "table",
      "caption": "Spoor 1: toegepaste wiskunde, optimale regeling en formele verificatie.",
      "head": [
        "Artikel",
        "Vraag",
        "Beoogd tijdschrift"
      ],
      "rows": [
        ["01", "Wanneer bezwijkt een elastoplastische oscillator onder zwaartekrachtbelasting bij zwakke willekeurige excitatie?", "JMPS / SIAP"],
        ["02", "Is het minimaliseren van de excitatie-energie verwisselbaar met de star-plastische limiet in een gedempte afschuifstaaf?", "IJSS / JMPS"],
        ["08", "Kunnen foutgrenzen voor 3D-eindige elementen exact worden gecertificeerd, met een machinaal gecontroleerd controleprogramma?", "CMAME"],
        ["09", "Wat valt er te bewijzen over de bezwijkkans boven een deterministische energiebarrière?", "Structural Safety"],
        ["12", "Is een vakwerk met minimaal gewicht en Euler-knik globaal optimaal, en kan dat worden gecertificeerd?", "SMO"],
        ["13", "Is een tensegrity superstabiel, en hoe ver kan een paar kabels dat slap wordt terugspringen?", "IJSS / JSV"],
        ["14", "Hoe knikt een staaf op willekeurig verdeelde opleggingen?", "SIAP"],
        ["15", "Wat kan een volledig trillingsspectrum certificeren over het statische draagvermogen?", "SIAP"],
        ["16", "Wat kost het een isolator met beperkte slag om de aardbeving niet vooraf te zien?", "SICON"],
        ["17", "Hoe ver kunnen twee lineaire gebouwen onder een gemeenschappelijk responsspectrum ten opzichte van elkaar bewegen?", "SIAP"]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Artikel 01: in een elastoplastische oscillator die door de zwaartekracht wordt gedestabiliseerd (P-Δ) en door zwakke witte ruis wordt aangestoten, zet het eerste vloeien de bezwijkklok in gang. De gemiddelde tijden tot het eerste vloeien, tot het binnengaan van het instabiliteitsbekken en tot het bereiken van de bezwijkverplaatsing delen één Freidlin–Wentzell-exponent, S = c(1 − θ)·Fy·qy, zolang de versteviging onder de stijfheidsverhouding van de zwaartekracht blijft (α < θ). Elk deterministisch pad naar bezwijken kost strikt meer, minstens vijf keer zoveel bij θ = 0,2 zonder versteviging. Wanneer de kinematische versteviging de stijfheidsverhouding van de zwaartekracht bereikt, springt de snelheidsfunctie: een faseovergang met een eigen schaling. Bij dubbele raamwerken van twee verdiepingen beslist één herverdelingsgetal welk van twee bezwijkmechanismen optreedt.",
        "Artikel 14: een ligger op oplegblokken met willekeurige tussenruimten knikt onder een belasting die wordt bepaald door zijn ene langste tussenruimte, zodra elke tussenruimte is gecorrigeerd voor de flexibiliteit van zijn buren. Het bewijs loopt via symplectische 4×4-overdrachtsmatrices en een matrix-Riccati-recursie, en de gecentreerde kniklengte volgt een Gumbel-extreemwaardeverdeling die met die flexibiliteit is verschoven.",
        "Artikel 15: bij een elastisch-volkomen plastisch afschuifgebouw legt een volledige set eigenfrequenties de plastische bezwijkbelasting niet vast, en het artikel begrenst die dubbelzinnigheid exact. Volledige modale gegevens gemeten op de eerste en de bovenste verdieping leggen wel elke stijfheids- en massaverhouding vast op een schaalfactor na, zonder voorkennis van de massa’s. Aaneengesloten reeksen sensoren aan de voet of op het dak hebben exacte drempels, uitgedrukt in het aantal geïnstrumenteerde verdiepingen, waarbij het reconstrueren van de stijfheden omslaat van mogelijk naar onmogelijk, bij bekende massa’s: de geïnstrumenteerde massa’s en de totale massa boven de reeks voor een reeks aan de voet, de geïnstrumenteerde dakmassa’s voor een reeks op het dak. Met twee gemeten trillingsvormen en bekende massa’s kan de bezwijkbelasting onder een vermelde voorwaarde worden gecertificeerd, ook wanneer de stijfheden van de bovenste verdiepingen niet te achterhalen zijn. Verschillende gevallen worden beslist met Krawczyk-intervalbewijzen tot op 55 cijfers.",
        "Artikel 16: de exacte minimaxprijs van het ontbreken van vooruitzicht bij een isolator met beperkte slag. Wanneer de grondbeweging laat wordt waargenomen, is er een scherpe slag waaronder de regelinspanning in het ongunstigste geval divergeert als 1/δ. Over het continuüm van pulsen in het artikel is de constante exact v²/4, het dubbele van de waarde voor de twee extreme pulsen. Zonder vooruitzicht en met een slag van 0,25 m toont een exact rationaal certificaat aan dat de kosten minstens 19,80 % hoger liggen dan die van het extreme paar met zuivere traagheid. Op 83 geregistreerde grondbewegingen die buiten het ontwerp zijn gehouden, verlaagt een vooruitzicht van 2 seconden de inspanningsverhouding van ongeveer 8,6 naar ongeveer 1,5; dat laatste getal is numeriek en voorwaardelijk.",
        "Artikel 17: de grootste relatieve verplaatsing van twee lineaire oscillatoren onder één responsspectrum is een probleem van minimale maat over Radon-maten, en wordt exact opgelost. In de limiet van een trage omhullende heeft het een gesloten vorm in twee regimes, met een expliciet punt waar de regel van de vierkantswortel uit de som van de kwadraten (SRSS) wordt overschreden, en het extremum bij gelijke stralen is √2 keer de limietregel van het spectrale verschil. De bepalingen voor de onderlinge afstand van gebouwen in ASCE 7-22 §12.12.2 en EN 1998-1 §4.4.2.7 gaan precies over deze vraag.",
        "Artikel 08: gegarandeerde foutgrenzen voor 3D-elasticiteit met kwadratische tetraëders, exact berekend. Een onbetrouwbare solver construeert spanningen in evenwicht op Alfeld-onderverdelingen, met elk evenwichtsresidu exact nul over de rationale getallen; een in Lean 4 bewezen controleprogramma aanvaardt of verwerpt ze. Het rekent tot 50 400 deeltetraëders (245 889 vrijheidsgraden) na in 33,9 s, en op de Fichera-hoek verlaagde adaptieve verfijning de gecertificeerde grens voor de relatieve fout van 51,39 % naar 21,38 %.",
        "Artikel 12: vakwerken met minimaal gewicht zodra Euler-knik wordt meegenomen. Ontwerpen die zijn geschaald vanuit de plastische Michell-oplossing blijken tot 39,7 % zwaarder dan gecertificeerd toelaatbare ontwerpen. Globale optimaliteit wordt gecertificeerd met vertakkende Positivstellensatz-bomen, en bij elastische vakwerken ligt het optimum op een ontaarde tak die los staat van het inwendige van de ontwerpruimte.",
        "Artikelen 02, 09 en 13: wanneer de dynamische star-plastische limiet in een gedempte afschuifstaaf verwisselbaar is met energieminimalisatie, met een trikritisch punt nabij α = 0,3873 en een stralingskloof die de verwisselbaarheid verbreekt, bewezen voor een gereduceerd stationair contactmodel terwijl het overeenkomstige resultaat voor de partiële differentiaalvergelijking van het continuüm nog open is (02); een niet-asymptotische grens voor de bezwijkkans boven een deterministische energiebarrière, opgebouwd uit de Gaussische maten van Mathlib (09); en superstabiliteit volgens Connelly van tensegrity’s, gecontroleerd in exacte rationale rekenkunde, met grenzen voor het terugspringen van een paar kabels dat slap wordt (13)."
      ]
    },
    {
      "k": "h",
      "t": "Spoor 2: wat er onder echte aardbevingen gebeurt"
    },
    {
      "k": "p",
      "t": "Een artikel uit spoor 2 vertrekt van een constructie en een regel die ingenieurs gebruiken. De modellen zijn niet-lineair: plastische scharnieren, contact, droge wrijving, schommelen, niet-geassocieerd vloeien. De grondbewegingen zijn geregistreerd, niet synthetisch: de artikelen 04 en 19 gebruiken 149 registraties van 21 aardbevingen tussen 1999 en 2023. De artikelen 04 en 19 worden getoetst aan een onafhankelijke solver, OpenSeesPy 3.8.0, en de incrementele dynamische analyses van artikel 04 draaien op de eigen niet-lineaire solver van Stabileo, met bandfactorisatie en Woodbury-bijwerkingen. De artikelen 10 en 11 steunen in plaats daarvan op exacte rationale certificaten en bezwijkgetuigen. De geteste regels worden artikel voor artikel benoemd: ASCE 7-22, Eurocode 8, SRSS, de DDC van Kasai, equivalente linearisatie, de reductie van Davis. Wanneer een regel faalt, zegt het artikel waar en met hoeveel."
    },
    {
      "k": "table",
      "caption": "Spoor 2: constructieleer, aardbevingstechniek en geotechniek.",
      "head": [
        "Artikel",
        "Vraag",
        "Beoogd tijdschrift"
      ],
      "rows": [
        ["03", "Is de limiet van elastische naar starre stijfheid regulier wanneer de excitatie-energie begrensd is?", "IJSS / JMPS"],
        ["04", "Kan een omhullende voor de dwarskracht de concentratie van bezwijken in de bovenste verdiepingen van momentvaste stalen raamwerken tegengaan?", "EESD / Engineering Structures"],
        ["05", "Wanneer schat equivalente linearisatie de seismische energie die voor bezwijken nodig is verkeerd in?", "EESD / Earthquake Spectra"],
        ["06", "Wat is de kleinste Arias-intensiteit die een schommelend blok doet omvallen?", "EESD / PRSA"],
        ["07", "Wat is de kleinste Arias-intensiteit die een wrijvingsslingerisolator tot een gegeven verplaatsing drijft?", "EESD / SIAP"],
        ["10", "Waarom daalt een veilige ondergrens voor droog gestapeld metselwerk wanneer de wrijving toeneemt, en hoe wordt dat hersteld?", "IJSS / CMAME"],
        ["11", "Wanneer is de geassocieerde reductie van Davis voor grond en gesteente onveilig?", "Computers and Geotechnics"],
        ["18", "Energetische ondergrenzen voor biaxiaal vloeien en torsie van vloerschijven (werkversie)", "Engineering Structures"],
        ["19", "Doorbreekt vloeiasymmetrie de afstandsregels voor naburige gebouwen?", "EESD"]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Artikel 04: geïdealiseerde vlakke kale momentvaste stalen raamwerken die zijn gedimensioneerd met het krachtenprofiel van de equivalente laterale kracht uit ASCE 7-22 hebben de neiging in hun bovenste verdiepingen te bezwijken. Een afschuifcontinuüm met parabolische stijfheid heeft oneven Legendre-polynomen als trillingsvormen, wat een vergroting in gesloten vorm voor de bovenste verdiepingen oplevert. Op archetypen van 4 tot 20 verdiepingen, met 149 registraties en 99 028 Stabileo-proeven uit de hoofdreeks, getoetst aan OpenSeesPy: in het raamwerk van 8 verdiepingen met modale demping verlaagt het herverdelen van de dwarskracht de concentratie van bezwijken in de bovenste helft van 73,2 % naar 3,4 %, met 1,3 % minder staal en een 24,4 % hogere bezwijkintensiteit. De omhullende voor de bovenste verdiepingen elimineert maatgevend bezwijken van de bovenste verdieping (0 van 149) van 8 tot 20 verdiepingen. Ze presteert duidelijk beter dan de verdeling van Chao–Goel–Lee bij 8 en 12 verdiepingen; bij 20 verdiepingen is de vergelijking onbeslist. De archetypen laten de minimale dwarskracht aan de voet uit ASCE 7-22 weg, en elk archetype van 20 verdiepingen overschrijdt de grenswaarde van de stabiliteitscoëfficiënt, dus het zijn onderzoeksmodellen, geen normconforme ontwerpen.",
        "Artikel 19: twee identieke lineaire gebouwen botsen nooit, en artikel 17 geeft een veilige zone voor SRSS wanneer ze verschillen. Vloeiasymmetrie vernietigt die opheffing. Het artikel bewijst vijf exacte stellingen en controleert ze met vier hysteresemodellen: een universele grens via de speloperator geldt met 0 overschrijdingen in 2 384 paren van registratie en configuratie (en 0 in 1 043 in een tweede studie). Met één gebouw elastisch en het andere ontworpen voor een sterktereductiefactor van 6, beide met een periode van 1,0 s, wordt de SRSS van de bereikte pieken afhankelijk van het model bij 55,7 % tot 63,1 % van de registraties overschreden; de equivalent-lineaire DDC ligt altijd onder SRSS; en 1 341 tijdsverlopen met OpenSeesPy bevestigen de trend.",
        "Artikelen 06 en 07: de kleinste energie van de grondbeweging, gemeten als Arias-intensiteit, die een slank schommelend blok doet omvallen of een wrijvingsslingerisolator tot een gegeven verplaatsing drijft, over alle mogelijke excitaties. Voor het blok is het infimum exact 2 in genormaliseerde eenheden bij een restitutiecoëfficiënt 0 < r ≤ 1/2, benaderd door omvallen in eindige tijd, en voor elke r boven 1/2 doet een enkele botsing het beter: een faseovergang. Voor de isolator groeit het optimale aantal omkeringen via een oneindige cascade van overgangen van de eerste orde naarmate de wrijving afneemt; monotoon duwen is optimaal boven μ = 0,37315…, en naarmate de genormaliseerde wrijving naar nul gaat, nadert het minimum 16μ/π, het dubbele van de equivalent-lineaire voorspelling (Den Hartog).",
        "De artikelen 10 en 11 bestuderen niet-geassocieerde grenstoestandsanalyse met wrijving. Bij een metselwerkpijler van twee blokken daalt de gangbare convexe ondergrens met minstens 0,3685 precies waar de wrijving 1/√2 bereikt, hoewel meer wrijving de pijler alleen sterker kan maken. De oorzaak is een onbelast contact dat kosteloos gesplitst glijden toelaat; een lokale tekenvoorwaarde neemt het weg, en exacte rationale certificaten leveren sluitende ondergrenzen van begin tot eind. Voor grond en gesteente blijkt de reductie van Davis uit 1968 onveilig over een heel bereik van dilatantiehoeken: op een reproduceerbare blokopstelling overschat ze de werkelijke bezwijkbelasting bij twee daarvan met 9,1 % en 16,24 %, terwijl geassocieerde plasticiteit haar met 24,3 % overschat.",
        "Artikelen 03 en 05: onder excitatie met begrensde energie is het star maken van de basis een singuliere limiet: de energie die nodig is om een verplaatsing te bereiken springt met minstens een massaverhouding, en het voorspelde bezwijkmechanisme kan omkeren (03). In de limiet van zwakke dissipatie schat equivalente linearisatie de voor bezwijken benodigde energie verkeerd in met een exacte factor 2/(α + 1) voor dempers met snelheidsexponent α: conservatief voor Coulomb-wrijving en sublineaire vloeistofdempers, exact alleen voor lineaire viskeuze demping, niet-conservatief voor superlineaire weerstand (05).",
        "Artikel 18 is een vroege werkversie. Het heeft onze interne blinde audit nog niet doorlopen, en de resultaten moeten als concept worden gelezen."
      ]
    },
    {
      "k": "h",
      "t": "Waarom de twee sporen bij elkaar horen"
    },
    {
      "k": "p",
      "t": "Simulatie alleen laat zien dat een regel faalde in de gevallen die zijn doorgerekend. Een stelling laat zien waar hij moet falen en met hoeveel, en daarna laat de simulatie op echte registraties zien hoe vaak dat in de praktijk gebeurt. De sporen zijn bewust aan elkaar gekoppeld: artikel 17 bewijst het lineaire beeld van de onderlinge afstand en artikel 19 laat zien dat vloeien het doorbreekt; artikel 05 bewijst de faalwet van equivalente linearisatie bij zwakke dissipatie en artikel 07 vindt dat het minimum van de wrijvingsslingerisolator het dubbele van zijn equivalent-lineaire waarde nadert naarmate de wrijving naar nul gaat; de artikelen 10 en 11 bewijzen waarom de reductie van Davis en de convexe relaxaties falen, en leveren gecertificeerde grenzen die niet falen."
    },
    {
      "k": "p",
      "t": "Het technische werk voedt ook de software. Artikel 04 draait op de niet-lineaire dynamische solver van Stabileo, die in 47 van 48 referentiegevallen overeenkomt met OpenSeesPy 3.8.0. De ene afwijking bleek terug te gaan op een fout in OpenSees zelf: IMKBilin::revertToLastCommit() herstelt zijn tangentstijfheid niet, en de maximale relatieve verdiepingsverplaatsing (drift ratio) van de vierde verdieping van een controleraamwerk springt van 7,72 % naar 10,03 %. We hebben het beschreven in een foutrapport voor OpenSees."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Foutrapport over IMKBilin in OpenSees 3.8.0",
      "t": "De fout, hoe je hem reproduceert en de A/B-raamwerken die hem blootleggen:"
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
        "De niet-lineaire dynamische solver van artikel 04 zit in pull request #2740 en staat nog niet in main. De app voert die analyses niet uit.",
        "Artikel 18 is een werkversie, en de beoogde tijdschriften zijn slechts beoogd."
      ]
    },
    {
      "k": "h",
      "t": "Waar je alles vindt"
    },
    {
      "k": "p",
      "t": "Elk artikel heeft een eigen Zenodo-record met het manuscript, een supplement waar dat er is, een archief met artefacten en SHA-256-controlesommen. Het volledige archief is de complete openbare momentopname: de manuscripten en hun bronnen, de Lean-bibliotheken en de verificatiescripts. De repository van Stabileo op GitHub host een spiegel van de versie onder research/papers, zonder de besloten interne bestanden, en de 19 artikelen staan in de catalogus op stabileo.com/research als “Voorgesteld”: ze worden daar geciteerd, en geen ervan is al een uitvoerbare pagina. De lijst met DOI’s en een manifest met de hash van elk gepubliceerd bestand hebben een tijdstempel van OpenTimestamps, ingediend bij vier onafhankelijke openbare kalenders die ze in Bitcoin verankeren."
    },
    {
      "k": "table",
      "caption": "De 20 Zenodo-records van versie v8.3.0. Elke DOI is op te vragen via doi.org.",
      "head": [
        "Artikel",
        "Spoor",
        "DOI"
      ],
      "rows": [
        ["Volledig archief", "Beide", "10.5281/zenodo.24876554"],
        ["01", "Wiskunde", "10.5281/zenodo.24876304"],
        ["02", "Wiskunde", "10.5281/zenodo.24876314"],
        ["03", "Techniek", "10.5281/zenodo.24876316"],
        ["04", "Techniek", "10.5281/zenodo.24876324"],
        ["05", "Techniek", "10.5281/zenodo.24876333"],
        ["06", "Techniek", "10.5281/zenodo.24876337"],
        ["07", "Techniek", "10.5281/zenodo.24876341"],
        ["08", "Wiskunde", "10.5281/zenodo.24876344"],
        ["09", "Wiskunde", "10.5281/zenodo.24876348"],
        ["10", "Techniek", "10.5281/zenodo.24876353"],
        ["11", "Techniek", "10.5281/zenodo.24876355"],
        ["12", "Wiskunde", "10.5281/zenodo.24876358"],
        ["13", "Wiskunde", "10.5281/zenodo.24876360"],
        ["14", "Wiskunde", "10.5281/zenodo.24876362"],
        ["15", "Wiskunde", "10.5281/zenodo.24876365"],
        ["16", "Wiskunde", "10.5281/zenodo.24876369"],
        ["17", "Wiskunde", "10.5281/zenodo.24876375"],
        ["18", "Techniek", "10.5281/zenodo.24876377"],
        ["19", "Techniek", "10.5281/zenodo.24876385"]
      ]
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
    {"k": "img", "base": "blog/research", "w": 1600, "h": 1000, "alt": "De pagina van Stabileo Research, “Onderzoek in de constructieleer”, met de opmerking “Onderzoek, geen ontwerptool” en het eerste uitvoerbare onderdeel, het Lee-raamwerk (1968), met zijn krachtenverloop.", "caption": "stabileo.com/research, waar de 19 artikelen aan de catalogus worden toegevoegd."},
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Hoe Stabileo Research de artikelen controleert die het uitvoert, en zijn eigen tests:"
    }
  ]
};

export default body;
