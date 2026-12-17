import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Baunormen aus aller Welt, geprüft mit denen, die sie anwenden",
  "excerpt": "Damit Stabileo in anderen Ländern rechnen kann, braucht es die Norm jedes Landes. Wir zeigen, wie wir sie aufnehmen, wie wir jeden Wert prüfen und warum die abschließende Prüfung Lehrstühle und Ingenieure aus dem jeweiligen Land übernehmen sollen.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo erzeugt die Lasten und führt die Bemessungsnachweise mit der Norm des Projekts. Heute ist das CIRSOC: ständige Lasten und Nutzlasten, Wind, Schnee, Erdbeben und Temperatur sowie die Bemessung nach CIRSOC 201 und 301. Damit eine Ingenieurin in Mexiko, in der Türkei oder in Indonesien es genauso nutzen kann, braucht es ihre Norm, und daran arbeiten wir."
    },
    {
      "k": "h",
      "t": "Die meisten Normen haben eine Mutternorm"
    },
    {
      "k": "p",
      "t": "Bevor wir Code schreiben, erheben wir, welche Norm in jedem Land gilt und woher sie stammt. Die meisten leiten sich von wenigen Mutternormen ab: ASCE 7 für Lasten, ACI 318 für Stahlbeton, AISC 360 für Stahl und die Eurocodes. CIRSOC 201-2025 folgt ACI 318-19, CIRSOC 101 und 102 folgen ASCE 7-22, und CIRSOC 301 folgt AISC 360."
    },
    {
      "k": "p",
      "t": "Das gibt der Arbeit eine Reihenfolge. Sobald das Rechenprogramm die Mutternorm beherrscht, ist jede abgeleitete Norm vor allem ein Datenprofil: die Beiwerte, Tabellen und Verfahren, die sich unterscheiden. Wo eine Norm schweigt, ergänzt das Programm aus der Mutternorm und zeigt an, woher jeder Wert stammt."
    },
    {
      "k": "img",
      "base": "blog/codes-lineage",
      "w": 1600,
      "h": 720,
      "alt": "Diagramm mit fünf Mutternormen links (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990 bis 1998 und EN 1992-1-1) und rechts davon jeweils die davon abgeleiteten nationalen Normen mit Ländercode, darunter die argentinischen CIRSOC-Normen.",
      "caption": "Einige nationale Normen und die Mutternorm, von der sie ganz oder teilweise abgeleitet sind. Die argentinischen in Blau."
    },
    {
      "k": "h",
      "t": "Jeder Wert mit Abschnitt und drei Quellen"
    },
    {
      "k": "p",
      "t": "Jeder Beiwert, den Stabileo verwendet, trägt den Abschnitt, aus dem er stammt, und wird in drei Quellen bestätigt, eine davon der amtliche Text oder der Rechtsakt, der ihn in Kraft setzt. Jede Formel hat einen aus dem Text geschriebenen Test mit der Abschnittsnummer im Namen. Wenn zwei Quellen nicht übereinstimmen, bleibt der Wert als vorläufig markiert, bis die Abweichung geklärt ist."
    },
    {
      "k": "p",
      "t": "Bei dieser Prüfung kam Unerwartetes heraus. Die Ausgaben 2005 von CIRSOC 101, 102, 201 und 301 lassen sich kostenlos auf der Website des INTI herunterladen. Und mehrere Normen anderer Länder sind in den letzten zwei Jahren in neuer Ausgabe erschienen, etwa die chilenische Windnorm (NCh 432:2025) oder die Norm der Dominikanischen Republik, die seit 2026 ASCE 7-22 folgt."
    },
    {
      "k": "h",
      "t": "Wo wir stehen"
    },
    {
      "k": "table",
      "caption": "Die Normen jeder Familie und ihr Stand.",
      "head": [
        "Familie",
        "Normen",
        "Stand"
      ],
      "rows": [
        [
          "Argentinien",
          "CIRSOC 101, 102, 104, 201 und 301, INPRES-CIRSOC 103",
          "Heute in Stabileo"
        ],
        [
          "Vereinigte Staaten",
          "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
          "In Entwicklung"
        ],
        [
          "Europa und Vereinigtes Königreich",
          "EN 1990, 1991, 1992, 1993 und 1998, mit den britischen Nationalen Anhängen",
          "In Entwicklung"
        ],
        [
          "Türkei",
          "TS 500, TS 498, TBDY 2018",
          "In Entwicklung"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Außerdem haben wir dokumentiert, was im übrigen Lateinamerika, in Asien, im Nahen Osten, in Afrika, Kanada und Ozeanien gilt: welche Norm in Kraft ist, von welcher Mutternorm sie stammt und was für die Umsetzung fehlt. Die Normen in Entwicklung kommen zu Stabileo, sobald sie dieselben Tests bestehen wie CIRSOC."
    },
    {
      "k": "h",
      "t": "Prüfen müssen andere"
    },
    {
      "k": "p",
      "t": "Ob eine Norm richtig umgesetzt ist, muss jemand bestätigen, der sie nicht geschrieben hat. Deshalb haben wir für alle Normen denselben Satz von Referenzfällen aufgebaut: ein Bürogeschoss, Wind auf ein niedriges Gebäude, Schnee auf ein Dach, ein dreigeschossiger Stahlbetonrahmen unter Erdbeben, ein Stahlbetonbalken und eine Stütze, Stahlstäbe und zwei Anschlüsse."
    },
    {
      "k": "p",
      "t": "Ein Fall gilt als geprüft, wenn ihn zwei Mitwirkende aus verschiedenen Organisationen nachrechnen. Ein Beiwert oder ein Tabellenwert muss exakt übereinstimmen; für alles andere gelten die Toleranzen der Tabelle. Ist eine Abweichung größer, suchen wir ihre Ursache in den Eingaben, der Formel, dem Rechenbeispiel oder dem Normtext, statt die Toleranz zu erweitern."
    },
    {
      "k": "table",
      "caption": "Toleranzen, ab denen ein Fall als geprüft gilt.",
      "head": [
        "Größe",
        "Toleranz, %"
      ],
      "rows": [
        [
          "Eine Last, eine Schnittgröße oder ein Widerstand",
          "0,5"
        ],
        [
          "Ein Ergebnis des ganzen Tragwerks",
          "1"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Wir suchen vor allem Lehrstühle, die die Norm ihres Landes unterrichten, weil sie Rechenbeispiele haben und Studierende, die die Berechnungen wiederholen können. Außerdem Ingenieurbüros, die täglich damit arbeiten, und die Gremien, die sie verfassen. Jede Mitwirkung wird im Test des Falls festgehalten, mit der Organisation als Quelle."
    },
    {
      "k": "p",
      "t": "Wenn Sie mit einer dieser Normen lehren oder rechnen und mitmachen möchten, schreiben Sie uns."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Wie wir die Ergebnisse des Solvers prüfen:"
    },
    {
      "k": "link",
      "slug": "verificacion-flexion-cirsoc-201",
      "t": "Ein durchgerechneter Nachweis nach CIRSOC 201:"
    }
  ]
};

export default body;
