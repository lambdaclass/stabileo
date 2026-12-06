import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Die 19 Forschungsartikel von Stabileo, einer nach dem anderen erklärt",
  "excerpt": "Wir haben 19 Artikel zur Strukturmechanik veröffentlicht: über 500 Seiten, geprüft mit Beweisen in Lean 4, mit 149 aufgezeichneten Erdbeben und in einem Fall mit dem Stabileo-Rechenkern. Hier jeder in wenigen Worten, mit dem Link zum vollständigen Artikel.",
  "blocks": [
    {
      "k": "p",
      "t": "Am 5. Dezember haben wir die 19 Artikel veröffentlicht, an denen Federico Carrone, Bautista Chesta und Diego Kingston von der Ingenieurfakultät der Universität Buenos Aires und von Stabileo gearbeitet haben. Sie sind frei zugänglich unter CC BY 4.0, und jeder hat einen eigenen Zenodo-Eintrag mit dem PDF, dem Code und den Daten, um ihn nachzuvollziehen. In diesem Beitrag stellen wir sie einzeln und in wenigen Worten vor, damit jede Leserin und jeder Leser den passenden findet."
    },
    {
      "k": "img",
      "base": "blog/research-papers-one-by-one",
      "w": 1600,
      "h": 720,
      "alt": "Neunzehn nummerierte Karten von 01 bis 19 in zwei Reihen, jede mit der Hauptabbildung ihres Artikels; Karte 04 ist rot hervorgehoben.",
      "caption": "Die 19 Artikel, jeder mit seiner Hauptabbildung. Artikel 04 lief auf dem Stabileo-Solver."
    },
    {
      "k": "h",
      "t": "Wie umfangreich sie sind"
    },
    {
      "k": "p",
      "t": "Zusammen kommen die 19 auf 441 Manuskriptseiten und 79 Seiten Ergänzungsmaterial. Der längste, über den Kollaps von Rahmen unter zufälliger Anregung, hat 88 Seiten, die kürzesten 6. Jeder greift eine konkrete Frage des Tragwerksentwurfs auf und führt sie zu einer Antwort, die sich beweisen und erneut berechnen lässt."
    },
    {
      "k": "h",
      "t": "Wie wir sie geprüft haben"
    },
    {
      "k": "p",
      "t": "Mathematische Prüfung. 15 der 19 haben eine eigene Lean-4-Bibliothek. Lean ist eine Sprache, in der der Computer jeden Schritt eines Beweises nachprüft. Insgesamt sind es 18 Bibliotheken mit mehr als 62.000 Zeilen, und keine lässt einen Schritt unbewiesen (null sorry). Was nicht formalisiert ist, wird im Manuskript von Hand bewiesen, und jeder Artikel sagt, welcher Teil welcher ist."
    },
    {
      "k": "p",
      "t": "Numerische Prüfung. Die Ergebnisse werden mit unabhängigen Skripten neu berechnet, in mehreren Fällen mit Intervallarithmetik bis zu 80 Stellen. Die meisten Erdbebenstudien verwenden 149 aufgezeichnete Bodenbewegungen aus 21 Erdbeben zwischen 1999 und 2023. Die Artikel 04 und 19 werden zusätzlich mit OpenSees verglichen, einem unabhängigen und in der Forschung weit verbreiteten Programm für Erdbebenberechnungen."
    },
    {
      "k": "p",
      "t": "Mit dem Stabileo-Rechenkern. Artikel 04 hat 99.028 nichtlineare dynamische Berechnungen auf dem Stabileo-Solver durchgeführt. Dieser Solver stimmte in 47 von 48 Kontrollfällen mit OpenSees überein, und die einzige Abweichung war ein Fehler in OpenSees selbst, den wir gemeldet haben. Der Solver ist inzwischen Teil des Stabileo-Rechenkerns."
    },
    {
      "k": "table",
      "caption": "Die 19 Artikel in Zahlen.",
      "head": [
        "Was",
        "Anzahl"
      ],
      "rows": [
        [
          "Artikel",
          "19"
        ],
        [
          "Manuskriptseiten",
          "441"
        ],
        [
          "Seiten Ergänzungsmaterial",
          "79"
        ],
        [
          "Lean-4-Bibliotheken",
          "18"
        ],
        [
          "Aufgezeichnete Bodenbewegungen",
          "149"
        ],
        [
          "Erdbeben, aus denen sie stammen",
          "21"
        ],
        [
          "Nichtlineare Berechnungen auf dem Stabileo-Solver (Artikel 04)",
          "99.028"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Es sind Preprints: Sie haben noch kein Peer-Review einer Fachzeitschrift durchlaufen. Jeder Artikel nennt die Zeitschrift, bei der er eingereicht werden soll."
    },
    {
      "k": "h",
      "t": "Die 19, einer nach dem anderen"
    },
    {
      "k": "p",
      "t": "Jeder in wenigen Worten. Der Link führt zu seiner Seite auf stabileo.com, mit der vollständigen Erklärung, der Hauptabbildung und dem PDF des Artikels; 14 haben außerdem einen Simulator, um das Ergebnis im Browser auszuprobieren."
    },
    {
      "k": "h",
      "t": "Erdbeben und Kollaps von Rahmen"
    },
    {
      "k": "research",
      "paper": "01",
      "label": "Das erste Fließen stellt die Uhr des Kollapses",
      "t": "Ein Rahmen mit hoher Schwerelast hat weniger Reserve, als wir der Duktilität zuschreiben: Unter schwacher, langer Anregung kommt der Kollaps auf derselben Zeitskala wie das erste Fließen."
    },
    {
      "k": "research",
      "paper": "03",
      "label": "Ein vollkommen starrer Fuß ist unter Erdbeben keine sichere Vereinfachung",
      "t": "Eine vollkommen starre Einspannung des Rahmens anzunehmen, liegt nicht immer auf der sicheren Seite: Sie ändert die Energie bis zum Kollaps und kann sogar den erwarteten Mechanismus umkehren."
    },
    {
      "k": "research",
      "paper": "04",
      "label": "Wie Stahlrahmen nicht oben kollabieren",
      "t": "Biegesteife Stahlrahmen, die mit der Kraftverteilung nach ASCE 7-22 bemessen sind, kollabieren meist in den oberen Geschossen. Mit einer geschlossenen Querkraft-Hüllkurve sinken die Kollapse in der oberen Hälfte von 73,2 % auf 3,4 %, bei 1,3 % weniger Stahl."
    },
    {
      "k": "research",
      "paper": "05",
      "label": "Wann die äquivalente Linearisierung die Erdbebenenergie falsch einschätzt, und in welche Richtung",
      "t": "Einen nichtlinearen Dämpfer durch einen äquivalenten linearen zu ersetzen, wie es üblich ist, irrt um einen exakten Faktor: auf der sicheren Seite bei Reibung, auf der unsicheren bei überlinearen Dämpfern."
    },
    {
      "k": "research",
      "paper": "09",
      "label": "Eine beweisbare Obergrenze für das Kollapsrisiko oberhalb der Energiebarriere",
      "t": "Unterhalb einer bestimmten Erdbebenenergie kann ein Tragwerk nicht kollabieren. Darüber beschränkt der Artikel das Kollapsrisiko und zeigt, dass die üblichen Fragilitätskurven es falsch verorten."
    },
    {
      "k": "h",
      "t": "Benachbarte Gebäude und Torsion"
    },
    {
      "k": "research",
      "paper": "17",
      "label": "Wie weit sich zwei Gebäude unter einem Bemessungsspektrum auseinanderbewegen können",
      "t": "Berechnet exakt, wie weit sich zwei benachbarte Gebäude auf demselben Baugrund voneinander entfernen können, und wo die SRSS-Regel von ASCE 7-22 und Eurocode 8 für die Erdbebenfuge nicht ausreicht."
    },
    {
      "k": "research",
      "paper": "19",
      "label": "Warum Gebäude mit gleicher Periode trotzdem zusammenstoßen können",
      "t": "Zwei gleiche Gebäude nebeneinander schwingen gemeinsam. Fließt aber eines und das andere nicht, überschreitet ihr Abstand im untersuchten Fall die SRSS-Regel bei mehr als der Hälfte von 149 aufgezeichneten Erdbeben."
    },
    {
      "k": "research",
      "paper": "18",
      "label": "Anregung in zwei Richtungen und Torsion im Grundriss: ein früher Arbeitsentwurf",
      "t": "Schranken für die Erdbebenenergie, die Gebäude zum Kollaps bringt, die in zwei Richtungen zugleich fließen oder sich im Grundriss verdrehen. Es ist ein früher Entwurf, der unsere interne Prüfung noch nicht durchlaufen hat."
    },
    {
      "k": "h",
      "t": "Erdbebenisolierung und kippende Blöcke"
    },
    {
      "k": "research",
      "paper": "06",
      "label": "Wann Hin-und-her-Kippeln einen einzigen Stoß schlägt",
      "t": "Sucht die Bodenbewegung, die einen kippelnden Block mit der geringsten Energie umwirft. Nimmt ihm jeder Aufprall mindestens die Hälfte der Geschwindigkeit, reicht ein einziger Stoß; sonst wirft ihn wiederholtes Kippeln mit viel weniger um."
    },
    {
      "k": "research",
      "paper": "07",
      "label": "Der Faktor zwei, den die äquivalente Dämpfung übersieht",
      "t": "Bei einem Reibungspendellager liefert die übliche Schätzung mit äquivalenter Dämpfung etwa die Hälfte der Erdbebenenergie, die tatsächlich nötig ist, um es bis zu seinem Grenzweg zu bringen."
    },
    {
      "k": "research",
      "paper": "16",
      "label": "Was es einen Isolator kostet, das Erdbeben zu spät zu sehen",
      "t": "Ein aktiver Erdbebenisolator, der das Beben nicht vorhersehen kann, muss viel stärker bremsen, und mit jeder Verzögerung, so kurz sie sei, gibt es eine Fugenbreite, unterhalb derer der Anprall an die Wand unvermeidlich ist."
    },
    {
      "k": "h",
      "t": "Plastizität, Reibung und Böden"
    },
    {
      "k": "research",
      "paper": "02",
      "label": "Spielt es eine Rolle, ob man einen Stab vor oder nach der Suche nach seiner schlimmsten Anregung starr macht?",
      "t": "Fragt, ob es darauf ankommt, einen Stab vor oder nach der Suche nach der schädlichsten Anregung als starr-plastisch zu idealisieren. Er beweist, wann beides übereinstimmt, und findet einen Mechanismus, der es trennt."
    },
    {
      "k": "research",
      "paper": "10",
      "label": "Wenn mehr Reibung eine sichere Schranke fallen lässt",
      "t": "Bei Pfeilern aus Trockenmauerwerk liefert ein übliches Verfahren eine sichere Traglast, die sinkt, wenn die Reibung steigt, was physikalisch unmöglich ist. Der Artikel findet die Ursache und behebt sie mit exakten Zertifikaten."
    },
    {
      "k": "research",
      "paper": "11",
      "label": "Wenn eine bewährte Abkürzung für Böden unsicher wird",
      "t": "Die Abminderung nach Davis (1968), weit verbreitet für Nachweise in Boden und Fels, gilt als auf der sicheren Seite. An einer Böschung aus zwei Blöcken kann sie die Traglast um 16,24 % überschätzen."
    },
    {
      "k": "h",
      "t": "Finite Elemente, Fachwerke und Seile"
    },
    {
      "k": "research",
      "paper": "08",
      "label": "Eine Fehlerschranke für finite Elemente, die kein Vertrauen in den Solver verlangt",
      "t": "Garantiert die Fehlerschranke eines 3D-Finite-Elemente-Modells, ohne dem Programm vertrauen zu müssen, das es gelöst hat: Ein in Lean bewiesener Prüfer nimmt das Ergebnis an oder lehnt es ab."
    },
    {
      "k": "research",
      "paper": "12",
      "label": "Das leichteste Fachwerk, wenn Stäbe knicken können, mit Zertifikat",
      "t": "Wenn Stäbe knicken können, ist das klassische Michell-Fachwerk nicht mehr das leichteste. Der Artikel findet das Optimum und zertifiziert es mit einem in Lean bewiesenen Prüfer."
    },
    {
      "k": "research",
      "paper": "13",
      "label": "Die Stabilität von Tensegrity-Strukturen exakt beweisen und den Rückschlag der Seile beschränken",
      "t": "Eine Tensegrity-Struktur bleibt nur steif, weil ihre Seile vorgespannt sind, und ein Rundungsfehler kann sie für stabil erklären, obwohl sie es nicht ist. Der Artikel prüft das in exakter Arithmetik und beschränkt den Rückschlag, wenn ein Seil erschlafft."
    },
    {
      "k": "h",
      "t": "Knicken und Monitoring"
    },
    {
      "k": "research",
      "paper": "14",
      "label": "Wo ein Träger auf verstreuten Auflagern knickt",
      "t": "Ein langer Träger auf Auflagern mit zufälligen Lücken knickt an der längsten Lücke, nachdem jede um die Steifigkeit ihrer Nachbarn korrigiert wurde. Nur auf die längste unkorrigierte Lücke zu schauen, kann an die falsche Stelle führen."
    },
    {
      "k": "research",
      "paper": "15",
      "label": "Was Schwingungsversuche über die Tragfähigkeit eines Gebäudes beweisen können",
      "t": "Alle Eigenfrequenzen eines Gebäudes zu messen, reicht nicht, um zu wissen, wie viel Last es bis zum Kollaps trägt. Der Artikel beweist, welche Schwingungsmessungen das zertifizieren, und wie viele Sensoren an welchen Stellen nötig sind."
    },
    {
      "k": "h",
      "t": "Wo alles zu finden ist"
    },
    {
      "k": "p",
      "t": "Im Forschungsbereich von Stabileo stehen alle 19 beisammen, mit ihren DOIs und einem Filter nach Forschungslinie. Das vollständige Archiv, mit den Lean-Bibliotheken und den Prüfskripten, liegt auf Zenodo und im Stabileo-Repository. Einige Ergebnisse werden als neue Nachweise für Planende ins Programm kommen."
    },
    {
      "k": "research",
      "label": "Eigene Forschung von Stabileo",
      "t": "Die 19 Artikel im Forschungsbereich:"
    },
    {
      "k": "link",
      "slug": "nineteen-papers-verified-structural-engineering",
      "t": "Die Ergebnisse im Detail, mit den Abbildungen der Artikel:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "Die Quellen, die Lean-Beweise und die Prüfer:"
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Wie wir im Forschungsbereich veröffentlichte Artikel nachrechnen:"
    }
  ]
};

export default body;
