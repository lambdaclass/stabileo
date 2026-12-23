import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Quelloffen und verbunden mit den Programmen, die Sie schon nutzen",
  "excerpt": "Stabileo öffnet jetzt Modelle aus SAP2000, ETABS, STAAD.Pro, Revit, Tekla und IDEA StatiCa und gibt sie zurück, per Datei oder live. Warum ein quelloffenes Programm mit kommerzieller Software sprechen muss und was das für ein Büro ändert.",
  "blocks": [
    {
      "k": "p",
      "t": "Ein Tragwerksbüro arbeitet selten mit nur einem Programm. Das Gebäude wird in einem modelliert, die Anschlüsse in einem anderen bemessen, die Pläne kommen aus einem dritten, und der Prüfer rechnet oft mit einem vierten nach. Ein neues Werkzeug, das mit den anderen nicht spricht, fügt eine weitere Kopie des Modells hinzu, die von Hand abgeglichen werden muss, und über diese Kopie kommen die Fehler herein."
    },
    {
      "k": "p",
      "t": "Deshalb tauscht Stabileo, das kostenlos und quelloffen ist, jetzt Modelle mit den Programmen aus, die Büros täglich nutzen: STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures und IDEA StatiCa, dazu SAF und IFC für den Rest. Ein Modell kommt herein, wird in Stabileo berechnet und nachgewiesen und geht mit seinen Querschnitten und Stabendkräften zurück."
    },
    {
      "k": "img",
      "base": "blog/interop-links",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO, Bereich Projekt, mit einer berechneten Stahlhalle in der 3D-Ansicht. Die Karte Verbindungen listet STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures und IDEA StatiCa, mit Schaltflächen, um ein Modell aus einem anderen Programm zu öffnen, ein Modell für ein anderes Programm zu exportieren, sich live zu verbinden und eine zweite Meinung einzuholen.",
      "caption": "Die Karte Verbindungen in PRO › Projekt: per Datei, live oder als zweite Meinung zu den Ergebnissen."
    },
    {
      "k": "h",
      "t": "Offen und verbunden"
    },
    {
      "k": "p",
      "t": "Weil Stabileo quelloffen ist, kann jeder nachlesen, was sein Solver berechnet und wie: Alles steht im Code und in den Tests. Die Verbindung mit geschlossenen Programmen macht das im Arbeitsalltag nützlich. Ein Büro muss nicht seine ganze Arbeitsweise auf ein neues Programm umstellen, um eine zweite Berechnung zu bekommen, die es Zeile für Zeile lesen kann."
    },
    {
      "k": "h",
      "t": "Eine zweite Meinung zum selben Modell"
    },
    {
      "k": "p",
      "t": "Der direkteste Nutzen ist die zweite Meinung. Ein Modell aus SAP2000 oder ETABS wird in Stabileo erneut berechnet, und seine Auflagerkräfte, Verschiebungen, Schnittgrößen, Perioden und Geschossverschiebungen werden Zeile für Zeile mit den Ergebnissen des Programms selbst verglichen. Jeder konsistente öffentliche SAP2000-Export, den wir geprüft haben, stimmt innerhalb von 0,3 % überein. Wo beide abweichen, führt die Zeile zum Knoten oder zum Stab."
    },
    {
      "k": "table",
      "caption": "Mit echten Daten geprüft",
      "head": [
        "Was",
        "Wert"
      ],
      "rows": [
        [
          "Von Bentley veröffentlichte STAAD.Pro-Beispiele, geprüft",
          "7"
        ],
        [
          "Größte Abweichung der Auflagerkräfte in diesen Beispielen (%)",
          "1"
        ],
        [
          "Größte Abweichung bei konsistenten öffentlichen SAP2000-Exporten (%)",
          "0,3"
        ],
        [
          "Zweite Meinung gilt als übereinstimmend bis (%)",
          "2"
        ],
        [
          "Zweite Meinung gilt als nah bis (%)",
          "5"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Per Datei oder live"
    },
    {
      "k": "p",
      "t": "Jeder Austausch läuft über ein gemeinsames Modell in SI-Einheiten, und was nicht übertragen werden kann, wird aufgelistet, bevor etwas ersetzt wird. Mit Stabileo Connect, einem kleinen Windows-Programm, das neben Ihren Programmen läuft, ist die Verbindung live: Eine Aktualisierung bringt nur die Änderungen, die Sie annehmen, in einem einzigen Rückgängig-Schritt."
    },
    {
      "k": "p",
      "t": "Die Integrationen sind in der Beta und kostenlos, während wir jede mit den echten Programmen prüfen."
    },
    {
      "k": "link",
      "slug": "/integrations",
      "t": "Alle Programme, wie jede Verbindung funktioniert und was geplant ist:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Wie wir die Ergebnisse des Solvers prüfen:"
    }
  ]
};

export default body;
