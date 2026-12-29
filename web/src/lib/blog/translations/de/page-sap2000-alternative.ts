import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Eine kostenlose Open-Source-Alternative zu SAP2000 für die Berechnung, im Browser",
  "description": "Stabileo: kostenlose Open-Source-Statik im Browser. 2D/3D-Rahmen, Schalen, P-Delta, Modal- und Spektrenanalyse; Bemessung in kostenpflichtigen Modulen.",
  "eyebrow": "Alternative zu SAP2000",
  "lead": "Stabileo ist kostenlose Open-Source-Software (AGPL-3.0) für die Tragwerksberechnung, die im Browser läuft, ohne Installation, Lizenzschlüssel oder Konto. Der Rechenkern ist in Rust geschrieben und nach WebAssembly kompiliert, sodass das Modell auf Ihrem eigenen Computer berechnet wird. Im Basis-Modus modellieren, belasten und berechnen Sie Rahmen und Fachwerke in 2D und 3D und lesen die Ergebnisse ab; der PRO-Modus ergänzt Decken und Wände, DXF- und IFC-Import, Lasten nach Norm und Stabnachweise. Die Berechnung ist für alle kostenlos; die Bemessungsmodule sind kostenpflichtig und für Universitäten kostenlos.",
  "blocks": [
    {
      "k": "h",
      "t": "Wann es eine gute Alternative ist"
    },
    {
      "k": "ul",
      "items": [
        "Rahmen, Fachwerke und Gebäude berechnen, ohne für eine Lizenz zu bezahlen oder etwas zu installieren, auf jedem Betriebssystem mit einem aktuellen Browser.",
        "Ergebnisse eines anderen Programms überprüfen: Stabileo wird mit sieben anderen Finite-Elemente-Programmen verglichen, und jede Zeile seines Codes lässt sich lesen.",
        "Lehren und Lernen: Es zeigt das Weggrößenverfahren Schritt für Schritt.",
        "Stahl- und Betonbauteile nach AISC 360, EN 1993-1-1, AISI S100, ACI 318, EN 1992-1-1 und den argentinischen CIRSOC-Normen nachweisen, im PRO-Modus."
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
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Wie wir die Ergebnisse prüfen und wo die Prüfungen enden:"
    }
  ],
  "faqTitle": "Häufige Fragen",
  "faq": [
    {
      "q": "Was ist die beste kostenlose Alternative zu SAP2000?",
      "a": "Das hängt davon ab, wofür Sie SAP2000 verwenden. Für die Berechnung von Rahmen, Fachwerken und Schalen in 2D und 3D im Browser, ohne etwas zu installieren, ist Stabileo kostenlos und Open Source. Für skriptgesteuerte nichtlineare Berechnungen in der Forschung ist OpenSees die seit Langem etablierte Open-Source-Option."
    },
    {
      "q": "Kann ich Stabileo verwenden, statt für eine SAP2000- oder ETABS-Lizenz zu bezahlen?",
      "a": "Für die Berechnung von Rahmen, Fachwerken und vielen Gebäuden und für Stabnachweise nach AISC 360, ACI 318, den Eurocodes und CIRSOC ja. Die Berechnung ist kostenlos; spezialisierte Bemessungsmodule sind kostenpflichtig und für Universitäten kostenlos. Für die volle Bandbreite an Bemessungsnormen und eine lange Bewährung in der Praxis bieten kommerzielle Programme noch mehr; die normgemäße Bemessung in Stabileo ist noch in Entwicklung."
    },
    {
      "q": "Ist Stabileo wirklich kostenlos?",
      "a": "Das Kernprogramm für die Tragwerksberechnung im Browser ist Open Source und für alle kostenlos. Die Module für die normgerechte Bemessung sind für Universitäten und für alle, die uns beim Testen helfen, kostenlos. Stabileo AI ist für alle kostenpflichtig, auch für Universitäten, und zwar mit dem Abonnement Stabileo+. Wenn Sie Ihren eigenen Schlüssel eines KI-Anbieters verwenden, rechnet dieser Anbieter mit Ihnen ab und Sie benötigen Stabileo+ nicht."
    },
    {
      "q": "Läuft es auf Mac oder Linux?",
      "a": "Ja. Es läuft in jedem aktuellen Browser, auf jedem Betriebssystem."
    }
  ]
};

export default body;
