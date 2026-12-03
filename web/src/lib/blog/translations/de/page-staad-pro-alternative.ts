import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Eine kostenlose Open-Source-Alternative zu STAAD.Pro, an den eigenen Beispielen geprüft",
  "description": "Sieben STAAD.Pro-Beispiele in Stabileo nachgebaut und in beiden Programmen berechnet: wo sie übereinstimmen, wo nicht und warum. Kostenlos, im Browser.",
  "eyebrow": "Alternative zu STAAD.Pro",
  "lead": "Stabileo ist kostenlose Open-Source-Software (AGPL-3.0) für die Tragwerksberechnung, die im Browser läuft, ohne Installation, Lizenzschlüssel oder Konto. Wir haben die Beispielmodelle, die mit STAAD.Pro geliefert werden, Knoten für Knoten in Stabileo nachgebaut, in beiden Programmen berechnet und jedes Ergebnis verglichen. In den vier Stabwerksmodellen stimmen 99,6 % der 229.866 verglichenen Werte auf 0,5 % überein, und jede Ausnahme steht unten mit ihrer Ursache. Sie können die Modelle von dieser Seite aus öffnen und selbst vergleichen.",
  "blocks": [
    {
      "k": "h",
      "t": "Sieben STAAD.Pro-Beispiele, in beiden Programmen berechnet"
    },
    {
      "k": "p",
      "t": "Jedes Beispiel wurde von einem Skript aus seiner STAAD-Eingabedatei (.std) aufgebaut: dieselbe Geometrie und Nummerierung, Auflager, Gelenke, Stabexzentrizitäten und -orientierungen, Materialien, Querschnitte mit ihren angegebenen Werten, Lastfälle, Lasten und Kombinationen. Lasten, die STAAD selbst erzeugt, etwa Erdbebenkräfte oder bereits auf die Träger verteilte Flächenlasten, gehen als die Lasten ein, die STAAD aufgebracht hat. Danach wurde jedes Modell in beiden Programmen berechnet, und ein zweites Skript verglich jeden Wert: die Auflagerreaktionen, Verschiebung und Verdrehung jedes Knotens und die sechs Schnittgrößen an 13 Punkten jedes Stabes, für jeden Lastfall und jede Kombination."
    },
    {
      "k": "table",
      "caption": "Stabileo gegen STAAD.Pro an dessen Beispielen, gemessen am 3. Dezember 2026. Toleranz: 0,5 % bei Kräften und 1 % bei Verschiebungen, mit Untergrenzen von 0,01 kN, 0,05 kN·m, 0,01 mm und 10⁻⁷ rad.",
      "head": [
        "STAAD.Pro-Beispiel",
        "In Stabileo",
        "Verglichene Werte",
        "Innerhalb der Toleranz",
        "Der Rest"
      ],
      "rows": [
        [
          "Analysis of a Frame Under Seismic Loads",
          "Validierung 06: ebener Stahlrahmen, 5 Geschosse",
          "2.076",
          "2.076",
          "Keiner"
        ],
        [
          "Steel Framed Warehouse Example",
          "Validierung 02: leichte Halle mit Dachbindern",
          "28.962",
          "28.962",
          "Keiner"
        ],
        [
          "Area Loads Example",
          "Validierung 07: viergeschossiger Betonrahmen mit Deckenlasten",
          "18.648",
          "18.345",
          "284 mit bekannter Ursache, fast alle Querkräfte im Feld, wo jedes Programm die Deckenlast anders verteilt und die Momente in allen 13 Punkten übereinstimmen; 19 Knotenverdrehungen, die um weniger als 0,7 Mikroradiant abweichen"
        ],
        [
          "Cabled stayed Tower Example",
          "Validierung 05: abgespannter Gittermast",
          "180.180",
          "179.604",
          "576 Querkräfte in den nur auf Zug wirkenden Abspannseilen: STAAD gibt die Querkraft aus ihrem Eigengewicht aus, Stabileo leitet dieses Gewicht in die Knoten"
        ],
        [
          "Cloud Sample 4",
          "Validierung 04: Stahlhalle mit Kranbahnen, 2.482 Stäbe",
          "—",
          "—",
          "Noch nicht verglichen: siehe unten"
        ],
        [
          "Concrete Building Example und Storehouse with Walls Example",
          "Validierung 01 und 03: Decken und Wände als Schalen",
          "—",
          "—",
          "Nicht verglichen: Stabileo hält die Ergebnisse dieser Netze vorerst zurück (bekanntes Problem #798)"
        ]
      ]
    },
    {
      "k": "h",
      "t": "In Stabileo PRO öffnen"
    },
    {
      "k": "p",
      "t": "Das sind die Basisbeispiele, die mit STAAD.Pro geliefert werden, eins zu eins modelliert. Jeder Link öffnet das Modell in einem neuen Tab in Stabileo PRO und berechnet es. Öffnen Sie dieselbe Datei in STAAD.Pro, können Sie jeden Knoten und jeden Stab nebeneinander vergleichen: Die Nummerierung ist dieselbe, mit Z statt Y nach oben und SI-Einheiten."
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-06",
      "label": "Validierung 06 in Stabileo PRO öffnen",
      "t": "Analysis of a Frame Under Seismic Loads, ein Rahmen mit zwei Feldern und fünf Geschossen unter den Erdbebenkräften, die STAAD erzeugt hat:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-02",
      "label": "Validierung 02 in Stabileo PRO öffnen",
      "t": "Steel Framed Warehouse Example, drei Rahmen mit Dachbindern, Pfetten und Verbänden:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-07",
      "label": "Validierung 07 in Stabileo PRO öffnen",
      "t": "Area Loads Example, ein Betongebäude mit unregelmäßigen Geschossen, starren Deckenscheiben und Deckenlasten:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-05",
      "label": "Validierung 05 in Stabileo PRO öffnen",
      "t": "Cabled stayed Tower Example, ein 57,6 m hoher Mast mit achtzehn nur auf Zug wirkenden Abspannseilen:"
    },
    {
      "k": "h",
      "t": "Wo die Ergebnisse noch abweichen"
    },
    {
      "k": "ul",
      "items": [
        "Als Schalen vernetzte Decken und Wände: Die beiden Beispiele, die sie verwenden, stehen nicht in der Tabelle. Stabileo hält Ergebnisse auf verzerrten Viereck-Netzen zurück, die bei Biegung in ihrer Ebene zu steif sein können (bekanntes Problem #798), und diese Netze lösen das aus.",
        "Theorie II. Ordnung: Im größten Beispiel, der Halle mit Kranbahnen, rechnet STAAD genau zwei P-Delta-Iterationen, ob konvergiert oder nicht, und Stabileo iteriert bis zur Konvergenz. In den meisten Kombinationen findet Stabileo kein Gleichgewicht nach Theorie II. Ordnung und meldet das, statt Schnittgrößen auszugeben. Wir prüfen dieses Modell noch, deshalb wird es hier nicht verglichen.",
        "Normgemäße Bemessung: Die Beispiele führen auch die Stahl- und Betonbemessung von STAAD aus. Dieser Teil wird nicht nachgebildet; der Vergleich umfasst die Berechnung.",
        "STAAD-Dateien: Stabileo kann .std-Dateien noch nicht öffnen. Diese Beispiele wurden von einem Skript außerhalb der Anwendung übertragen."
      ]
    },
    {
      "k": "h",
      "t": "Modellierungswerkzeuge und Ergebnisausgabe"
    },
    {
      "k": "p",
      "t": "Die Beispiele verwenden die Werkzeuge, zu denen STAAD-Anwender täglich greifen, und die darin verwendeten gibt es in Stabileo PRO. Die Ausnahme sind die Erdbebenkräfte des ersten Beispiels nach der chinesischen Norm GB 50011, die hier als aufgebrachte Lasten eingehen."
    },
    {
      "k": "ul",
      "items": [
        "Geometrie: entlang eines Vektors oder um eine Achse wiederholen, mit Verbindungsstäben zwischen den Kopien; spiegeln; drehen; Stäbe an Kreuzungen teilen; kollineare Stäbe zusammenführen; nach Lage neu nummerieren; Öffnungen mit Platten füllen.",
        "Stäbe: Gelenke und halbsteife Enden, Exzentrizitäten in globalen oder lokalen Achsen, Verdrehwinkel des Querschnitts, Querschnitte mit ihren angegebenen Werten sowie Stäbe, die nur auf Zug oder nur auf Druck wirken oder inaktiv bleiben.",
        "Modell: benannte Gruppen, starre Deckenscheiben, elastische Auflager, Flächenlasten, die nach Einzugsfläche auf die Träger verteilt werden, und Eigengewicht je Lastfall mit eigenem Faktor und eigener Richtung.",
        "Berechnung: Lastkombinationen, P-Delta je Kombination, Knicken, Modal- und Antwortspektrenanalyse.",
        "Ergebnisse: eine Excel-Projektmappe mit Auflagerreaktionen, Verschiebungen, Stabendkräften und Schnittgrößen entlang jedes Stabes, Durchbiegungen, Umhüllenden, Extremwerten und Gleichgewichtskontrolle für jeden Lastfall und jede Kombination (die Tabellen, die dieser Vergleich gelesen hat), und ein statischer Bericht."
      ]
    },
    {
      "k": "h",
      "t": "Wann noch nicht"
    },
    {
      "k": "ul",
      "items": [
        "Wenn Sie die Bandbreite an Bemessungsnormen und die jahrzehntelange Bewährung eines etablierten kommerziellen Programms brauchen: Die normgemäße Bemessung in Stabileo ist noch in Entwicklung.",
        "Wenn Ihr Büro Software verlangt, die von einem zugelassenen Ingenieur unabhängig geprüft wurde: Diese Prüfung hat noch nicht stattgefunden."
      ]
    },
    {
      "k": "note",
      "t": "STAAD.Pro ist eine Marke von Bentley Systems. Stabileo ist weder mit Bentley verbunden noch von Bentley unterstützt. Die Beispiele werden genannt, damit man sie findet; die Modelle auf dieser Seite haben wir selbst erstellt."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Wie wir die Ergebnisse prüfen und wo die Prüfungen enden:"
    }
  ],
  "faqTitle": "Häufige Fragen",
  "faq": [
    {
      "q": "Kann Stabileo STAAD.Pro-Dateien öffnen?",
      "a": "Noch nicht. Die Beispiele auf dieser Seite wurden von einem Skript außerhalb der Anwendung aus ihren STAAD-Eingabedateien übertragen. Stabileo öffnet DXF- und IFC-Zeichnungen, eigene Dateien und eine Excel-Vorlage."
    },
    {
      "q": "Liefern Stabileo und STAAD.Pro dieselben Ergebnisse?",
      "a": "In den verglichenen Stabwerksbeispielen stimmen 99,6 % von 229.866 Werten auf 0,5 % bei Kräften und 1 % bei Verschiebungen überein, und fast der ganze Rest unterscheidet sich darin, wie eine Last auf einem Stab ausgegeben wird. Schalennetze und Theorie II. Ordnung weichen noch ab; die Seite erklärt, warum."
    },
    {
      "q": "Ist Stabileo wirklich kostenlos?",
      "a": "Das Kernprogramm für die Tragwerksberechnung im Browser ist Open Source und für alle kostenlos. Einige spezialisierte Module sind kostenpflichtig; Universitäten erhalten diese Module kostenlos. Stabileo AI und rechenintensive Cloud-Berechnungen sind für alle kostenpflichtig, auch für Universitäten. Der Preis deckt die anfallenden Kosten."
    },
    {
      "q": "Läuft es auf Mac oder Linux?",
      "a": "Ja. Es läuft in jedem aktuellen Browser, auf jedem Betriebssystem."
    }
  ]
};

export default body;
