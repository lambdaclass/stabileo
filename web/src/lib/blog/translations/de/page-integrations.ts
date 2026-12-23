import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Integrationen von Stabileo mit anderen Statikprogrammen",
  "metaTitle": "Integrationen: Stabileo mit SAP2000, ETABS, STAAD.Pro, Revit, Tekla und IDEA StatiCa",
  "description": "Wie Stabileo Modelle mit anderen Programmen austauscht: Dateien hin und zurück, live über Stabileo Connect und eine zweite Meinung zu den Ergebnissen.",
  "eyebrow": "Integrationen",
  "lead": "Stabileo arbeitet neben den Programmen, die Ihr Team schon nutzt. Ein Modell kommt aus einem anderen Programm herein oder geht dorthin zurück, per Datei oder live, und seine Ergebnisse lassen sich mit denen von Stabileo vergleichen. Sie finden sie in PRO unter Projekt › Verknüpfungen.",
  "blocks": [
    {
      "k": "table",
      "text": true,
      "caption": "Programme und wie sie verbunden werden",
      "head": [
        "Programm",
        "Per Datei",
        "Live",
        "Was übertragen wird"
      ],
      "rows": [
        [
          "SAP2000",
          ".s2k hin und zurück",
          "Über Stabileo Connect",
          "Das Modell; Querschnitte und Stabendkräfte gehen zurück; Ergebnisse für die zweite Meinung"
        ],
        [
          "ETABS",
          ".e2k hin und zurück",
          "Über Stabileo Connect",
          "Das Modell mit seinen Geschossen; Ergebnisse für die zweite Meinung"
        ],
        [
          "STAAD.Pro",
          ".std hin und zurück",
          "Über Stabileo Connect",
          "Das Modell; Querschnitte und Stabendkräfte gehen zurück"
        ],
        [
          "Revit",
          "Sein Export",
          "Revit-Add-in",
          "Das Analysemodell"
        ],
        [
          "Tekla Structures",
          "Sein Export",
          "Tekla-Brücke",
          "Das Analysemodell"
        ],
        [
          "IDEA StatiCa",
          "Anschlüsse mit ihren Schnittgrößen",
          "—",
          "Die Anschlussnachweise kommen zurück, die nicht erfüllten zuerst"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad",
          "SAF hin und zurück",
          "—",
          "Das Modell"
        ],
        [
          "IFC 4",
          "Ansicht für die Tragwerksanalyse",
          "—",
          "Das Modell"
        ],
        [
          "Excel",
          "Tabellen hin und zurück",
          "—",
          "Das Modell und die Ergebnisse"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Per Datei"
    },
    {
      "k": "p",
      "t": "Jedes Format läuft über ein gemeinsames Austauschmodell, in SI-Einheiten mit Z nach oben. Was nicht übertragen werden kann, wird aufgelistet, bevor etwas in Ihrem Modell ersetzt wird. Decken und Wände kommen als vernetzte Schalen an, und Flächenlasten auf Decken bleiben beim Aktualisieren erhalten."
    },
    {
      "k": "h",
      "t": "Live, über Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect ist ein kleiner Server, der auf Ihrem Windows-Rechner neben dem Programm und mit dessen Lizenz läuft. Nach der Kopplung aktualisiert sich ein verknüpftes Modell nur um das, was sich geändert hat, und Querschnitte und Stabendkräfte gehen zurück. Nichts verbindet sich, bevor Sie den zugehörigen Dialog öffnen."
    },
    {
      "k": "h",
      "t": "Eine zweite Meinung"
    },
    {
      "k": "p",
      "t": "Rechnen Sie ein Modell aus SAP2000 oder ETABS und vergleichen Sie Auflagerkräfte, Verschiebungen, Schnittgrößen, Perioden und Geschossverschiebungen mit den Ergebnissen des Programms selbst. Jede Gruppe wird als übereinstimmend (bis 2 %), nah (bis 5 %) oder abweichend bewertet, jede Zeile führt zu ihrem Knoten oder Stab, und der Vergleich lässt sich als CSV herunterladen."
    },
    {
      "k": "note",
      "t": "Die Integrationen sind in der Beta. Connect hat noch keinen signierten Installer, und die Live-Adapter werden unter Windows mit jedem Programm geprüft."
    }
  ],
  "faqTitle": "Häufige Fragen",
  "faq": []
};

export default body;
