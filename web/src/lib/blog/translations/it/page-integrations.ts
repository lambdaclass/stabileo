import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Integrazioni di Stabileo con altri programmi di calcolo",
  "metaTitle": "Integrazioni: Stabileo con SAP2000, ETABS, STAAD.Pro, Revit, Tekla e IDEA StatiCa",
  "description": "Come Stabileo scambia modelli con altri programmi: file di andata e ritorno, collegamento in tempo reale con Stabileo Connect e una seconda opinione.",
  "eyebrow": "Integrazioni",
  "lead": "Stabileo lavora accanto ai programmi che il tuo team usa già. Un modello arriva da un altro programma o vi torna, via file o in tempo reale, e i suoi risultati si possono confrontare con quelli di Stabileo. Si trovano in PRO, in Progetto › Collegamenti.",
  "blocks": [
    {
      "k": "table",
      "text": true,
      "caption": "Programmi e modo di collegamento",
      "head": [
        "Programma",
        "Via file",
        "In tempo reale",
        "Cosa viaggia"
      ],
      "rows": [
        [
          "SAP2000",
          ".s2k andata e ritorno",
          "Con Stabileo Connect",
          "Il modello; tornano sezioni e sforzi alle estremità; risultati per la seconda opinione"
        ],
        [
          "ETABS",
          ".e2k andata e ritorno",
          "Con Stabileo Connect",
          "Il modello con i suoi piani; risultati per la seconda opinione"
        ],
        [
          "STAAD.Pro",
          ".std andata e ritorno",
          "Con Stabileo Connect",
          "Il modello; tornano sezioni e sforzi alle estremità"
        ],
        [
          "Revit",
          "La sua esportazione",
          "Componente aggiuntivo di Revit",
          "Il modello analitico"
        ],
        [
          "Tekla Structures",
          "La sua esportazione",
          "Ponte con Tekla",
          "Il modello analitico"
        ],
        [
          "IDEA StatiCa",
          "Collegamenti con i loro sforzi",
          "—",
          "Tornano le verifiche dei collegamenti, prima quelle non soddisfatte"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad",
          "SAF andata e ritorno",
          "—",
          "Il modello"
        ],
        [
          "IFC 4",
          "Vista di analisi strutturale",
          "—",
          "Il modello"
        ],
        [
          "Excel",
          "Fogli andata e ritorno",
          "—",
          "Il modello e i risultati"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Via file"
    },
    {
      "k": "p",
      "t": "Ogni formato passa per uno stesso modello di scambio, in unità SI con Z verso l’alto. Ciò che non può passare viene elencato prima di sostituire qualsiasi cosa nel tuo modello. Solai e pareti arrivano come gusci meshati, e i carichi di superficie sui solai si conservano negli aggiornamenti."
    },
    {
      "k": "h",
      "t": "In tempo reale, con Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect è un piccolo server che gira sul tuo computer Windows, accanto al programma e con la sua licenza. Una volta associato, un modello collegato si aggiorna solo con ciò che è cambiato, e tornano sezioni e sforzi alle estremità. Nulla si collega finché non apri la sua finestra."
    },
    {
      "k": "h",
      "t": "Una seconda opinione"
    },
    {
      "k": "p",
      "t": "Risolvi un modello che arriva da SAP2000 o ETABS e confronta reazioni, spostamenti, sforzi nelle aste, periodi e spostamenti di interpiano con i risultati del programma stesso. Ogni famiglia è classificata come concorde (fino al 2 %), vicina (fino al 5 %) o diversa, ogni riga porta al suo nodo o alla sua asta, e il confronto si scarica come CSV."
    },
    {
      "k": "note",
      "t": "Le integrazioni sono in beta. Connect non ha ancora un programma di installazione firmato, e gli adattatori in tempo reale si stanno verificando con ogni programma su Windows."
    }
  ],
  "faqTitle": "Domande frequenti",
  "faq": []
};

export default body;
