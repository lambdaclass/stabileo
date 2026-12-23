import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Integraties van Stabileo met andere rekenprogramma’s",
  "metaTitle": "Integraties: Stabileo met SAP2000, ETABS, STAAD.Pro, Revit, Tekla en IDEA StatiCa",
  "description": "Hoe Stabileo modellen uitwisselt met andere programma’s: bestanden heen en terug, live via Stabileo Connect en een second opinion op de resultaten.",
  "eyebrow": "Integraties",
  "lead": "Stabileo werkt naast de programma’s die uw team al gebruikt. Een model komt binnen uit een ander programma of gaat ernaar terug, per bestand of live, en de resultaten zijn te vergelijken met die van Stabileo. U vindt ze in PRO, onder Project › Koppelingen.",
  "blocks": [
    {
      "k": "table",
      "text": true,
      "caption": "Programma’s en hoe ze verbinden",
      "head": [
        "Programma",
        "Per bestand",
        "Live",
        "Wat er meegaat"
      ],
      "rows": [
        [
          "SAP2000",
          ".s2k heen en terug",
          "Via Stabileo Connect",
          "Het model; doorsneden en staafeindkrachten gaan terug; resultaten voor de second opinion"
        ],
        [
          "ETABS",
          ".e2k heen en terug",
          "Via Stabileo Connect",
          "Het model met zijn verdiepingen; resultaten voor de second opinion"
        ],
        [
          "STAAD.Pro",
          ".std heen en terug",
          "Via Stabileo Connect",
          "Het model; doorsneden en staafeindkrachten gaan terug"
        ],
        [
          "Revit",
          "Zijn export",
          "Revit-invoegtoepassing",
          "Het analysemodel"
        ],
        [
          "Tekla Structures",
          "Zijn export",
          "Tekla-brug",
          "Het analysemodel"
        ],
        [
          "IDEA StatiCa",
          "Verbindingen met hun krachten",
          "—",
          "De toetsen van de verbindingen komen terug, de afgekeurde eerst"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad",
          "SAF heen en terug",
          "—",
          "Het model"
        ],
        [
          "IFC 4",
          "Weergave voor constructieve analyse",
          "—",
          "Het model"
        ],
        [
          "Excel",
          "Werkbladen heen en terug",
          "—",
          "Het model en de resultaten"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Per bestand"
    },
    {
      "k": "p",
      "t": "Elk formaat loopt via één uitwisselingsmodel, in SI-eenheden met Z omhoog. Wat niet mee kan, wordt opgesomd voordat er iets in uw model wordt vervangen. Vloeren en wanden komen binnen als gemeshte schalen, en vlakbelastingen op vloeren blijven bij een update behouden."
    },
    {
      "k": "h",
      "t": "Live, via Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect is een kleine server die op uw Windows-computer draait, naast het programma en met de licentie ervan. Na het koppelen wordt een gekoppeld model alleen bijgewerkt met wat er veranderd is, en gaan doorsneden en staafeindkrachten terug. Er wordt niets verbonden voordat u het venster ervan opent."
    },
    {
      "k": "h",
      "t": "Een second opinion"
    },
    {
      "k": "p",
      "t": "Reken een model door dat uit SAP2000 of ETABS komt en vergelijk oplegreacties, verplaatsingen, staafkrachten, perioden en verdiepingsverplaatsingen met de eigen resultaten van dat programma. Elke groep krijgt de beoordeling overeenkomend (tot 2 %), dichtbij (tot 5 %) of afwijkend, elke rij leidt naar zijn knoop of staaf, en de vergelijking is als CSV te downloaden."
    },
    {
      "k": "note",
      "t": "De integraties zijn in bèta. Connect heeft nog geen ondertekend installatieprogramma, en de live adapters worden op Windows met elk programma gecontroleerd."
    }
  ],
  "faqTitle": "Veelgestelde vragen",
  "faq": []
};

export default body;
