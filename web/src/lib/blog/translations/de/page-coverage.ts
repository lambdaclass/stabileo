import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Stabileo weltweit: Sprachen, Profile und Normen",
  "metaTitle": "Sprachen, Stahlprofile und Normen von Stabileo, Land für Land",
  "description": "Wie viele Sprachen, Profile, Werkstoffe und Normen für Lasten, Erdbeben, Beton, Stahl, Holz und Brücken Stabileo hat, was unterwegs ist und was geplant ist.",
  "eyebrow": "Abdeckung",
  "lead": "Jedes Land bringt seine Sprache, seine Stahlprofile und seine Normen mit. Diese Übersicht zählt, was Stabileo bereits bietet, was unterwegs ist und was geplant ist. Das Verfügbare wird bei jeder Veröffentlichung der Website aus dem Code des Programms selbst gezählt, die Übersicht bleibt also von allein aktuell.",
  "blocks": [
    {
      "k": "coverage",
      "labels": {
        "groups": {
          "language": "Sprache",
          "catalogues": "Kataloge",
          "loads": "Lasten",
          "design": "Bemessung"
        },
        "areas": {
          "languages": "Sprachen",
          "sections": "Stahlprofile",
          "materials": "Werkstoffe",
          "loads": "Lasten und Kombinationen",
          "wind": "Wind",
          "seismic": "Erdbeben",
          "concrete": "Stahlbeton",
          "steel": "Stahl",
          "masonry": "Mauerwerk",
          "timber": "Holz",
          "bridges": "Brücken"
        },
        "units": {
          "languages": {
            "one": "{n} Sprache",
            "other": "{n} Sprachen"
          },
          "sections": {
            "one": "{n} Profil",
            "other": "{n} Profile"
          },
          "materials": {
            "one": "{n} Güte",
            "other": "{n} Güten"
          },
          "loads": {
            "one": "{n} Norm",
            "other": "{n} Normen"
          },
          "wind": {
            "one": "{n} Norm",
            "other": "{n} Normen"
          },
          "seismic": {
            "one": "{n} Norm",
            "other": "{n} Normen"
          },
          "concrete": {
            "one": "{n} Norm",
            "other": "{n} Normen"
          },
          "steel": {
            "one": "{n} Norm",
            "other": "{n} Normen"
          },
          "masonry": {
            "one": "{n} Norm",
            "other": "{n} Normen"
          },
          "timber": {
            "one": "{n} Norm",
            "other": "{n} Normen"
          },
          "bridges": {
            "one": "{n} Norm",
            "other": "{n} Normen"
          }
        },
        "available": "Verfügbar",
        "review": "Unterwegs",
        "planned": "Geplant",
        "none": "Noch nicht abgedeckt",
        "map": "Auf der Karte ansehen",
        "mapNote": "Jedes Land zeigt den besten Stand dessen, was es hat. Eine Sprache färbt die Länder, in denen sie Amtssprache ist. EN-Normen werden mit den empfohlenen Werten angewendet; von den nationalen Anhängen ist bisher nur der britische enthalten.",
        "verifiedShare": "Vollständig geprüft: {n}",
        "states": {
          "verified": "Geprüft",
          "partial": "Validierung ausstehend",
          "incomplete": "Teilweise abgedeckt",
          "outdated": "Frühere Ausgabe"
        }
      }
    },
    {
      "k": "h",
      "t": "Wie gezählt wird"
    },
    {
      "k": "ul",
      "items": [
        "Verfügbar: was bereits auf stabileo.com ist. Es wird bei jeder Veröffentlichung aus den Katalogen und Normenlisten des Programms gezählt.",
        "Unterwegs: was fertig ist und vor der Veröffentlichung geprüft wird.",
        "Geplant: was in der Roadmap dokumentiert ist, mit bestimmter Norm, und noch keine Version in Prüfung hat.",
        "Profile werden einzeln gezählt, nach dem Land oder der Region der Norm, die sie festlegt. Werkstoffe sind die Güten von Stahl, Aluminium, Beton und Holz, die jede Region mitbringt.",
        "Geprüft heißt, dass die Norm mit ihrem amtlichen Text und mit veröffentlichten Rechenbeispielen abgeglichen wurde; \"Validierung ausstehend\" heißt, dass sie umgesetzt und getestet ist, dieser Abgleich aber noch nicht abgeschlossen ist. Bei Profilen und Werkstoffen zählt die vollständige Prüfung jene, die ihre Quelle wiedergeben: Jedes Profil, aus seinen Abmessungen neu aufgebaut, stimmt mit Fläche und Trägheitsmomenten seiner Tabelle überein, und jede Güte wurde in ihrer Norm nachgelesen."
      ]
    },
    {
      "k": "h",
      "t": "Was es heißt, dass eine Norm verfügbar ist"
    },
    {
      "k": "p",
      "t": "Dass Stabileo sie anwendet: Es prüft mit ihren Abschnitten und nennt jeden davon in den Ergebnissen. Eine verfügbare Norm kann noch als experimentell gekennzeichnet sein, solange ihre Verifikation abgeschlossen wird, wie heute CIRSOC 301. Jede verfügbare Sprache ist vollständig übersetzt: das Programm, die Website, der Blog und die Versionshinweise."
    },
    {
      "k": "note",
      "t": "Fehlt Ihre Sprache oder die Norm Ihres Landes? Schreiben Sie uns aus dem Programm, mit „Nachricht senden“."
    }
  ],
  "faqTitle": "Häufige Fragen",
  "faq": [
    {
      "q": "Wie oft wird die Übersicht aktualisiert?",
      "a": "Mit jeder Veröffentlichung der Website. Das Verfügbare wird beim Erstellen der Website aus dem Code von Stabileo gezählt und hängt nicht davon ab, dass jemand es von Hand ändert."
    },
    {
      "q": "Warum ist eine geplante Norm noch nicht verfügbar?",
      "a": "Weil sie zuerst mit ihrem amtlichen Text und mit unabhängigen Rechenbeispielen abgeglichen werden muss. Erst dann wird sie umgesetzt, getestet und zur Prüfung gegeben."
    }
  ]
};

export default body;
