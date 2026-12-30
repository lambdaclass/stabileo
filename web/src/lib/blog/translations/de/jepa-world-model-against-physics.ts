import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Ein JEPA-Weltmodell schlägt die Physik nicht, wenn Nachweise billig und exakt sind",
  "excerpt": "Wir haben ein JEPA-Weltmodell trainiert, das beim Entwurf von Stahl-Dachbindern helfen sollte. Eine einfache physikalische Schätzung und ein schneller Solver waren gleich gut oder besser. Was wir getestet haben, was funktioniert hat und wo Lernen noch helfen kann.",
  "blocks": [
    {
      "k": "p",
      "t": "JEPA (joint embedding predictive architecture) trainiert ein Netz darauf, eine interne Darstellung dessen vorherzusagen, was als Nächstes kommt, statt jedes Detail davon. Wir wollten wissen, ob ein so trainiertes Modell einem Programm hilft, leichtere Stahldächer zu entwerfen. In unseren Tests hat es die einfache Physik nicht geschlagen. Wir haben die Forschung archiviert, und nichts von ihrem Code steckt in Stabileo."
    },
    {
      "k": "img",
      "base": "blog/jepa-design-path",
      "w": 1600,
      "h": 1000,
      "alt": "Liniendiagramm des eingebauten Stahls in Kilogramm nach jeder von 16 Änderungen an einem Paar Dachbinder. Es beginnt bei 9.031 kg, erreicht bei Änderung 6 den Höchstwert von 9.417 kg und endet bei 8.847 kg.",
      "caption": "Ein aufgezeichneter Entwurfsweg: eingebauter Stahl (kg) nach jeder Änderung. Er muss erst schwerer werden, bevor er leichter wird. Synthetische Lasten."
    },
    {
      "k": "h",
      "t": "Die Frage"
    },
    {
      "k": "p",
      "t": "Eine Entwurfssuche probiert viele kleine Änderungen an einem Tragwerk aus: ein dickeres Rohr, ein Verband weniger. Jede Änderung muss geprüft werden. Kann ein gelerntes Modell das Ergebnis vorhersagen, kann die Suche ihre Prüfungen für die besten Kandidaten verwenden. Das lohnt sich nur, wenn die Vorhersage besser ist als das, was einfache Physik schon liefert, oder wenn eine Prüfung teuer ist."
    },
    {
      "k": "h",
      "t": "Wie wir getestet haben"
    },
    {
      "k": "ul",
      "items": [
        "Die Tragwerke waren synthetische Stahldächer aus Binderpaaren mit erzeugten Lasten.",
        "Das JEPA-Modell lernte, eine physikalische Schätzung zu korrigieren. Wir haben es mit dieser Schätzung allein verglichen und mit derselben Korrektur, die ohne JEPA direkt auf den Fehler trainiert wurde.",
        "Die Testdächer kamen im Training nicht vor.",
        "Der Rust-Solver von Stabileo hat die ausgewählten Entwürfe unabhängig nachgerechnet."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
      "label": "Archivierte Forschung",
      "t": "Code, Daten und Ergebnisse sind unter einem Tag archiviert und werden nicht gepflegt:"
    },
    {
      "k": "h",
      "t": "Die Vorhersagen wurden kaum besser"
    },
    {
      "k": "p",
      "t": "Eine falsche Freigabe ist der gefährliche Fehler: Die Vorhersage sagt, ein Entwurf besteht, und der Solver sagt, er versagt. Bei 653.280 Kombinationen von Änderungen senkte JEPA die falschen Freigaben von 7.101 auf 6.924. Dieselbe Korrektur, direkt trainiert, senkte sie auf 6.907. Beide lehnten auch etwas mehr Entwürfe ab, die bestehen."
    },
    {
      "k": "table",
      "caption": "Falsche Vorhersagen bei 653.280 Kombinationen",
      "head": [
        "Vorhersage",
        "Falsche Freigaben",
        "Falsche Ablehnungen"
      ],
      "rows": [
        [
          "Nur Physik",
          "7.101",
          "1.743"
        ],
        [
          "Physik + direkte Korrektur",
          "6.907",
          "1.779"
        ],
        [
          "Physik + JEPA-Korrektur",
          "6.924",
          "1.831"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L87-L98",
      "label": "Hybridstudie",
      "t": "Der vollständige Vergleich mit seinen Kontrollen:"
    },
    {
      "k": "h",
      "t": "Auch ausgefeiltere Suchen halfen nicht"
    },
    {
      "k": "p",
      "t": "Bei 96 neuen Dächern bekam jedes Verfahren 32 Prüfungen. Zwei Suchen nutzten dieselben JEPA-Vorhersagen: eine Baumsuche (PUCT, die Art, die AlphaZero verwendet) und eine Bestensuche, die immer den aussichtsreichsten Kandidaten nimmt. Der Baum gewann 1-mal, erreichte 75-mal Gleichstand und verlor 20-mal. Die Bestensuche sparte im Mittel 789,02 kg eingekauften Stahl mit JEPA-Vorhersagen und 789,44 kg mit Physik allein."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L169-L186",
      "label": "Ergebnisse von Baum- und Bestensuche",
      "t": "Die 96 Dächer, Verfahren für Verfahren:"
    },
    {
      "k": "p",
      "t": "In einer anderen Studie mit 96 Binderpaaren versetzte die Suche jeweils einen Verband. Dieser Planer lernte eine Strategie und nutzte kein JEPA. Eine einfache Regel sparte etwas mehr Stahl als er: am Ende mit dem größeren Diagonalrohr beginnen. Gefunden haben wir die Regel, indem wir der gelernten Strategie zugesehen haben."
    },
    {
      "k": "table",
      "caption": "Mittlere Einsparung an eingebautem Stahl je Paar, mit 48 Prüfungen",
      "head": [
        "Verfahren",
        "Einsparung (kg)"
      ],
      "rows": [
        [
          "Einfache Regel",
          "57,95"
        ],
        [
          "Gelernter Planer",
          "56,66"
        ],
        [
          "Gelernte Baumsuche",
          "48,26"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L77-L117",
      "label": "Verbandsstudie",
      "t": "Wie die Verbände wandern und was jede Suche gekostet hat:"
    },
    {
      "k": "h",
      "t": "Was funktioniert hat"
    },
    {
      "k": "p",
      "t": "Einen Entwurf zuerst schwerer werden lassen. Bei 42 der 43 Binderpaare, die sich verbessern ließen, fügte jeder zulässige Weg zu einem leichteren Entwurf zuerst Stahl hinzu. Das gilt für unsere Schritte von je einem Stab und unser Bemessungsverfahren."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L1-L24",
      "label": "Erst schwerer, dann leichter",
      "t": "Die Wege und ihre Höchstwerte:"
    },
    {
      "k": "p",
      "t": "Eine exakte Suche in guter Reihenfolge. Bei einer 30-m-Halle haben wir 33 Verbandsanordnungen nach Gewicht sortiert und zuerst den Windsog geprüft. Die Suche fand dieselbe leichteste Anordnung wie die Prüfung aller, mit 6 Berechnungen statt 66. Die mittlere Zeit (Median) sank von 1.356 ms auf 97 ms. Ein neuronales Netz ist nicht beteiligt."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md#L91",
      "label": "Verbandssuche für die Halle",
      "t": "Die Anordnungen und die Zeiten:"
    },
    {
      "k": "p",
      "t": "Stahl für viele Dächer gemeinsam einkaufen. Gemeinsam genutzte 12-m-Rohre für 1.000 Dächer senkten die Bestellung um 239,9 t gegenüber getrennten Bestellungen, und Gruppen von 16 Dächern behielten 74 % dieser Einsparung. Die Reserve zählt. In diesem Lauf erhöhte die Neubemessung für 5 % mehr Last die gemeinsame Bestellung auf 10.088,9 t, gegenüber 10.089,6 t für die ursprünglichen getrennten Bestellungen. Das zehrte fast die ganze Einsparung auf."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
      "label": "Studie zu gemeinsamen Bestellungen",
      "t": "Die Bestellungen nach Gruppengröße und der 5-%-Test:"
    },
    {
      "k": "p",
      "t": "Lernen nahe am Knicken. In einer späteren Studie korrigierte ein anderes Netz ein stärkeres physikalisches Modell. Es ist kein JEPA. Bei Dächern nahe am Knicken senkte es die falschen Vorhersagen über Bestehen oder Versagen von 1,388 % auf 0,427 %. Mit 12 vollständigen Prüfungen je Dach wurden die Entwürfe dadurch nicht messbar leichter. Unsere spätere Auswertung legt nahe, dass die Prüfungen selbst die Vorhersagen korrigieren."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#L68-L92",
      "label": "Änderungsfolgen und Knicken",
      "t": "Beide Ergebnisse mit ihren Intervallen:"
    },
    {
      "k": "h",
      "t": "Grenzen"
    },
    {
      "k": "ul",
      "items": [
        "Die Binder haben ideale Gelenke, und die meisten Stäbe tragen nur Normalkraft.",
        "Die Berechnung ist linear. Sie enthält einen linearen Knickfaktor, aber kein nichtlineares Verhalten.",
        "Kein Entwurf wurde nach einer Norm nachgewiesen. Anschlüsse und Bauzustände fehlen.",
        "Dächer und Lasten sind synthetisch. Die Ergebnisse gelten für diese Generatoren und diese Zahl von Prüfungen."
      ]
    },
    {
      "k": "note",
      "t": "Diese Entwürfe sind Forschungsbeispiele. Verwenden Sie sie nicht für Fertigung oder Bau."
    },
    {
      "k": "h",
      "t": "Wo ein solches Modell helfen kann"
    },
    {
      "k": "p",
      "t": "Eine statische Prüfung dieser Dächer dauert Millisekunden und ist für das Modell exakt, eine Vorhersage kann also wenig sparen. Wir glauben, dass Lernen dort bessere Chancen hat, wo eine Prüfung langsam oder das reale Tragwerk unsicher ist. Diese Fälle haben wir nicht getestet:"
    },
    {
      "k": "ul",
      "items": [
        "Nichtlineare und seismische Zeitverlaufsberechnung, bei der jeder Lauf langsam ist.",
        "Bauwerksüberwachung, bei der Sensoren viele Daten und wenige Beispiele für Schäden liefern."
      ]
    },
    {
      "k": "p",
      "t": "Die Verbandssuche und der gemeinsame Zuschnitt können als Funktionen von Stabileo zurückkommen, neu gebaut auf der Rust-Engine und mit Normnachweisen. Bis dahin bleiben sie im Archiv."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Wie wir die Ergebnisse des Solvers prüfen:"
    }
  ]
};

export default body;
