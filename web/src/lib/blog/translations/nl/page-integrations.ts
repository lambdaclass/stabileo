import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Integraties van Stabileo met andere rekenprogramma’s",
  "metaTitle": "Integraties: Stabileo met SAP2000, ETABS, STAAD.Pro, Revit, Tekla en IDEA StatiCa",
  "description": "Hoe Stabileo modellen uitwisselt met andere programma’s: bestanden heen en terug, live via Stabileo Connect en een second opinion op de resultaten.",
  "eyebrow": "Integraties",
  "lead": "Stabileo werkt naast de programma’s die uw team al gebruikt. Een model komt binnen uit een ander programma of gaat ernaar terug, per bestand of live, en de resultaten zijn te vergelijken met die van Stabileo. U vindt ze in PRO, onder Project › Koppelingen.",
  "blocks": [
    {
      "k": "h",
      "t": "Nu beschikbaar"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Wat elk programma uitwisselt, per bestand en live",
      "head": [
        "Programma",
        "Per bestand",
        "Live",
        "Wat er meegaat"
      ],
      "rows": [
        [
          "STAAD.Pro",
          ".std heen en terug",
          "OpenSTAAD, via Stabileo Connect",
          "Het model; doorsneden en staafeindkrachten gaan terug"
        ],
        [
          "SAP2000",
          ".s2k en .$2k heen en terug",
          "CSI-API, via Stabileo Connect",
          "Het model; doorsneden, staafeindkrachten en resultaten voor de second opinion"
        ],
        [
          "ETABS",
          ".e2k en .$et heen en terug",
          "CSI-API, via Stabileo Connect",
          "Het model met verdiepingen, schijven en massabron; resultaten voor de second opinion"
        ],
        [
          "Revit 2024–2027",
          "Zijn export, als .json",
          "Revit-invoegtoepassing",
          "Het analysemodel; doorsneden en staafeindkrachten gaan terug"
        ],
        [
          "Tekla Structures 2024–2026",
          "Zijn export, als .json",
          "Tekla-brug",
          "Het analysemodel; doorsneden en staafeindkrachten gaan terug"
        ],
        [
          "IDEA StatiCa",
          "—",
          "Via Stabileo Connect",
          "Verbindingen gaan mee met hun krachten; de CBFEM-toetsen komen terug, de afgekeurde eerst"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
          "SAF (.xlsx) heen en terug",
          "—",
          "Het model"
        ],
        [
          "IFC 4",
          "Weergave voor constructieve analyse, heen en terug",
          "—",
          "Het model"
        ],
        [
          "Excel",
          "Werkbladen heen en terug",
          "—",
          "Het model en de resultaten"
        ],
        [
          "DXF",
          "Plattegronden en portalen, inlezen",
          "—",
          "De geometrie om op te modelleren"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Waar u ze vindt"
    },
    {
      "k": "p",
      "t": "Open in PRO het onderdeel Project. De kaart Koppelingen onder Importeren/Exporteren somt de programma’s op en noemt bij een gekoppeld project het programma en het document. Erin staan drie groepen: per bestand, live en resultaten vergelijken. Er gebeurt niets voordat u op een knop drukt."
    },
    {
      "k": "h",
      "t": "Per bestand"
    },
    {
      "k": "p",
      "t": "Elk formaat loopt via één uitwisselingsmodel, in SI-eenheden met Z omhoog. Wat niet mee kan, wordt opgesomd voordat er iets wordt vervangen, en Ctrl+Z haalt het vorige model terug. Vloeren en wanden komen binnen als gemeshte schalen, en vlakbelastingen op vloeren worden verdiepingsbelastingen die bij een update behouden blijven."
    },
    {
      "k": "h",
      "t": "Live, via Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect is een klein Windows-programma dat naast uw programma’s draait, met hun licenties, en alleen op uw eigen computer luistert. De browser koppelt via een zescijferige code die één keer geldt. Een gekoppeld project bewaart de id’s van het andere programma, een update past alleen de gekozen wijzigingen toe in één ongedaan-maakstap, en doorsneden en staafeindkrachten gaan terug nadat u de lijst met wijzigingen hebt aanvaard. Elke adapter controleert zichzelf en zegt wat er moet worden aangepast, en Connect wordt pas benaderd als u het venster ervan opent."
    },
    {
      "k": "h",
      "t": "Een second opinion"
    },
    {
      "k": "p",
      "t": "Reken een model door dat uit SAP2000 of ETABS komt en vergelijk oplegreacties, voetreactie, verplaatsingen, krachten op dezelfde punten, perioden en verdiepingsverplaatsingen met de eigen resultaten van dat programma, gelezen uit een werkblad, een tabelexport, afgedrukte tabellen of live via Connect. Elke groep krijgt de beoordeling overeenkomend (tot 2 %), dichtbij (tot 5 %) of afwijkend, elke rij leidt naar zijn knoop of staaf, en de vergelijking is als CSV te downloaden."
    },
    {
      "k": "h",
      "t": "Getoetst aan echte gegevens"
    },
    {
      "k": "ul",
      "items": [
        "De zeven STAAD.Pro-voorbeelden die Bentley publiceert: totalen gelijk aan de evenwichtscontrole van STAAD zelf, en oplegreacties binnen 1 %.",
        "Openbare SAP2000-exports: elke consistente export komt binnen 0,3 % overeen met Stabileo.",
        "De tekenafspraak tussen de CSI-programma’s en Stabileo, met echte resultaten getoetst voor alle zes krachten."
      ]
    },
    {
      "k": "h",
      "t": "Gepland"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Wat er volgt, en wat er telkens voor nodig is",
      "head": [
        "Integratie",
        "Stand",
        "Wat er nodig is"
      ],
      "rows": [
        [
          "Stabileo Connect",
          "In voorbereiding",
          "Een ondertekend installatieprogramma, een downloadpagina en wederzijdse authenticatie tussen Connect en de browser"
        ],
        [
          "Rhino (.3dm)",
          "In beoordeling",
          "Rhino-modellen openen als geometrie om te analyseren"
        ],
        [
          "RFEM",
          "Gepland, live",
          "De API-licentie van Dlubal; nu gaan RFEM-modellen via SAF"
        ],
        [
          "RAM Structural System",
          "Gepland",
          "Een uitwisseling via ISM"
        ],
        [
          "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
          "In test",
          "Elke live adapter op Windows getoetst aan het echte programma"
        ]
      ]
    },
    {
      "k": "note",
      "t": "De integraties zijn in bèta en voorlopig gratis."
    },
    {
      "k": "link",
      "slug": "/mcp",
      "t": "Om vanuit Claude, Codex of Cursor een berekening te vragen:"
    }
  ],
  "faqTitle": "Veelgestelde vragen",
  "faq": []
};

export default body;
