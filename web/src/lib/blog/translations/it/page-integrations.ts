import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Integrazioni di Stabileo con altri programmi di calcolo",
  "metaTitle": "Integrazioni: Stabileo con SAP2000, ETABS, STAAD.Pro, Revit, Tekla e IDEA StatiCa",
  "description": "Come Stabileo scambia modelli con altri programmi: file di andata e ritorno, collegamento in tempo reale con Stabileo Connect e una seconda opinione.",
  "eyebrow": "Integrazioni",
  "lead": "Stabileo lavora accanto ai programmi che il tuo team usa già. Un modello arriva da un altro programma o vi torna, via file o in tempo reale, e i suoi risultati si possono confrontare con quelli di Stabileo. Si trovano in PRO, in Progetto › Collegamenti.",
  "blocks": [
    {
      "k": "h",
      "t": "Disponibili oggi"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Cosa scambia ogni programma, via file e in tempo reale",
      "head": [
        "Programma",
        "Via file",
        "In tempo reale",
        "Cosa viaggia"
      ],
      "rows": [
        [
          "STAAD.Pro",
          ".std andata e ritorno",
          "OpenSTAAD, con Stabileo Connect",
          "Il modello; tornano sezioni e sforzi alle estremità"
        ],
        [
          "SAP2000",
          ".s2k e .$2k andata e ritorno",
          "API CSI, con Stabileo Connect",
          "Il modello; sezioni, sforzi alle estremità e risultati per la seconda opinione"
        ],
        [
          "ETABS",
          ".e2k e .$et andata e ritorno",
          "API CSI, con Stabileo Connect",
          "Il modello con piani, diaframmi e origine delle masse; risultati per la seconda opinione"
        ],
        [
          "Revit 2024–2027",
          "La sua esportazione, in .json",
          "Componente aggiuntivo di Revit",
          "Il modello analitico; tornano sezioni e sforzi alle estremità"
        ],
        [
          "Tekla Structures 2024–2026",
          "La sua esportazione, in .json",
          "Ponte con Tekla",
          "Il modello analitico; tornano sezioni e sforzi alle estremità"
        ],
        [
          "IDEA StatiCa",
          "—",
          "Con Stabileo Connect",
          "I collegamenti escono con i loro sforzi; tornano le verifiche CBFEM, prima quelle non soddisfatte"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
          "SAF (.xlsx) andata e ritorno",
          "—",
          "Il modello"
        ],
        [
          "IFC 4",
          "Vista di analisi strutturale, andata e ritorno",
          "—",
          "Il modello"
        ],
        [
          "Excel",
          "Fogli andata e ritorno",
          "—",
          "Il modello e i risultati"
        ],
        [
          "DXF",
          "Piante e telai, in ingresso",
          "—",
          "La geometria su cui modellare"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Dove trovarle"
    },
    {
      "k": "p",
      "t": "In PRO, apri Progetto. La scheda Collegamenti, sotto Importa/Esporta, elenca i programmi e, se il progetto è collegato, nomina il programma e il documento. Dentro ci sono tre gruppi: via file, in tempo reale e confronta i risultati. Nulla parte finché non premi un pulsante."
    },
    {
      "k": "h",
      "t": "Via file"
    },
    {
      "k": "p",
      "t": "Ogni formato passa per uno stesso modello di scambio, in unità SI con Z verso l’alto. Ciò che non può passare viene elencato prima di sostituire qualsiasi cosa, e Ctrl+Z riporta il modello che avevi. Solai e pareti arrivano come gusci meshati, e i carichi di superficie sui solai diventano carichi di piano che si conservano negli aggiornamenti."
    },
    {
      "k": "h",
      "t": "In tempo reale, con Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect è un piccolo programma Windows che gira accanto ai tuoi programmi, con le loro licenze, e ascolta solo sul tuo computer. Il browser si associa con un codice di sei cifre valido una sola volta. Un progetto collegato conserva gli identificativi dell’altro programma, un aggiornamento applica solo le modifiche che scegli in un unico passo di annullamento, e sezioni e sforzi alle estremità tornano dopo che hai accettato l’elenco delle modifiche. Ogni adattatore si controlla da solo e dice cosa correggere, e Connect viene contattato solo quando apri la sua finestra."
    },
    {
      "k": "h",
      "t": "Una seconda opinione"
    },
    {
      "k": "p",
      "t": "Risolvi un modello che arriva da SAP2000 o ETABS e confronta reazioni, reazione alla base, spostamenti, sforzi nelle stesse stazioni, periodi e spostamenti di interpiano con i risultati del programma stesso, letti da un foglio, da un’esportazione di tabelle, da tabelle stampate o in tempo reale con Connect. Ogni famiglia è classificata come concorde (fino al 2 %), vicina (fino al 5 %) o diversa, ogni riga porta al suo nodo o alla sua asta, e il confronto si scarica come CSV."
    },
    {
      "k": "h",
      "t": "Verificato su dati reali"
    },
    {
      "k": "ul",
      "items": [
        "I sette esempi di STAAD.Pro pubblicati da Bentley: totali uguali alla verifica statica dello stesso STAAD, e reazioni entro l’1 %.",
        "Esportazioni pubbliche di SAP2000: ogni esportazione coerente concorda con Stabileo entro lo 0,3 %.",
        "La convenzione dei segni tra i programmi CSI e Stabileo, verificata con risultati reali per tutti e sei gli sforzi."
      ]
    },
    {
      "k": "h",
      "t": "Previste"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Cosa arriva dopo, e cosa serve a ciascuna",
      "head": [
        "Integrazione",
        "Stato",
        "Cosa serve"
      ],
      "rows": [
        [
          "Stabileo Connect",
          "In preparazione",
          "Un programma di installazione firmato, una pagina di download e l’autenticazione reciproca tra Connect e il browser"
        ],
        [
          "Rhino (.3dm)",
          "In revisione",
          "Aprire modelli Rhino come geometria da analizzare"
        ],
        [
          "RFEM",
          "Prevista, in tempo reale",
          "La licenza API di Dlubal; oggi i modelli RFEM passano per SAF"
        ],
        [
          "RAM Structural System",
          "Prevista",
          "Uno scambio tramite ISM"
        ],
        [
          "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
          "In prova",
          "Ogni adattatore in tempo reale verificato con il programma reale su Windows"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Le integrazioni sono in beta e per ora gratuite."
    },
    {
      "k": "link",
      "slug": "/mcp",
      "t": "Per chiedere un calcolo da Claude, Codex o Cursor:"
    }
  ],
  "faqTitle": "Domande frequenti",
  "faq": []
};

export default body;
