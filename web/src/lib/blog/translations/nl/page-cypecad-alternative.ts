import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Een gratis, open-source alternatief voor CYPECAD, van plattegrond tot wapeningstekening",
  "description": "Een compleet betongebouw in Stabileo: bouwkundige plattegrond, belastingen volgens de norm, resultaten, automatische wapening en tekeningen in DXF en PDF.",
  "eyebrow": "Alternatief voor CYPECAD",
  "lead": "Stabileo is gratis, open-source software (AGPL-3.0) voor constructieve berekeningen die in de browser draait. Om te laten zien hoe het werkt, hebben we een gebouw van gewapend beton van begin tot eind uitgewerkt: van de bouwkundige plattegrond in DXF tot 27 constructie- en wapeningstekeningen, met belastingen volgens de norm, met de hand gecontroleerde resultaten en automatische wapening. De schermafbeeldingen en de getallen komen van dat gebouw, ook van wat niet voldeed. Het betonontwerp is nog in de testfase, en aan het eind zeggen we wanneer CYPECAD de betere keuze blijft.",
  "blocks": [
    {
      "k": "h",
      "t": "Het gebouw"
    },
    {
      "k": "p",
      "t": "Vier bouwlagen van 15 × 9 m in Buenos Aires, met winkels op de begane grond en drie woonverdiepingen: in totaal 540 m². De bouwkundige tekening hebben we zelf gemaakt, met muren, deuren, ramen en trap. We gebruikten de Argentijnse CIRSOC-normen, beton H-30 en staal ADN 420, zonder aardbevingsbelasting."
    },
    {
      "k": "img",
      "base": "blog/building-rebar",
      "w": 1600,
      "h": 1237,
      "alt": "3D-weergave van de wapening van een gebouw van vier bouwlagen: vloernetten, balken en kolommen met hun beugels, twaalf poeren en de trappen in magenta",
      "caption": "De 9.522 staven van het gebouw in de 3D-weergave. In magenta die van de trappen: ze voldeden niet, en de app houdt ze apart van de rest."
    },
    {
      "k": "table",
      "text": true,
      "caption": "De constructie van het voorbeeld.",
      "head": [
        "Onderdeel",
        "Aantal en afmetingen"
      ],
      "rows": [
        [
          "Stramien",
          "6 + 3 + 6 m bij 5 + 4 m, met 3,00 m tussen de niveaus"
        ],
        [
          "Kolommen",
          "12 van 30 × 30 cm, van de poer tot het dak"
        ],
        [
          "Balken",
          "28 van 20 × 50 cm, zeven per niveau"
        ],
        [
          "Vloeren",
          "21 massieve velden, 15 cm dik"
        ],
        [
          "Trappen",
          "Drie U-vormige, één per verdieping, met treden van 16,7 × 30 cm"
        ]
      ]
    },
    {
      "k": "h",
      "t": "1. Van de bouwkundige tekening naar de constructie"
    },
    {
      "k": "p",
      "t": "In Modelleurs › Gebouw ga je stap voor stap: verdiepingen, kolommen en wanden, balken, vloeren, trappen en belastingen. De eerste stap vraagt de niveaus en de tekening, in DXF of DWG. Ons bestand bevatte twee plattegronden naast elkaar. De app splitste ze, en wij koppelden de ene aan de begane grond en de andere aan de drie verdiepingen erboven, met dezelfde oorsprong. Ze blijven op schaal op de achtergrond staan, en je tekent eroverheen."
    },
    {
      "k": "p",
      "t": "Met de muren in beeld zetten we de kolommen waar ze elkaar kruisen en de balken op de stramienlijnen. Een kolom teken je één keer en die loopt door tot het gekozen niveau, en wat je op Floor 1 tekent, wordt herhaald op de verdiepingen die als gelijk zijn gemarkeerd. De trap wordt apart berekend: hij toont zijn doorsnede terwijl je hem invoert, controleert de verhouding van de treden en geeft zijn reacties door aan de balken."
    },
    {
      "k": "img",
      "base": "blog/building-columns-en",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO met de bouwkundige tekening op de achtergrond en twaalf kolommen van 30 bij 30 op de kruisingen van de muren, naast het paneel Gebouw",
      "caption": "De twaalf kolommen op de bouwkundige begane grond. Rechts de stappen en de lijst van wat er is getekend."
    },
    {
      "k": "p",
      "t": "Dezelfde stappen werken voor balkenvloeren, cassettevloeren, kanaalplaten, staalplaat-betonvloeren en nagespannen vloeren, voor wanden en voor kolommen van staal of hout. Alles wat je in de plattegrond tekent, verschijnt tegelijk in het 3D-model."
    },
    {
      "k": "img",
      "base": "blog/building-model-en",
      "w": 1600,
      "h": 1152,
      "alt": "3D-model van het gebouw met kolommen, balken, vloeren en trappen, genummerde stramienlijnen en de niveaus van begane grond tot dak",
      "caption": "Het voltooide model, met de stramienen en niveaus van het gebouw."
    },
    {
      "k": "link",
      "slug": "stabileo-ai-from-dxf",
      "t": "Stabileo AI kan de constructie ook voorstellen op basis van de tekening:"
    },
    {
      "k": "h",
      "t": "2. De belastingen, volgens de norm"
    },
    {
      "k": "p",
      "t": "Onder Belastingen kies je de norm en vul je in wat voor het bouwwerk geldt. We voerden 8 cm dekvloer, tegels en plafond in (1,77 kN/m²), 2,00 kN/m² veranderlijke belasting voor woningen plus 0,75 voor lichte scheidingswanden, en wind met V = 45 m/s en blootstelling B. De muren gaan als lijnlasten op de balken: 6,5 kN/m op de verdiepingen en 1,5 kN/m voor de dakrand."
    },
    {
      "k": "p",
      "t": "Voordat de app het model aanpast, toont hij de situatie voor en na. Hier maakt hij 164 combinaties, 98 voor sterkte en 66 voor bruikbaarheid, met 32 windgevallen voor richtingen, inwendige druk en torsie. Hij somt ook de aannames op, wat de generatie niet dekt en hoe elke waarde is berekend, met het artikel. Met de hand ingevoerde belastingen blijven behouden."
    },
    {
      "k": "img",
      "base": "blog/building-loads-en",
      "w": 1600,
      "h": 1199,
      "alt": "Venster voor het automatisch genereren van belastingen volgens de norm, met de tabel voor en na, de gevallen die aandacht vragen, de aannames en wat niet is gedekt",
      "caption": "Het belastingplan voordat het wordt toegepast. Het waarschuwt dat het wordt toegevoegd aan gevallen die al belastingen hebben. Dat is hier de bedoeling, want de muren en trappen stonden er al."
    },
    {
      "k": "p",
      "t": "De generator werkt met de CIRSOC-normen, de Eurocodes met en zonder de Britse bijlagen, ASCE 7 en de normen van Brazilië, Mexico, Colombia, Peru, Chili, Ecuador, Bolivia, India, Turkije, Pakistan, Bangladesh, Vietnam en Indonesië."
    },
    {
      "k": "link",
      "slug": "/coverage",
      "t": "De stand van elke norm, land voor land:"
    },
    {
      "k": "h",
      "t": "3. De resultaten, tegen een handberekening"
    },
    {
      "k": "p",
      "t": "De berekening is driedimensionaal: de vloeren worden als platen in een net verdeeld en elke verdieping werkt als een stijve schijf. Eerst controleren we het evenwicht. We telden het gewicht van het gebouw met de hand op en vergeleken het met de reacties van de twaalf poeren."
    },
    {
      "k": "table",
      "caption": "De verticale belastingen, met de hand opgeteld, in kN. De reacties van het programma geven hetzelfde: 5.474,41 kN permanente en 1.534,40 kN veranderlijke belasting.",
      "head": [
        "Belasting",
        "Berekening",
        "Totaal"
      ],
      "rows": [
        [
          "Vloeren",
          "504 m² × 0,15 m × 25 kN/m³",
          "1.890,00"
        ],
        [
          "Dekvloer, tegels en plafond",
          "540 m² × 1,77 kN/m², over de vier niveaus",
          "955,80"
        ],
        [
          "Balken",
          "324 m × 0,20 m × 0,50 m × 25 kN/m³",
          "810,00"
        ],
        [
          "Kolommen",
          "144 m × 0,30 m × 0,30 m × 25 kN/m³",
          "324,00"
        ],
        [
          "Muren en dakrand",
          "198 m × 6,5 kN/m + 48 m × 1,5 kN/m",
          "1.359,00"
        ],
        [
          "Trappen",
          "Reacties van de trapdelen op de balken",
          "135,61"
        ],
        [
          "Totaal permanent",
          "",
          "5.474,41"
        ],
        [
          "Veranderlijke belasting",
          "540 m² × 2,75 kN/m² + 49,40 kN van de trappen",
          "1.534,40"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Twee vereenvoudigingen liggen aan de veilige kant: het trapgat draagt naast de trap ook de belasting van een vloer, en het dak draagt de veranderlijke belasting van een woonverdieping."
    },
    {
      "k": "p",
      "t": "Daarna bekeken we de verplaatsingen: 4,7 mm zijdelingse verplaatsing door wind, over 12 m hoogte, en hooguit 8,1 mm doorbuiging van de vloeren bij 1,2 D + 1,6 L. Het zijn elastische waarden, met ongescheurde doorsneden. Elk belastinggeval, elke combinatie en de omhullende zijn te zien in 3D en in tabellen, en te exporteren naar Excel."
    },
    {
      "k": "img",
      "base": "blog/building-moments-en",
      "w": 1600,
      "h": 1152,
      "alt": "3D-model met net en de buigende momenten van balken en kolommen voor de combinatie 1,2 D plus 1,6 L",
      "caption": "Buigende momenten bij 1,2 D + 1,6 L, op het model met net."
    },
    {
      "k": "p",
      "t": "Het net van de vloeren is 1 m. We herhaalden de berekening en het ontwerp met 0,5 m: kolommen en poeren kregen dezelfde wapening, en bij balken en vloeren was het verschil één staaf of één stap in de hart-op-hartafstand. Met beide netten voldoen dezelfde onderdelen."
    },
    {
      "k": "h",
      "t": "4. De wapening van het hele gebouw"
    },
    {
      "k": "p",
      "t": "Betonbladen neemt de 98 sterktecombinaties en stelt de wapening voor van balken, kolommen, vloeren, poeren en trappen volgens de gekozen norm, hier CIRSOC 201-2025. Elke rij toont de staven, de beugels, de verhouding tussen belasting en weerstand en de maatgevende toets. Het voorstel komt pas in het project als je het overneemt."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Wat de app voor dit gebouw voorstelde.",
      "head": [
        "Onderdelen",
        "Voldoen",
        "Wapening"
      ],
      "rows": [
        [
          "Balken",
          "28 van 28",
          "Doorgaande staven Ø10 en Ø12, bijlegstaven bij steunpunten en in velden, beugels Ø8 om de 12,5 tot 22,5 cm"
        ],
        [
          "Kolommen",
          "48 van 48",
          "8 Ø12, wapeningspercentage 1,00 %, beugels Ø6 om de 17,5 cm"
        ],
        [
          "Vloeren",
          "21 van 21",
          "Ø8 om de 15 tot 17,5 cm"
        ],
        [
          "Poeren",
          "12 van 12",
          "Ø16 om de 20 cm, in poeren van 175 × 175 × 35 tot 280 × 280 × 45 cm"
        ],
        [
          "Trapdelen",
          "0 van 6",
          "Ø8 om de 10 cm, maar de plaat is 5,7 cm te dun"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Naast het blad open je tot drie weergaven van hetzelfde gebouw: de plattegrond, de wapening en doorbuiging van de vloeren, de poeren, een raamwerk langs een stramienlijn of de staven in 3D. Klik op een onderdeel in de weergave en zijn rij gaat open."
    },
    {
      "k": "img",
      "base": "blog/building-beams-en",
      "w": 1600,
      "h": 905,
      "alt": "Balkenblad met de 28 balken van het gebouw, hun staven, beugels, verhouding en status OK, naast het raamwerk op stramien 2 met de momentenlijnen van zijn vier niveaus",
      "caption": "Het balkenblad en daarnaast het raamwerk op stramien 2 met zijn momenten. Onderaan herinnert de teller eraan dat er nog zes trapdelen openstaan."
    },
    {
      "k": "p",
      "t": "Elk onderdeel kun je openen en bewerken: doorgaande staven, bijlegstaven per steunpunt en per veld, beugels per zone. Bij elke wijziging tekent het blad de staafuittrek opnieuw en herhaalt het de toetsen, met hun artikel en de berekening stap voor stap. Een afleeslijn loopt over de balk en geeft de waarden op elk punt: in V5, op 2,00 m van kolom C10, is het moment 42,5 kN·m en de weerstand 57,4 kN·m. Als geen enkele wapening volstaat, stelt de app een doorsnede of betonkwaliteit voor die wel voldoet."
    },
    {
      "k": "img",
      "base": "blog/building-beam-detail-en",
      "w": 1600,
      "h": 1083,
      "alt": "Detail van balk V5: aanzicht met de staven A tot en met E en de beugels, momenten- en dwarskrachtenlijnen met hun waarden tegen de weerstand, en de aflezing bij x = 2,00 m",
      "caption": "Balk V5. Boven de staven met hun merk en lengte. Onder de momenten en dwarskrachten in kleur, de weerstand als streeplijn en de aflezing bij 2,00 m."
    },
    {
      "k": "p",
      "t": "Bij kolommen is elke combinatie een punt in het interactiediagram, in twee vlakken en in 3D. Op de begane grond bereikt C6 in de zwaarste combinatie 42 % van zijn weerstand, en de app meldt dat bij die krachten 25 × 25 cm ook zou voldoen."
    },
    {
      "k": "img",
      "base": "blog/building-column-en",
      "w": 1600,
      "h": 862,
      "alt": "Blad van kolom C6 met de interactiediagrammen N–Mx, N–My en Mx–My, het 3D-oppervlak, de doorsnede bij zijn weerstand en daarnaast de wapeningskorf",
      "caption": "Kolom C6 op de begane grond: de combinaties binnen het interactiediagram, de doorsnede bij zijn weerstand en daarnaast zijn staven."
    },
    {
      "k": "p",
      "t": "Bij vloeren toont één weergave alle staven in de plattegrond en een andere de benutting. Op het eerste niveau is het zwaarst belaste punt het steunpunt boven balk V2, met 94 %."
    },
    {
      "k": "img",
      "base": "blog/building-slab-plan-en",
      "w": 1600,
      "h": 1043,
      "alt": "Vloerplattegrond van het eerste niveau met de onder- en bovenstaven getekend, elk met merk, diameter, hart-op-hartafstand en lengte",
      "caption": "De vloeren van het eerste niveau: onder- en bovenstaven, met merk, hart-op-hartafstand en lengte."
    },
    {
      "k": "p",
      "t": "Gelijktrekken voegt vergelijkbare wapening samen en ontwerpt de hele constructie opnieuw om die te toetsen. Met 10 % toegestane meerkosten zouden de verschillende wapeningen hier dalen van 19 naar 11 en de staafmerken van 133 naar 111, met 2,3 % meer staal. Voor dit voorbeeld hielden we het oorspronkelijke voorstel aan."
    },
    {
      "k": "p",
      "t": "De trappen blijven aan de constructeur. Het blad tekent elke trap in zijn geheel en toetst hem met een overspanning van 3,70 m, tot de rand van het bordes. Op buiging volstaat Ø8 om de 10 cm, maar de trapdelen zijn 15 cm dik en het minimum zonder doorbuigingsberekening is 20,7 cm. Je kunt de plaat dikker maken, een bordesbalk toevoegen of de 15 cm onderbouwen met een doorbuigingsberekening. Tot die tijd telt de app ze onderaan elk blad, kleurt hij ze magenta in 3D en laat hij ze weg uit de tekeningen."
    },
    {
      "k": "img",
      "base": "blog/building-stair-en",
      "w": 1600,
      "h": 1125,
      "alt": "Doorsnede van de trap op de begane grond: een eerste trapdeel van negen treden met bordes, steunpunten, maten en genummerde staven Ø8, en het tweede trapdeel in grijs",
      "caption": "De trap op de begane grond: het eerste trapdeel met bordes, steunpunten en staven, en het tweede in grijs."
    },
    {
      "k": "p",
      "t": "Voor de fundering vergelijkt de app vijf varianten met dezelfde toelaatbare gronddruk. We voerden 150 kPa in, een aangenomen waarde: de echte komt uit het grondonderzoek. De twaalf losse poeren voldoen met 21,6 m³ beton, en strokenfunderingen met 47,5 m³. De funderingsplaat en de palen hebben met de standaardgegevens onderdelen die niet voldoen."
    },
    {
      "k": "img",
      "base": "blog/building-footings-en",
      "w": 1600,
      "h": 939,
      "alt": "Poerenblad met de toelaatbare gronddruk, de vergelijking van vijf funderingsvarianten en daarnaast de plattegrond met de wapeningsnetten van de twaalf poeren",
      "caption": "De vijf funderingen naast elkaar, en de wapening van de twaalf poeren in plattegrond. De variant die je overneemt, gaat naar het 3D-model, de buigstaat en de tekeningen."
    },
    {
      "k": "p",
      "t": "Naast CIRSOC 201 zijn er betonnormen voor de Verenigde Staten, de Europese Unie, het Verenigd Koninkrijk, Spanje, Italië, Brazilië, Mexico, Colombia, Chili, Peru, India, Turkije, Bangladesh en Indonesië. CIRSOC 201 en de Indiase IS 456 zijn vergeleken met gepubliceerde uitgewerkte voorbeelden. De andere hebben hun tests en wachten nog op die stap."
    },
    {
      "k": "h",
      "t": "5. De constructie- en wapeningstekeningen"
    },
    {
      "k": "p",
      "t": "Tekeningen stelt de bladen samen in A3, A1 of A0, met de niveaus en soorten onderdelen die je kiest, en downloadt ze in één zip: een DXF per blad en een PDF met alles. Wat zich herhaalt, wordt één keer getekend, met het aantal: de 48 kolomdelen passen in vier tekeningen en de twaalf poeren in zes. Dit gebouw leverde 27 A1-bladen op: 19 van balken en constructieplattegronden, drie van kolommen, drie van vloeren en twee van poeren."
    },
    {
      "k": "p",
      "t": "Het eerste blad geeft de materialen, de dekkingen en de verankerings- en overlappingslengten. Op de constructieplattegronden staat de wapening langs elke balk, en de funderingsplattegrond geeft de maten en het niveau van elke poer."
    },
    {
      "k": "img",
      "base": "blog/building-plan-sheet-en",
      "w": 1600,
      "h": 1125,
      "alt": "Geëxporteerde tekening: constructieplattegrond van Floor 1 met stramienlijnen, maten en de wapening langs elke balk",
      "caption": "Constructieplattegrond van Floor 1. Uitsnede van blad E-01, schaal 1:50."
    },
    {
      "k": "img",
      "base": "blog/building-foundation-sheet-en",
      "w": 1600,
      "h": 1160,
      "alt": "Geëxporteerde tekening: funderingsplattegrond met de stramienlijnen en de twaalf poeren, elk met afmetingen, niveau en maten vanaf het stramien",
      "caption": "Funderingsplattegrond, gemaatvoerd vanaf de stramienlijnen. Uitsnede van blad E-26, schaal 1:50."
    },
    {
      "k": "p",
      "t": "De balkenbladen bevatten het aanzicht, de staafuittrek, de doorsneden en de staafstaat."
    },
    {
      "k": "img",
      "base": "blog/building-beam-sheet-en",
      "w": 1600,
      "h": 919,
      "alt": "Geëxporteerde tekening: aanzicht van balk V5 met zijn beugels en de gemaatvoerde uittrek van de staven A tot en met E",
      "caption": "Aanzicht en staafuittrek van balk V5. Uitsnede van blad E-05, schaal 1:20."
    },
    {
      "k": "img",
      "base": "blog/building-bar-schedule-en",
      "w": 1600,
      "h": 778,
      "alt": "Geëxporteerde tekening: staafstaat van balk V5 met merk, diameter, schets, aantal, lengten en gewicht",
      "caption": "De staafstaat van dezelfde balk: 97,9 kg staal."
    },
    {
      "k": "p",
      "t": "Wat niet voldoet, blijft erbuiten. Bij het exporteren somde de app de zes trapdelen op en tekende hij ze niet. Zolang de module in de testfase is, staat die melding op elk blad naast het titelblok."
    },
    {
      "k": "p",
      "t": "De buigstaat brengt het hele gebouw samen: 11.007 kg staal in 9.337 staven, zonder de trappen, ongeveer 20 kg per vierkante meter. Met 10 % snijverlies is de bestelling 12.108 kg. Je exporteert hem naar CSV en naar BVBS, het formaat dat buigmachines lezen."
    },
    {
      "k": "h",
      "t": "Probeer het met een vergelijkbaar gebouw"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=pro-rc-four-storey",
      "label": "Open het gebouw in Stabileo PRO",
      "t": "De bibliotheek van Stabileo PRO bevat nog een betongebouw van vier bouwlagen, met de belastingen al gegenereerd. Open het, druk op Berekenen en ga verder in Betonbladen:"
    },
    {
      "k": "h",
      "t": "Wanneer CYPECAD de betere keuze blijft"
    },
    {
      "k": "ul",
      "items": [
        "Als je de resultaten zonder andere controle gaat gebruiken. Een interne controle vond fouten in de automatische belastinggeneratie en in het betonontwerp, en aan de correcties wordt nog gewerkt. De app meldt dit en vraagt om een onafhankelijke controle.",
        "Als je software nodig hebt die al tientallen jaren in gebruik is, of die is nagekeken door een onafhankelijke, erkende ingenieur. Die controle is nog niet gedaan.",
        "Als je moet weten hoe dicht de resultaten van de twee programma’s bij elkaar liggen. We hebben dit gebouw niet in CYPECAD berekend.",
        "Als je bureau CYPECAD-bestanden uitwisselt. Stabileo opent ze niet en schrijft ze niet.",
        "Als het gebouw erg groot is. De berekening draait in het geheugen van de browser, en een fijn net met veel windgevallen kan dat opgebruiken."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/under-audit.md",
      "label": "Automatische belastingen en betonontwerp onder controle",
      "t": "De openstaande fouten zijn gepubliceerd, één voor één:"
    },
    {
      "k": "note",
      "t": "CYPECAD is een handelsmerk van CYPE Ingenieros. Stabileo is niet verbonden aan of goedgekeurd door CYPE. Het gebouw op deze pagina en de bouwkundige tekening hebben we zelf gemaakt."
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
      "q": "Opent Stabileo CYPECAD-bestanden?",
      "a": "Nee. Het opent tekeningen in DXF en DWG, IFC-modellen, zijn eigen bestanden en een Excel-sjabloon. Om een gebouw over te zetten kun je van dezelfde bouwkundige plattegrond uitgaan."
    },
    {
      "q": "Geven Stabileo en CYPECAD dezelfde resultaten?",
      "a": "Dat hebben we niet gemeten. Voor het gebouw op deze pagina controleerden we het evenwicht met een handberekening en herhaalden we de berekening met een fijner net. Staafmodellen vergelijken we met andere programma’s op de pagina’s over STAAD.Pro en betrouwbaarheid."
    },
    {
      "q": "Wat doet de app zelf en wat beslis ik?",
      "a": "De app genereert de belastingen, rekent, stelt de wapening voor en maakt de tekeningen op. Jij bepaalt waar kolommen en balken komen, de doorsneden, de gegevens van het bouwwerk en de gronddruk, en jij neemt elke wapening over of past die aan."
    },
    {
      "q": "Kan ik de tekeningen inleveren zoals ze eruit komen?",
      "a": "Kijk ze eerst na, zoals bij elk programma. Nu dragen ze een melding dat de module in de testfase is, en de verantwoordelijkheid blijft bij de vakman die ze ondertekent."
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
