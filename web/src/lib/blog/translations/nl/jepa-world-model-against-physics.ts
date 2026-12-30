import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Een JEPA-wereldmodel toonde geen consistent voordeel boven fysica als controleren goedkoop en exact is",
  "excerpt": "We trainden een JEPA-wereldmodel om te helpen bij het ontwerpen van stalen dakspanten. Een eenvoudige fysische schatting en een snelle solver deden het ongeveer even goed. Wat we testten, wat wel werkte en waar leren nog kan helpen.",
  "blocks": [
    {
      "k": "p",
      "t": "JEPA (joint embedding predictive architecture) traint een netwerk om een interne voorstelling te voorspellen van wat volgt, in plaats van elk detail ervan. We wilden weten of een zo getraind model een programma kon helpen lichtere stalen daken te ontwerpen. In onze tests verbeterde het sommige voorspellingen iets, maar we vonden geen consistent voordeel boven eenvoudige fysica of direct leren. We hebben het onderzoek gearchiveerd, en niets van de code zit in Stabileo."
    },
    {
      "k": "img",
      "base": "blog/jepa-design-path",
      "w": 1600,
      "h": 1000,
      "alt": "Lijngrafiek van het geplaatste staal, in kilogram, na elk van 16 wijzigingen aan een paar dakspanten. De lijn begint bij 9031 kg, piekt op 9417 kg bij wijziging 6 en eindigt op 8847 kg.",
      "caption": "Eén vastgelegde ontwerproute: geplaatst staal (kg) na elke wijziging. Het moet eerst zwaarder worden voordat het lichter wordt. Synthetische belastingen."
    },
    {
      "k": "h",
      "t": "De vraag"
    },
    {
      "k": "p",
      "t": "Een ontwerpzoektocht probeert veel kleine wijzigingen aan een constructie: een dikkere buis, een windverband minder. Elke wijziging moet worden gecontroleerd. Als een getraind model de uitkomst kan voorspellen, kan de zoektocht zijn controles aan de beste kandidaten besteden. Dat loont alleen als de voorspelling beter is dan wat eenvoudige fysica al geeft, of als een controle duur is."
    },
    {
      "k": "h",
      "t": "Hoe we het testten"
    },
    {
      "k": "ul",
      "items": [
        "De constructies waren synthetische stalen daken van gekoppelde spanten, met gegenereerde belastingen.",
        "Het JEPA-model leerde een fysische schatting te corrigeren. We vergeleken het met die schatting alleen, en met dezelfde correctie die zonder JEPA rechtstreeks op de fout was getraind.",
        "De testdaken bleven buiten de training.",
        "In de JEPA-vergelijking rekende de Rust-solver van Stabileo de uiteindelijke keuzes onafhankelijk na. De andere studies gebruikten andere controles, beschreven in hun rapporten."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
      "label": "Gearchiveerd onderzoek",
      "t": "De code, gegevens en resultaten zijn onder een tag gearchiveerd en worden niet onderhouden:"
    },
    {
      "k": "h",
      "t": "De voorspellingen werden nauwelijks beter"
    },
    {
      "k": "p",
      "t": "Een onterechte goedkeuring is de gevaarlijke fout: de voorspelling zegt dat een ontwerp voldoet en de solver zegt van niet. Over 653.280 combinaties van wijzigingen bracht JEPA de onterechte goedkeuringen terug van 7101 naar 6924. Dezelfde correctie, rechtstreeks getraind, bracht ze terug naar 6907. Beide wezen ook iets meer ontwerpen af die wel voldoen."
    },
    {
      "k": "table",
      "caption": "Foute voorspellingen over 653.280 combinaties",
      "head": [
        "Voorspelling",
        "Onterechte goedkeuringen",
        "Onterechte afwijzingen"
      ],
      "rows": [
        [
          "Alleen fysica",
          "7101",
          "1743"
        ],
        [
          "Fysica + directe correctie",
          "6907",
          "1779"
        ],
        [
          "Fysica + JEPA-correctie",
          "6924",
          "1831"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#twelve-decisions-with-known-optima",
      "label": "Hybride studie",
      "t": "De volledige vergelijking, met de controles:"
    },
    {
      "k": "h",
      "t": "Slimmere zoekmethoden hielpen ook niet"
    },
    {
      "k": "p",
      "t": "Op 96 nieuwe daken kon elke zoektocht, na een gezamenlijke voorbereiding, nog 32 kandidaten per dak controleren. Twee zoekmethoden gebruikten dezelfde JEPA-voorspellingen: een boomzoektocht (PUCT, het type dat AlphaZero gebruikt) en een best-first-zoektocht, die altijd de meest belovende kandidaat neemt. De boom won 1 keer, speelde 75 keer gelijk en verloor 20 keer. Best-first bespaarde gemiddeld 789,02 kg ingekocht staal met JEPA-voorspellingen, en 789,44 kg met alleen fysica. In een eerdere test met 16 controles bespaarde JEPA iets meer dan fysica, 561,08 kg tegen 559,27 kg, maar een controlemodel dat op door elkaar gehusselde doelen was getraind, bespaarde evenveel."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#switching-to-the-tree-when-progress-stalls",
      "label": "Resultaten van boom en best-first",
      "t": "De 96 daken, methode voor methode:"
    },
    {
      "k": "p",
      "t": "In een andere studie, op 96 nieuwe paren spanten, voegde de zoektocht telkens één verband toe of haalde er één weg, met hoogstens drie extra verbanden. Die planner leerde een strategie en gebruikte geen JEPA. Na 48 geprobeerde indelingen had een eenvoudige regel gemiddeld iets meer staal bespaard: begin aan het uiteinde met de grootste diagonaalbuis. Na 24 en 32 indelingen lag de getrainde planner voor. We vonden de regel door te kijken wat de geleerde strategie deed."
    },
    {
      "k": "table",
      "caption": "Gemiddeld bespaard geplaatst staal per paar, na 48 geprobeerde indelingen",
      "head": [
        "Methode",
        "Besparing (kg)"
      ],
      "rows": [
        [
          "Eenvoudige regel",
          "57,95"
        ],
        [
          "Getrainde planner",
          "56,66"
        ],
        [
          "Getrainde boomzoektocht",
          "48,26"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#what-the-learned-search-contributed",
      "label": "Studie van de verbanden",
      "t": "Hoe de verbanden verschuiven en wat elke zoektocht kostte:"
    },
    {
      "k": "h",
      "t": "Wat wel werkte"
    },
    {
      "k": "p",
      "t": "Een ontwerp eerst zwaarder laten worden. In een eerdere test met 160 paren spanten en hoogstens twee extra verbanden konden 43 paren beter. Bij 42 daarvan voegde elke geldige route naar een lichter ontwerp eerst staal toe. Dit geldt voor onze stappen van één staaf en onze dimensioneringsmethode."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md",
      "label": "Eerst zwaarder, later lichter",
      "t": "De routes en hun pieken:"
    },
    {
      "k": "p",
      "t": "Een exacte zoektocht in een goede volgorde. Voor een loods van 30 m sorteerden we 33 verbandindelingen op gewicht en testten we eerst opwaaien. De zoektocht vond dezelfde lichtste indeling die onze globale knikcontrole doorstaat als het proberen van alle indelingen, met 6 berekeningen in plaats van 66. De mediane tijd daalde van 1356 ms naar 97 ms. Er komt geen neuraal netwerk aan te pas. Een aparte controle van de staafsterkte sloot die indeling later uit, dus een echte zoektocht moet die controle ook bevatten."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md",
      "label": "Verbanden zoeken voor de loods",
      "t": "De indelingen en de tijden:"
    },
    {
      "k": "p",
      "t": "Staal voor veel daken samen inkopen. Buizen van 12 m delen over 1000 daken verlaagde de bestelling met 239,9 t ten opzichte van losse bestellingen, en groepen van 16 daken hielden 74% van die besparing. De marge telt. In deze run bracht het opnieuw dimensioneren voor 5% meer belasting de gedeelde bestelling op 10.088,9 t, tegen 10.089,6 t voor de oorspronkelijke losse bestellingen. Dat verbruikte bijna de hele besparing."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
      "label": "Studie van gedeelde bestellingen",
      "t": "De bestellingen per groepsgrootte en de test met 5%:"
    },
    {
      "k": "p",
      "t": "Leren dicht bij knik. In een latere studie corrigeerde een ander netwerk een sterker fysisch model. Het is geen JEPA. Bij daken dicht bij knik verlaagde het de foute voorspellingen van wel of niet voldoen van 1,388% naar 0,427%. Met 12 volledige controles per dak werden de ontwerpen daardoor niet meetbaar lichter. Onze latere analyse wijst erop dat de controles zelf de voorspellingen corrigeren."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#results",
      "label": "Reeksen wijzigingen en knik",
      "t": "Beide resultaten, met hun intervallen:"
    },
    {
      "k": "h",
      "t": "Beperkingen"
    },
    {
      "k": "ul",
      "items": [
        "De meeste staven zijn gemodelleerd als scharnierend aan beide einden, met alleen normaalkracht. Eén loodsmodel had doorgaande randstaven, en één studie benaderde de flexibiliteit van verbindingen.",
        "De berekening is lineair. Ze bevat een lineaire knikfactor, maar geen niet-lineair gedrag.",
        "Geen enkel ontwerp kreeg een volledige normtoets, een ontwerp van de verbindingen of een analyse van de bouwfasen.",
        "Daken en belastingen zijn synthetisch. De resultaten horen bij deze generatoren en deze aantallen controles."
      ]
    },
    {
      "k": "note",
      "t": "Deze ontwerpen zijn onderzoeksvoorbeelden. Gebruik ze niet voor fabricage of bouw."
    },
    {
      "k": "h",
      "t": "Waar zo'n model kan helpen"
    },
    {
      "k": "p",
      "t": "Een statische controle van deze daken duurt milliseconden en is exact voor het model, dus een voorspelling kan weinig besparen. We denken dat leren meer kans heeft waar een controle traag is of de echte constructie onzeker. Deze gevallen hebben we niet getest:"
    },
    {
      "k": "ul",
      "items": [
        "Niet-lineaire en seismische tijdsafhankelijke berekening, waar elke run traag is.",
        "Bewaking van de constructieve gezondheid, waar sensoren veel gegevens en weinig voorbeelden van schade geven."
      ]
    },
    {
      "k": "p",
      "t": "Het zoeken van verbanden en het gedeelde zagen kunnen terugkomen als functies van Stabileo, opnieuw gebouwd op de Rust-engine met normtoetsen. Tot dan blijven ze in het archief."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Hoe we de resultaten van de solver controleren:"
    }
  ]
};

export default body;
