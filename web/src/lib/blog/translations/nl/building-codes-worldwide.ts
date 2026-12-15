import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Bouwvoorschriften van over de hele wereld, geverifieerd met de mensen die ze gebruiken",
  "excerpt": "Om Stabileo in andere landen te laten werken, heeft het de bouwvoorschriften van elk land nodig. Zo voegen we ze toe, zo controleren we elke waarde, en daarom willen we dat de laatste verificatie wordt gedaan door leerstoelen van universiteiten en ingenieurs in elk land.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo genereert belastingen en voert toetsingen uit met de voorschriften van het project. Vandaag zijn dat de CIRSOC-voorschriften: permanente en veranderlijke belastingen, wind, sneeuw, seismische en thermische acties, en het dimensioneren van onderdelen met CIRSOC 201 en 301. Wil een ingenieur in Mexico, Turkije of Indonesië het op dezelfde manier gebruiken, dan heeft Stabileo zijn voorschriften nodig, en daar werken we aan."
    },
    {
      "k": "h",
      "t": "De meeste voorschriften hebben een moedervoorschrift"
    },
    {
      "k": "p",
      "t": "Voordat we code schreven, brachten we in kaart welk bouwvoorschrift in elk land geldt en waar het vandaan komt. De meeste zijn afgeleid van een paar moedervoorschriften: ASCE 7 voor belastingen, ACI 318 voor beton, AISC 360 voor staal, en de Eurocodes. CIRSOC 201-2025 volgt ACI 318-19, CIRSOC 101 en 102 volgen ASCE 7-22, en CIRSOC 301 volgt AISC 360."
    },
    {
      "k": "p",
      "t": "Dat bepaalt de volgorde van het werk. Zodra de solver het moedervoorschrift uitvoert, is elk afgeleid voorschrift vooral een gegevensprofiel: de factoren, tabellen en procedures die verschillen. Waar een voorschrift niets zegt, vult het programma het gat aan vanuit het moedervoorschrift en vermeldt het waar elke waarde vandaan komt."
    },
    {
      "k": "img",
      "base": "blog/codes-lineage",
      "w": 1600,
      "h": 720,
      "alt": "Diagram met links vijf moedervoorschriften (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990 tot 1998 en EN 1992-1-1) en rechts van elk de nationale voorschriften die ervan zijn afgeleid, met hun landcodes, waaronder de Argentijnse CIRSOC-voorschriften.",
      "caption": "Enkele nationale voorschriften en het moedervoorschrift waarvan ze geheel of gedeeltelijk zijn afgeleid. De Argentijnse staan in blauw."
    },
    {
      "k": "h",
      "t": "Elke waarde met haar artikel en drie bronnen"
    },
    {
      "k": "p",
      "t": "Elke factor die Stabileo gebruikt draagt het artikel waaruit hij komt en is bevestigd in drie bronnen, waarvan één de officiële tekst of het juridische instrument is dat hem van kracht maakt. Elke formule heeft een test die uit de tekst is geschreven, met het artikelnummer in de naam. Als twee bronnen het oneens zijn, blijft de waarde als voorlopig gemarkeerd tot het verschil is opgelost."
    },
    {
      "k": "p",
      "t": "Die controle bracht dingen aan het licht die we niet verwachtten. De edities van 2005 van CIRSOC 101, 102, 201 en 301 zijn gratis te downloaden van de website van INTI. En verschillende voorschriften in andere landen kregen de afgelopen twee jaar een nieuwe editie, zoals het windvoorschrift van Chili (NCh 432:2025) of het voorschrift van de Dominicaanse Republiek, dat in 2026 overstapte op ASCE 7-22."
    },
    {
      "k": "h",
      "t": "Waar we staan"
    },
    {
      "k": "table",
      "caption": "De voorschriften in elke familie en hun status.",
      "head": [
        "Familie",
        "Voorschriften",
        "Status"
      ],
      "rows": [
        [
          "Argentinië",
          "CIRSOC 101, 102, 104, 201 en 301, INPRES-CIRSOC 103",
          "Vandaag in Stabileo"
        ],
        [
          "Verenigde Staten",
          "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
          "In ontwikkeling"
        ],
        [
          "Europa en het Verenigd Koninkrijk",
          "EN 1990, 1991, 1992, 1993 en 1998, met de Britse nationale bijlagen",
          "In ontwikkeling"
        ],
        [
          "Turkije",
          "TS 500, TS 498, TBDY 2018",
          "In ontwikkeling"
        ]
      ]
    },
    {
      "k": "p",
      "t": "We hebben ook gedocumenteerd wat er geldt in de rest van Latijns-Amerika, Azië, het Midden-Oosten, Afrika, Canada en Oceanië: welk voorschrift van toepassing is, van welk moedervoorschrift het komt en wat er nodig is om het te implementeren. De voorschriften in ontwikkeling komen in Stabileo zodra ze dezelfde tests doorstaan als CIRSOC."
    },
    {
      "k": "h",
      "t": "De verificatie moet van anderen komen"
    },
    {
      "k": "p",
      "t": "Of een voorschrift goed is geïmplementeerd, moet worden bevestigd door iemand die het niet heeft geschreven. Daarom hebben we voor elk voorschrift één set referentiegevallen gemaakt: een kantoorvloer, wind op een laag gebouw, sneeuw op een dak, een betonnen raamwerk van drie verdiepingen onder aardbeving, een betonnen ligger en kolom, stalen onderdelen en twee verbindingen."
    },
    {
      "k": "p",
      "t": "Een geval telt als geverifieerd wanneer twee medewerkers van verschillende organisaties het reproduceren. Een factor of een tabelwaarde moet precies kloppen; voor al het andere gelden de toleranties uit de tabel. Is een verschil groter, dan zoeken we de oorzaak in de invoer, de formule, het uitgewerkte voorbeeld of de tekst van het voorschrift, in plaats van de tolerantie te verruimen."
    },
    {
      "k": "table",
      "caption": "Toleranties om een geval als geverifieerd te laten tellen.",
      "head": [
        "Grootheid",
        "Tolerantie, %"
      ],
      "rows": [
        [
          "Een belasting, een kracht of een sterkte",
          "0,5"
        ],
        [
          "Een resultaat van de hele constructie",
          "1"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Bovenal zoeken we leerstoelen van universiteiten die het voorschrift van hun land onderwijzen, omdat zij uitgewerkte voorbeelden hebben en studenten die de berekeningen kunnen herhalen. Ook ingenieursbureaus die het elke dag gebruiken, en de organen die het schrijven. Elke samenwerking wordt vastgelegd in de test van het geval, met de organisatie als bron."
    },
    {
      "k": "p",
      "t": "Geef je les of ontwerp je met een van deze voorschriften en wil je meedoen, schrijf ons dan."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Hoe we de resultaten van de solver controleren:"
    },
    {
      "k": "link",
      "slug": "verificacion-flexion-cirsoc-201",
      "t": "Een uitgewerkte toetsing volgens CIRSOC 201:"
    }
  ]
};

export default body;
