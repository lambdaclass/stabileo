import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Hoe zeg je het in jouw land? Regionale taalvarianten in Stabileo",
  "excerpt": "Beton heet hormigón in Buenos Aires en concreto in Lima. In Stabileo kies je nu naast de taal de variant van je land, en we publiceren de woordenlijst erachter, opgebouwd uit officiële documenten van elk land.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo spreekt zestien talen, maar een taal wordt niet overal hetzelfde gesproken. Een tekening uit Buenos Aires zegt hormigón, platea en columna; een uit Lima concreto, losa de cimentación en columna; een uit Madrid hormigón, losa de cimentación en pilar. Wie in Londen ontwerpt, schrijft storey en centre, wie in Chicago ontwerpt story en center. Vanaf deze versie kies je de variant van je land, en het programma noemt de dingen zoals ze daar heten."
    },
    {
      "k": "img",
      "base": "language-variant-settings",
      "w": 1600,
      "h": 942,
      "alt": "Instellingen van Stabileo: in het onderdeel Algemeen toont de taalkeuze Español en rechts daarvan staat de variantkeuze open met zeven landen, elk met zijn vlag: Argentinië (standaard), Uruguay, Chili, Peru, Colombia, Mexico en Spanje.",
      "caption": "De variantkeuze staat rechts van de taal, in de instellingen en in de bovenste balk. Ze verschijnt alleen bij talen met varianten.",
      "cutout": true
    },
    {
      "k": "h",
      "t": "Zo kies je hem"
    },
    {
      "k": "ul",
      "items": [
        "Open de instellingen, onderdeel Algemeen. Rechts van de taal staat een tweede keuzelijst met de landen van die taal, elk met zijn vlag. Dezelfde keuzelijst staat naast de taal in de bovenste balk.",
        "Spaans heeft zeven varianten: Argentinië, de standaard, Uruguay, Chili, Peru, Colombia, Mexico en Spanje. Engels heeft er vijf: de Verenigde Staten, de standaard, het Verenigd Koninkrijk, Canada, India en Australië. Portugees heeft er twee: Brazilië, de standaard, en Portugal.",
        "Wat verandert, is de naam van de dingen: hormigón of concreto, platea of losa de cimentación, Britse of Amerikaanse spelling, ficheiro of arquivo. Getallen, eenheden, normen en resultaten blijven gelijk.",
        "De keuze wordt per taal onthouden. Heb je nog nooit gekozen, dan begint Stabileo met het land dat je browser opgeeft en, als dat land niet in de lijst staat, met de standaardvariant."
      ]
    },
    {
      "k": "h",
      "t": "De woordenlijst tussen landen"
    },
    {
      "k": "glossary",
      "t": "Kies een taal om per begrip te zien welk woord elk land gebruikt. Het gemarkeerde woord wijkt af van wat de meeste landen zeggen; eronder staan andere gangbare woorden.",
      "main": "Belangrijkste verschillen",
      "secondary": "Kleinere verschillen",
      "concept": "Begrip",
      "sources": "Bronnen per land",
      "words": "getelde woorden",
      "suggest": "Stel een woord uit jouw land voor",
      "codes": "norm",
      "site": "bouwdocument"
    },
    {
      "k": "note",
      "t": "Een streepje betekent dat de tot nu toe verzamelde documenten geen van de kandidaten gebruiken. Het betekent niet dat het begrip daar geen naam heeft: juist daar hebben we hulp nodig."
    },
    {
      "k": "h",
      "t": "Hoe we hem hebben opgebouwd"
    },
    {
      "k": "p",
      "t": "Voor elk land verzamelden we officiële documenten in twee lagen: eerst de rekennormen, waarvan de termen op tekeningen en in berekeningen verplicht zijn; daarna openbare bestekken, aanbestedingsstukken en prijslijsten, waarin de dagelijkse bouwplaatswoordenschat staat die de normen niet gebruiken. We haalden de tekst eruit en telden elke kandidaatterm per land, in voorkomens per 100.000 woorden. Een term wint in een land als hij overheerst in de officiële bronnen en geen secundaire bron hem tegenspreekt."
    },
    {
      "k": "table",
      "caption": "Tot nu toe getelde documenten",
      "head": [
        "Taal",
        "Landen",
        "Documenten",
        "Woorden"
      ],
      "rows": [
        [
          "Spaans",
          "7",
          "31",
          "1 869 528"
        ],
        [
          "Engels",
          "5",
          "8",
          "388 018"
        ],
        [
          "Portugees",
          "2",
          "8",
          "155 474"
        ],
        [
          "Frans",
          "3",
          "4",
          "123 225"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Woorden die van betekenis veranderen"
    },
    {
      "k": "ul",
      "items": [
        "Zuncho is in de Argentijnse CIRSOC de spiraalwapening en in Spanje de ringbalk van een metselwerkmuur.",
        "Solera is in Chili de trottoirband, in Peru de ringbalk en in Spanje de vloer op grondslag.",
        "First floor is in de Verenigde Staten en Canada de begane grond, en in het Verenigd Koninkrijk de verdieping erboven.",
        "In het Frans delen de documenten uit Frankrijk, Senegal en Burkina Faso bijna al hun vakwoorden, dus houdt de toepassing voorlopig één Frans aan. De verschillen zitten in een paar bouwplaatswoorden, zoals de betonblok of de dakgoot."
      ]
    },
    {
      "k": "h",
      "t": "Wat er nog ontbreekt, en hoe je kunt helpen"
    },
    {
      "k": "p",
      "t": "Sommige landen zijn nog dun gedekt. Uruguay heeft geen vrij toegankelijke rekennorm, dus zijn termen komen uit bouwdocumenten; Peru steunt op de ontwerpen uit 2019 van zijn normen; voor Mexico ontbreekt nog de betonnorm; en er zijn nog geen documenten uit Québec of uit Portugeestalig Afrika. Vakmensen en gereedschap, zoals de metselaar, de uitvoerder of de vlechter, komen in officiële documenten nauwelijks voor."
    },
    {
      "k": "p",
      "t": "Zegt men het in jouw land anders, gebruik dan de knop onder de woordenlijst. Elk voorstel wordt getoetst aan minstens twee onafhankelijke bronnen voordat het in de toepassing komt, en de woordenlijst wordt bij elke versie bijgewerkt."
    },
    {
      "k": "link",
      "slug": "building-codes-worldwide",
      "t": "Hoe Stabileo omgaat met de normen van elk land:"
    }
  ]
};

export default body;
