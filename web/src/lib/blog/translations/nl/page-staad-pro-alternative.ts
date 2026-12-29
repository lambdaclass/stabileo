import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Een gratis, open-source alternatief voor STAAD.Pro, getoetst aan zijn eigen voorbeelden",
  "description": "Vier voorbeelden van STAAD.Pro nagebouwd in Stabileo en in beide programma's berekend, waarde voor waarde: wat overeenkomt en waar elk verschil vandaan komt.",
  "eyebrow": "Alternatief voor STAAD.Pro",
  "lead": "Stabileo is gratis, open-source (AGPL-3.0) software voor constructieve berekeningen die in je browser draait, zonder installatie, licentiesleutel of account. We namen vier van de voorbeelden die bij STAAD.Pro worden meegeleverd, bouwden ze knoop voor knoop na in Stabileo, berekenden ze in beide programma's en vergeleken 229.866 waarden. Reacties, knoopverplaatsingen, normaalkrachten, momenten en torsiemomenten komen in elk punt overeen. De paar verschillen die overblijven zitten in dwarskrachten en rotaties, en hieronder laten we zien waar elk vandaan komt: voor de dwarskracht binnen de velden is die van Stabileo de exacte. Je kunt ze vanaf deze pagina openen en zelf vergelijken.",
  "blocks": [
    {
      "k": "h",
      "t": "Vier voorbeelden van STAAD.Pro, berekend in beide programma's"
    },
    {
      "k": "p",
      "t": "Elk voorbeeld is door een script nagebouwd uit zijn STAAD-invoerbestand (.std): dezelfde geometrie en nummering, opleggingen, scharnieren, staafexcentriciteiten en oriëntaties, materialen, doorsneden via hun opgegeven eigenschappen, belastinggevallen, belastingen en combinaties. Belastingen die STAAD zelf genereert, zoals seismische krachten of vlakbelastingen die al over de liggers zijn verdeeld, komen binnen als de belastingen die STAAD aanbracht. Daarna berekenden beide programma's elk model en vergeleek een tweede script elke waarde: de reacties, de verplaatsing en rotatie van elke knoop en de zes staafkrachten in 13 punten langs elke staaf, voor elk belastinggeval en elke combinatie."
    },
    {
      "k": "table",
      "caption": "Stabileo tegenover STAAD.Pro op zijn voorbeelden, gemeten op 3 december 2026. Tolerantie: 0,5 % op krachten en 1 % op verplaatsingen, met ondergrenzen van 0,01 kN, 0,05 kN·m, 0,01 mm en 10⁻⁷ rad.",
      "head": [
        "Voorbeeld van STAAD.Pro",
        "In Stabileo",
        "Vergeleken waarden",
        "Binnen de tolerantie",
        "De rest"
      ],
      "rows": [
        [
          "Analysis of a Frame Under Seismic Loads",
          "Validatie 06: vlak stalen raamwerk, 5 verdiepingen",
          "2076",
          "2076",
          "Geen"
        ],
        [
          "Steel Framed Warehouse Example",
          "Validatie 02: lichte loods met dakspanten",
          "28962",
          "28962",
          "Geen"
        ],
        [
          "Area Loads Example",
          "Validatie 07: betonnen raamwerk van vier verdiepingen met vloerbelastingen",
          "18648",
          "18345",
          "277 dwarskrachten binnen de velden, waar die van Stabileo overeenkomt met de exacte waarde en die van STAAD tot 1,8 % afwijkt; 26 knooprotaties die minder dan 0,7 microradiaal verschillen"
        ],
        [
          "Cabled stayed Tower Example",
          "Validatie 05: getuide vakwerkmast",
          "180180",
          "179604",
          "576 dwarskrachten in de alleen-trektuien, waar STAAD een dwarskracht opgeeft zonder het moment dat erbij hoort"
        ]
      ]
    },
    {
      "k": "h",
      "t": "De verschillen, één voor één"
    },
    {
      "k": "ul",
      "items": [
        "Dwarskracht binnen de velden (Area Loads Example): als je de belasting van elke ligger met de hand integreert, komt de dwarskracht van Stabileo in alle 277 punten overeen met de exacte waarde en wijkt die van STAAD 0,5 % tot 1,8 % af. Op ligger 72 bijvoorbeeld is de exacte dwarskracht op 5,96 m van de beginknoop −16,33 kN, geeft Stabileo −16,33 kN en STAAD −16,68 kN. De momenten van beide programma's komen in elk punt overeen.",
        "Knooprotaties (Area Loads Example): ze verschillen minder dan 0,7 microradiaal. De liggers in dit voorbeeld worden berekend met dwarskrachtvervorming, en Stabileo neemt die ook mee in de inklemmingskrachten van veldbelastingen. Op een testligger met dezelfde belasting komt Stabileo tot op zes cijfers overeen met de exacte oplossing.",
        "Dwarskracht in de tuien (Cabled stayed Tower Example): de tuien werken alleen op trek. Met wind op een tui geeft STAAD een dwarskracht die langs de staaf varieert maar een moment van nul, terwijl zo'n dwarskracht altijd samengaat met een moment. Stabileo behandelt ze als vakwerkstaven, met alleen normaalkracht, en die normaalkracht komt in elk punt overeen met die van STAAD."
      ]
    },
    {
      "k": "h",
      "t": "Open ze in Stabileo PRO"
    },
    {
      "k": "p",
      "t": "Dit zijn de basisvoorbeelden die bij STAAD.Pro worden meegeleverd, één op één gemodelleerd. Elke link opent het model in Stabileo PRO, in een nieuw tabblad, en berekent het. Open hetzelfde bestand in STAAD.Pro en je kunt elke knoop of staaf naast elkaar vergelijken: de nummering is dezelfde, met Z omhoog in plaats van Y omhoog en SI-eenheden."
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-06",
      "label": "Validatie 06 openen in Stabileo PRO",
      "t": "Analysis of a Frame Under Seismic Loads, een raamwerk met twee velden en vijf verdiepingen onder de seismische krachten die STAAD genereerde:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-02",
      "label": "Validatie 02 openen in Stabileo PRO",
      "t": "Steel Framed Warehouse Example, drie portalen met dakspanten, gordingen en verbanden:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-07",
      "label": "Validatie 07 openen in Stabileo PRO",
      "t": "Area Loads Example, een betonnen gebouw met onregelmatige vloeren, stijve schijven en vloerbelastingen:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-05",
      "label": "Validatie 05 openen in Stabileo PRO",
      "t": "Cabled stayed Tower Example, een mast van 57,6 m die wordt vastgehouden door achttien alleen-trektuien:"
    },
    {
      "k": "h",
      "t": "Wat de vergelijking dekt"
    },
    {
      "k": "ul",
      "items": [
        "Toetsing aan voorschriften: de voorbeelden voeren ook de staal- en betontoetsing van STAAD uit. Dat deel is niet gereproduceerd; de vergelijking dekt de berekening.",
        "STAAD-bestanden: Stabileo kan nog geen .std-bestanden openen. Deze voorbeelden zijn vertaald door een script buiten de app."
      ]
    },
    {
      "k": "h",
      "t": "Modelleergereedschappen en export van resultaten"
    },
    {
      "k": "p",
      "t": "De voorbeelden gebruiken de gereedschappen waar een STAAD-gebruiker elke dag naar grijpt, en die ze gebruiken zitten in Stabileo PRO. De uitzondering zijn de seismische krachten van het eerste voorbeeld, gegenereerd volgens de Chinese GB 50011, die hier binnenkomen als aangebrachte belastingen."
    },
    {
      "k": "ul",
      "items": [
        "Geometrie: herhalen langs een vector of rond een as, met verbindingsstaven tussen de kopieën; spiegelen; roteren; staven splitsen waar ze elkaar kruisen; collineaire staven samenvoegen; hernummeren op positie; gaten vullen met platen.",
        "Staven: scharnieren en half-stijve uiteinden, excentriciteiten aan de uiteinden in globale of lokale assen, rolhoek van de doorsnede, doorsneden via hun opgegeven eigenschappen, en staven die alleen op trek of alleen op druk werken of inactief blijven.",
        "Model: benoemde groepen, stijve vloerschijven, verende opleggingen, vlakbelastingen die via de invloedsoppervlakte over de liggers worden verdeeld, en eigengewicht per geval met een eigen factor en richting.",
        "Berekening: belastingcombinaties, P-Delta per combinatie, knik, modaal en responsspectrum.",
        "Resultaten: een Excel-projectwerkmap met reacties, verplaatsingen, eindkrachten van staven en krachten langs elke staaf, doorbuigingen, omhullenden, maxima en statica voor elk geval en elke combinatie (de tabellen die deze vergelijking las), en een berekeningsrapport."
      ]
    },
    {
      "k": "h",
      "t": "Wanneer het nog niet zover is"
    },
    {
      "k": "ul",
      "items": [
        "Als je de reeks voorschriften en de decennia ervaring van een gevestigd commercieel programma nodig hebt: toetsing aan voorschriften in Stabileo is nog in ontwikkeling.",
        "Als je bureau software eist die onafhankelijk is beoordeeld door een bevoegd ingenieur: die beoordeling heeft nog niet plaatsgevonden."
      ]
    },
    {
      "k": "note",
      "t": "STAAD.Pro is een handelsmerk van Bentley Systems. Stabileo is niet verbonden aan of goedgekeurd door Bentley. De voorbeelden worden bij naam genoemd zodat je ze kunt vinden; de modellen op deze pagina zijn van ons."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Hoe we de resultaten controleren, en waar de controles ophouden:"
    }
  ],
  "faqTitle": "Veelgestelde vragen",
  "faq": [
    {
      "q": "Kan Stabileo bestanden van STAAD.Pro openen?",
      "a": "Nog niet. De voorbeelden op deze pagina zijn door een script buiten de app vertaald uit hun STAAD-invoerbestanden. Stabileo opent DXF- en IFC-tekeningen, zijn eigen bestanden en een Excel-sjabloon."
    },
    {
      "q": "Geven Stabileo en STAAD.Pro dezelfde resultaten?",
      "a": "Op de vier voorbeelden die we vergeleken, komen reacties, knoopverplaatsingen, normaalkrachten, momenten en torsiemomenten in elk punt overeen, binnen 0,5 % op krachten en 1 % op verplaatsingen. De verschillen die overblijven zitten in een paar dwarskrachten en rotaties, en de pagina legt uit waar elk vandaan komt."
    },
    {
      "q": "Is Stabileo echt gratis?",
      "a": "Het kernprogramma, voor constructieberekeningen in de browser, is open source en gratis voor iedereen. De modules voor normtoetsing zijn gratis voor universiteiten en voor iedereen die ons helpt ze te testen. Stabileo AI is voor iedereen betaald, universiteiten inbegrepen, met het abonnement Stabileo+. Gebruik je je eigen sleutel van een AI-aanbieder, dan rekent die aanbieder met je af en heb je Stabileo+ niet nodig."
    },
    {
      "q": "Draait het op Mac of Linux?",
      "a": "Ja. Het draait in elke moderne browser, op elk besturingssysteem."
    }
  ]
};

export default body;
