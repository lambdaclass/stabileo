import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Integrationen von Stabileo mit anderen Statikprogrammen",
  "metaTitle": "Integrationen: Stabileo mit SAP2000, ETABS, STAAD.Pro, Revit, Tekla und IDEA StatiCa",
  "description": "Wie Stabileo Modelle mit anderen Programmen austauscht: Dateien hin und zurück, live über Stabileo Connect und eine zweite Meinung zu den Ergebnissen.",
  "eyebrow": "Integrationen",
  "lead": "Stabileo arbeitet neben den Programmen, die Ihr Team schon nutzt. Ein Modell kommt aus einem anderen Programm herein oder geht dorthin zurück, per Datei oder live, und seine Ergebnisse lassen sich mit denen von Stabileo vergleichen. Sie finden sie in PRO unter Projekt › Verknüpfungen.",
  "blocks": [
    {
      "k": "h",
      "t": "Heute verfügbar"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Was jedes Programm austauscht, per Datei und live",
      "head": [
        "Programm",
        "Per Datei",
        "Live",
        "Was übertragen wird"
      ],
      "rows": [
        [
          "STAAD.Pro",
          ".std hin und zurück",
          "OpenSTAAD, über Stabileo Connect",
          "Das Modell; Querschnitte und Stabendkräfte gehen zurück"
        ],
        [
          "SAP2000",
          ".s2k und .$2k hin und zurück",
          "CSI-API, über Stabileo Connect",
          "Das Modell; Querschnitte, Stabendkräfte und Ergebnisse für die zweite Meinung"
        ],
        [
          "ETABS",
          ".e2k und .$et hin und zurück",
          "CSI-API, über Stabileo Connect",
          "Das Modell mit Geschossen, Scheiben und Massenquelle; Ergebnisse für die zweite Meinung"
        ],
        [
          "Revit 2024–2027",
          "Sein Export, als .json",
          "Revit-Add-in",
          "Das Analysemodell; Querschnitte und Stabendkräfte gehen zurück"
        ],
        [
          "Tekla Structures 2024–2026",
          "Sein Export, als .json",
          "Tekla-Brücke",
          "Das Analysemodell; Querschnitte und Stabendkräfte gehen zurück"
        ],
        [
          "IDEA StatiCa",
          "—",
          "Über Stabileo Connect",
          "Anschlüsse gehen mit ihren Schnittgrößen hinaus; die CBFEM-Nachweise kommen zurück, die nicht erfüllten zuerst"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
          "SAF (.xlsx) hin und zurück",
          "—",
          "Das Modell"
        ],
        [
          "IFC 4",
          "Ansicht für die Tragwerksanalyse, hin und zurück",
          "—",
          "Das Modell"
        ],
        [
          "Excel",
          "Tabellen hin und zurück",
          "—",
          "Das Modell und die Ergebnisse"
        ],
        [
          "DXF",
          "Grundrisse und Rahmen, herein",
          "—",
          "Die Geometrie, auf der modelliert wird"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Wo sie zu finden sind"
    },
    {
      "k": "p",
      "t": "Öffnen Sie in PRO den Bereich Projekt. Die Karte Verknüpfungen unter Import/Export listet die Programme auf und nennt bei einem verknüpften Projekt Programm und Dokument. Darin gibt es drei Gruppen: per Datei, live und Ergebnisse vergleichen. Nichts läuft, bevor Sie eine Schaltfläche drücken."
    },
    {
      "k": "h",
      "t": "Per Datei"
    },
    {
      "k": "p",
      "t": "Jedes Format läuft über ein gemeinsames Austauschmodell, in SI-Einheiten mit Z nach oben. Was nicht übertragen werden kann, wird aufgelistet, bevor etwas ersetzt wird, und Strg+Z holt das vorherige Modell zurück. Decken und Wände kommen als vernetzte Schalen an, und Flächenlasten auf Decken werden zu Geschosslasten, die beim Aktualisieren erhalten bleiben."
    },
    {
      "k": "h",
      "t": "Live, über Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect ist ein kleines Windows-Programm, das neben Ihren Programmen mit deren Lizenzen läuft und nur auf Ihrem eigenen Rechner lauscht. Der Browser wird über einen sechsstelligen Code gekoppelt, der nur einmal gilt. Ein verknüpftes Projekt speichert die Kennungen des anderen Programms, eine Aktualisierung übernimmt nur die gewählten Änderungen in einem einzigen Rückgängig-Schritt, und Querschnitte und Stabendkräfte gehen zurück, nachdem Sie die Änderungsliste angenommen haben. Jeder Adapter prüft sich selbst und sagt, was zu korrigieren ist, und Connect wird erst kontaktiert, wenn Sie seinen Dialog öffnen."
    },
    {
      "k": "h",
      "t": "Eine zweite Meinung"
    },
    {
      "k": "p",
      "t": "Rechnen Sie ein Modell aus SAP2000 oder ETABS und vergleichen Sie Auflagerkräfte, Fußpunktreaktion, Verschiebungen, Schnittgrößen an denselben Stellen, Perioden und Geschossverschiebungen mit den Ergebnissen des Programms selbst, gelesen aus einer Tabelle, einem Tabellenexport, gedruckten Tabellen oder live über Connect. Jede Gruppe wird als übereinstimmend (bis 2 %), nah (bis 5 %) oder abweichend bewertet, jede Zeile führt zu ihrem Knoten oder Stab, und der Vergleich lässt sich als CSV herunterladen."
    },
    {
      "k": "h",
      "t": "Mit realen Daten geprüft"
    },
    {
      "k": "ul",
      "items": [
        "Die sieben von Bentley veröffentlichten STAAD.Pro-Beispiele: Summen gleich der Gleichgewichtsprüfung von STAAD selbst, Auflagerkräfte innerhalb von 1 %.",
        "Öffentliche SAP2000-Exporte: Jeder konsistente Export stimmt innerhalb von 0,3 % mit Stabileo überein.",
        "Die Vorzeichenkonvention zwischen den CSI-Programmen und Stabileo, mit realen Ergebnissen für alle sechs Schnittgrößen geprüft."
      ]
    },
    {
      "k": "h",
      "t": "Geplant"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Was als Nächstes kommt und was jeweils fehlt",
      "head": [
        "Integration",
        "Stand",
        "Was fehlt"
      ],
      "rows": [
        [
          "Stabileo Connect",
          "In Vorbereitung",
          "Ein signierter Installer, eine Download-Seite und gegenseitige Authentifizierung zwischen Connect und Browser"
        ],
        [
          "Rhino (.3dm)",
          "In Prüfung",
          "Rhino-Modelle als Geometrie zur Berechnung öffnen"
        ],
        [
          "RFEM",
          "Geplant, live",
          "Die API-Lizenz von Dlubal; heute gehen RFEM-Modelle über SAF"
        ],
        [
          "RAM Structural System",
          "Geplant",
          "Ein Austausch über ISM"
        ],
        [
          "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
          "Im Test",
          "Jeder Live-Adapter unter Windows mit dem echten Programm geprüft"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Die Integrationen sind in der Beta und vorerst kostenlos."
    },
    {
      "k": "link",
      "slug": "/mcp",
      "t": "Um eine Berechnung aus Claude, Codex oder Cursor anzufordern:"
    }
  ],
  "faqTitle": "Häufige Fragen",
  "faq": []
};

export default body;
