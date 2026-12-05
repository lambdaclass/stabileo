import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo AI: vom Architekturplan zum Tragwerksmodell",
  "excerpt": "Ein Ausblick auf den KI-Assistenten, der Anfang 2027 kommt: Sie geben ihm den Architekturplan als DXF, er schlägt das Stahlbetontragwerk vor, und Sie prüfen, ändern und berechnen es im selben Programm.",
  "blocks": [
    {
      "k": "p",
      "t": "Ein Stahlbetongebäude zu modellieren beginnt fast immer gleich: den Architekturplan laden, die Stützen festlegen, sie mit Balken verbinden, die Decken schließen, Treppe und Aufzug platzieren und erst dann rechnen. Das ist der Schritt, der am längsten dauert und die wenigsten statischen Entscheidungen enthält, und genau ihn übernimmt Stabileo AI."
    },
    {
      "k": "video",
      "src": "blog/ai-dxf-building",
      "w": 1040,
      "h": 782,
      "alt": "Bildschirmaufnahme von Stabileo PRO: Stabileo AI wird eingeschaltet, der DXF-Plan eines Wohnblocks geladen, die KI schlägt das Stahlbetontragwerk auf dem Plan vor, es wird übernommen, im Schnitt nach Geschossen geprüft und berechnet, mit den Deckenmomenten in Farbe.",
      "caption": "Der ganze Ablauf an einem Wohnblock mit Erdgeschoss und drei Obergeschossen. Die Antwort der KI ist vorbereitet; alles andere ist die Anwendung."
    },
    {
      "k": "h",
      "t": "So funktioniert es"
    },
    {
      "k": "ol",
      "items": [
        "Stabileo PRO öffnen und Stabileo AI einschalten.",
        "Den Architekturplan als DXF laden. Er liegt als Vorlage unter dem Modell und wird in Metern gelesen.",
        "Die KI liest den Plan und schlägt das Tragwerk vor: ein Stützenraster, Balken von Stütze zu Stütze, eine Decke je Feld, Treppe und Aufzug.",
        "Den Vorschlag auf dem Plan prüfen. Ihn übernehmen, wie er ist, oder mit den üblichen Werkzeugen ändern.",
        "Berechnen. Die Ergebnisse kommen aus demselben Rechenkern wie im übrigen Stabileo."
      ]
    },
    {
      "k": "p",
      "t": "Zusammen mit dem Modell erklärt die KI, wie sie den Plan verstanden hat. Im Video zum Beispiel hat der Plan keinen Aufzug: Die KI setzt einen neben den gemeinsamen Flur, sagt das in ihrer Antwort und schlägt vor, ihn zu verschieben, falls die Architektur einen anderen Ort vorsieht."
    },
    {
      "k": "table",
      "caption": "Was die KI für den Wohnblock im Video vorschlägt.",
      "head": [
        "Element",
        "Anzahl"
      ],
      "rows": [
        [
          "Stützen",
          "40"
        ],
        [
          "Balken",
          "96"
        ],
        [
          "Deckenfelder",
          "142"
        ],
        [
          "Mauerwerkswände",
          "16"
        ],
        [
          "Treppen",
          "3"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Die KI schlägt vor, der Solver entscheidet"
    },
    {
      "k": "p",
      "t": "Die KI baut nur das Modell: Sie berechnet keine Schnittgrößen und führt keine Querschnittsnachweise. Was sie vorschlägt, steht im Modell als gewöhnliche Stützen, Balken und Decken, die sich einzeln prüfen lassen, und die Berechnung macht derselbe Rechenkern wie immer, den wir mit veröffentlichten Lösungen und tausenden automatischen Tests abgleichen. Entscheiden und unterschreiben tut weiterhin die Ingenieurin oder der Ingenieur."
    },
    {
      "k": "h",
      "t": "Der aktuelle Stand"
    },
    {
      "k": "p",
      "t": "Stabileo AI ist in Entwicklung und kommt Anfang 2027 als kostenpflichtiger Dienst; die Berechnung bleibt kostenlos. Wir testen es mit echten Plänen unterschiedlicher Gebäude: Wohnungen, Büros, Häuser und eine Kirche."
    },
    {
      "k": "p",
      "t": "Im Video ist die Antwort der KI für genau diesen Plan vorbereitet, weil die Funktion noch nicht veröffentlicht ist. Alles andere ist die Anwendung: das Laden der DXF, die Vorlage, der Entwurf auf dem Plan, die Vernetzung der Decken und die Berechnung."
    },
    {
      "k": "p",
      "t": "Neben DXF testen wir, das Tragwerk aus Bildern der Grundrisse und aus einem Gespräch aufzubauen. Wenn Sie es vor dem Start ausprobieren möchten, schreiben Sie uns."
    },
    {
      "k": "link",
      "slug": "jaie-2026-talk",
      "t": "Die Idee dahinter, vorgestellt auf der Argentinischen Tagung für Tragwerksplanung:"
    },
    {
      "k": "link",
      "slug": "the-determinism-boundary",
      "t": "Warum ein KI-Agent nicht rechnen sollte, an einem durchgerechneten Fall:"
    }
  ]
};

export default body;
