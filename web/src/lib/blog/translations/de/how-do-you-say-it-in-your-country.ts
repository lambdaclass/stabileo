import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Wie sagt man das in Ihrem Land? Regionale Sprachvarianten in Stabileo",
  "excerpt": "Beton heißt in Buenos Aires hormigón und in Lima concreto. In Stabileo wählen Sie jetzt neben der Sprache die Variante Ihres Landes, und wir veröffentlichen das Glossar dahinter, erstellt aus amtlichen Dokumenten jedes Landes.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo spricht sechzehn Sprachen, aber eine Sprache wird nicht überall gleich gesprochen. Ein Plan aus Buenos Aires sagt hormigón, platea und columna; einer aus Lima concreto, losa de cimentación und columna; einer aus Madrid hormigón, losa de cimentación und pilar. Wer in London plant, schreibt storey und centre, wer in Chicago plant, story und center. Ab dieser Version wählen Sie die Variante Ihres Landes, und das Programm benennt die Dinge so, wie man sie dort benennt."
    },
    {
      "k": "img",
      "base": "language-variant-settings",
      "w": 1600,
      "h": 942,
      "alt": "Einstellungen von Stabileo: Im Abschnitt Allgemein zeigt die Sprachauswahl Español, und rechts daneben ist die Variantenauswahl mit sieben Ländern geöffnet, jedes mit seiner Flagge: Argentinien (Standard), Uruguay, Chile, Peru, Kolumbien, Mexiko und Spanien.",
      "caption": "Die Variantenauswahl steht rechts neben der Sprache, in den Einstellungen und in der oberen Leiste. Sie erscheint nur bei Sprachen mit Varianten.",
      "cutout": true
    },
    {
      "k": "h",
      "t": "So wählen Sie sie"
    },
    {
      "k": "ul",
      "items": [
        "Öffnen Sie die Einstellungen, Abschnitt Allgemein. Rechts neben der Sprache steht eine zweite Auswahl mit den Ländern dieser Sprache, jedes mit seiner Flagge. Dieselbe Auswahl steht neben der Sprache in der oberen Leiste.",
        "Spanisch hat sieben Varianten: Argentinien als Standard, Uruguay, Chile, Peru, Kolumbien, Mexiko und Spanien. Englisch hat fünf: die Vereinigten Staaten als Standard, das Vereinigte Königreich, Kanada, Indien und Australien. Portugiesisch hat zwei: Brasilien als Standard und Portugal.",
        "Was sich ändert, sind die Bezeichnungen: hormigón oder concreto, platea oder losa de cimentación, britische oder amerikanische Schreibweise, ficheiro oder arquivo. Zahlen, Einheiten, Normen und Ergebnisse bleiben gleich.",
        "Die Wahl wird für jede Sprache gespeichert. Haben Sie noch keine getroffen, beginnt Stabileo mit dem Land, das Ihr Browser angibt, und wenn dieses Land nicht in der Liste steht, mit der Standardvariante."
      ]
    },
    {
      "k": "h",
      "t": "Das Glossar zwischen den Ländern"
    },
    {
      "k": "glossary",
      "t": "Wählen Sie eine Sprache, um Begriff für Begriff zu sehen, welches Wort jedes Land verwendet. Hervorgehoben ist das Wort, das von dem der meisten Länder abweicht; darunter stehen weitere gebräuchliche Wörter.",
      "main": "Wichtige Unterschiede",
      "secondary": "Kleinere Unterschiede",
      "concept": "Begriff",
      "sources": "Quellen nach Land",
      "words": "gezählte Wörter",
      "suggest": "Einen Begriff aus Ihrem Land vorschlagen",
      "codes": "Norm",
      "site": "Baudokument"
    },
    {
      "k": "note",
      "t": "Ein Strich bedeutet, dass die bisher gesammelten Dokumente keinen der Kandidaten verwenden. Das heißt nicht, dass der Begriff dort keinen Namen hat: Genau dort brauchen wir Hilfe."
    },
    {
      "k": "h",
      "t": "Wie wir es erstellt haben"
    },
    {
      "k": "p",
      "t": "Für jedes Land haben wir amtliche Dokumente in zwei Schichten gesammelt: zuerst die Bemessungsnormen, deren Begriffe auf Plänen und in statischen Berechnungen verlangt werden; dann öffentliche Leistungsbeschreibungen, Ausschreibungen und Preislisten, in denen das alltägliche Vokabular der Baustelle steht, das die Normen nicht verwenden. Wir haben den Text extrahiert und jeden Kandidaten pro Land gezählt, in Vorkommen je 100.000 Wörter. Ein Begriff setzt sich in einem Land durch, wenn er in den amtlichen Quellen überwiegt und keine Sekundärquelle widerspricht."
    },
    {
      "k": "table",
      "caption": "Bisher gezählte Dokumente",
      "head": [
        "Sprache",
        "Länder",
        "Dokumente",
        "Wörter"
      ],
      "rows": [
        [
          "Spanisch",
          "7",
          "31",
          "1.869.528"
        ],
        [
          "Englisch",
          "5",
          "8",
          "388.018"
        ],
        [
          "Portugiesisch",
          "2",
          "8",
          "155.474"
        ],
        [
          "Französisch",
          "3",
          "4",
          "123.225"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Wörter, die ihre Bedeutung wechseln"
    },
    {
      "k": "ul",
      "items": [
        "Zuncho ist im argentinischen CIRSOC die Wendelbewehrung und in Spanien der Ringbalken einer Mauerwerkswand.",
        "Solera ist in Chile der Bordstein, in Peru der Ringbalken und in Spanien die Bodenplatte.",
        "First floor ist in den Vereinigten Staaten und in Kanada das Erdgeschoss und im Vereinigten Königreich das Geschoss darüber.",
        "Im Französischen teilen die Dokumente aus Frankreich, Senegal und Burkina Faso fast das gesamte Fachvokabular, deshalb behält die Anwendung vorerst ein einziges Französisch. Die Unterschiede liegen in einigen Baustellenwörtern wie dem Betonstein oder der Dachrinne."
      ]
    },
    {
      "k": "h",
      "t": "Was noch fehlt und wie Sie helfen können"
    },
    {
      "k": "p",
      "t": "Einige Länder sind noch dünn abgedeckt. Uruguay hat keine frei zugängliche Bemessungsnorm, daher stammen seine Begriffe aus Baudokumenten; Peru stützt sich auf die Entwürfe seiner Normen von 2019; für Mexiko fehlt noch die Betonnorm; und aus Québec und dem portugiesischsprachigen Afrika gibt es noch keine Dokumente. Gewerke und Werkzeuge, etwa Maurer, Polier oder Eisenflechter, kommen in amtlichen Dokumenten kaum vor."
    },
    {
      "k": "p",
      "t": "Wenn man in Ihrem Land etwas anders sagt, nutzen Sie die Schaltfläche unter dem Glossar. Jeder Vorschlag wird mit mindestens zwei unabhängigen Quellen abgeglichen, bevor er in die Anwendung kommt, und das Glossar wird mit jeder Version aktualisiert."
    },
    {
      "k": "link",
      "slug": "building-codes-worldwide",
      "t": "Wie Stabileo mit den Normen jedes Landes umgeht:"
    }
  ]
};

export default body;
