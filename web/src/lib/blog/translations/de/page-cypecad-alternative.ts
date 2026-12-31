import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Eine kostenlose Open-Source-Alternative zu CYPECAD, vom Grundriss bis zum Bewehrungsplan",
  "description": "Ein ganzes Stahlbetongebäude in Stabileo: Architekturgrundriss, Lasten nach Norm, Ergebnisse, automatische Bewehrung und Pläne in DXF und PDF.",
  "eyebrow": "Alternative zu CYPECAD",
  "lead": "Stabileo ist kostenlose Open-Source-Software (AGPL-3.0) für die Tragwerksberechnung, die im Browser läuft. Um den Arbeitsablauf zu zeigen, haben wir ein Stahlbetongebäude von Anfang bis Ende bearbeitet: vom Architekturgrundriss in DXF bis zu 27 Konstruktions- und Bewehrungsplänen, mit Lasten nach Norm, von Hand geprüften Ergebnissen und automatischer Bewehrung. Die Screenshots und Zahlen stammen von diesem Gebäude, auch von dem, was den Nachweis nicht erfüllt hat. Die Betonbemessung ist noch in der Testphase, und am Ende sagen wir, wann CYPECAD die bessere Wahl bleibt.",
  "blocks": [
    {
      "k": "h",
      "t": "Das Gebäude"
    },
    {
      "k": "p",
      "t": "Vier Geschosse mit 15 × 9 m in Buenos Aires, mit Läden im Erdgeschoss und drei Wohngeschossen: insgesamt 540 m². Den Architekturplan haben wir selbst gezeichnet, mit Wänden, Türen, Fenstern und Treppe. Wir haben die argentinischen CIRSOC-Normen verwendet, Beton H-30 und Stahl ADN 420, ohne Erdbebeneinwirkung."
    },
    {
      "k": "img",
      "base": "blog/building-rebar",
      "w": 1600,
      "h": 1237,
      "alt": "3D-Ansicht der Bewehrung eines viergeschossigen Gebäudes: Deckenmatten, Balken und Stützen mit ihren Bügeln, zwölf Fundamente und die Treppen in Magenta",
      "caption": "Die 9.522 Bewehrungsstäbe des Gebäudes in der 3D-Ansicht. In Magenta die Stäbe der Treppen: Sie haben den Nachweis nicht erfüllt, und die App hebt sie von den übrigen ab."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Das Tragwerk des Beispiels.",
      "head": [
        "Bauteil",
        "Anzahl und Abmessungen"
      ],
      "rows": [
        [
          "Raster",
          "6 + 3 + 6 m mal 5 + 4 m, mit 3,00 m Geschosshöhe"
        ],
        [
          "Stützen",
          "12 mit 30 × 30 cm, vom Fundament bis zum Dach"
        ],
        [
          "Balken",
          "28 mit 20 × 50 cm, sieben je Geschoss"
        ],
        [
          "Decken",
          "21 Vollplatten, 15 cm dick"
        ],
        [
          "Treppen",
          "Drei U-förmige, eine je Geschoss, mit Stufen von 16,7 × 30 cm"
        ]
      ]
    },
    {
      "k": "h",
      "t": "1. Vom Architekturplan zum Tragwerk"
    },
    {
      "k": "p",
      "t": "Unter Modellierer › Gebäude geht es Schritt für Schritt: Geschosse, Stützen und Wände, Balken, Decken, Treppen und Lasten. Der erste Schritt nimmt die Höhenlagen und den Plan auf, in DXF oder DWG. Unsere Datei enthielt zwei Grundrisse nebeneinander. Die App hat sie getrennt, und wir haben einen dem Erdgeschoss und den anderen den drei Geschossen darüber zugeordnet, mit demselben Ursprung. Sie bleiben maßstäblich im Hintergrund, und man zeichnet darüber."
    },
    {
      "k": "p",
      "t": "Mit den Wänden vor Augen haben wir die Stützen an die Wandkreuzungen gesetzt und die Balken auf die Achsen. Eine Stütze wird einmal gezeichnet und reicht bis zur gewählten Ebene, und was auf Floor 1 gezeichnet ist, wiederholt sich in den als gleich markierten Geschossen. Die Treppe wird getrennt berechnet: Sie zeigt ihren Schnitt schon während der Eingabe, prüft das Steigungsverhältnis und gibt ihre Auflagerkräfte an die Balken weiter."
    },
    {
      "k": "img",
      "base": "blog/building-columns-en",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO mit dem Architekturplan im Hintergrund und zwölf Stützen von 30 mal 30, an den Wandkreuzungen gezeichnet, neben dem Bedienfeld Gebäude",
      "caption": "Die zwölf Stützen über dem Erdgeschossgrundriss. Rechts die Schritte und die Liste des Gezeichneten."
    },
    {
      "k": "p",
      "t": "Auf demselben Weg lassen sich Balkendecken, Kassettendecken, Hohlplatten, Verbunddecken und vorgespannte Decken eingeben, ebenso Wände sowie Stützen aus Stahl oder Holz. Alles, was im Grundriss gezeichnet wird, erscheint gleichzeitig im 3D-Modell."
    },
    {
      "k": "img",
      "base": "blog/building-model-en",
      "w": 1600,
      "h": 1152,
      "alt": "3D-Modell des Gebäudes mit Stützen, Balken, Decken und Treppen, nummerierten Achsen und den Ebenen vom Erdgeschoss bis zum Dach",
      "caption": "Das fertige Modell mit den Achsen und Ebenen des Gebäudes."
    },
    {
      "k": "link",
      "slug": "stabileo-ai-from-dxf",
      "t": "Stabileo AI kann das Tragwerk auch aus dem Plan vorschlagen:"
    },
    {
      "k": "h",
      "t": "2. Die Lasten nach Norm"
    },
    {
      "k": "p",
      "t": "Unter Lasten wählt man die Norm und ergänzt, was für das Bauwerk gilt. Wir haben 8 cm Estrich, Fliesen und Unterdecke (1,77 kN/m²) eingegeben, 2,00 kN/m² Nutzlast für Wohnräume plus 0,75 für leichte Trennwände sowie Wind mit V = 45 m/s und Exposition B. Die Wände gehen als Linienlasten auf die Balken: 6,5 kN/m in den Geschossen und 1,5 kN/m für die Attika."
    },
    {
      "k": "p",
      "t": "Bevor die App das Modell ändert, zeigt sie Vorher und Nachher. Hier erzeugt sie 164 Kombinationen, 98 für die Tragfähigkeit und 66 für die Gebrauchstauglichkeit, mit 32 Windlastfällen, die Richtungen, Innendruck und Torsion abdecken. Sie listet auch die getroffenen Annahmen auf, was die Erzeugung nicht abdeckt und wie jeder Wert zustande kommt, mit dem zugehörigen Artikel. Von Hand eingegebene Lasten bleiben erhalten."
    },
    {
      "k": "img",
      "base": "blog/building-loads-en",
      "w": 1600,
      "h": 1199,
      "alt": "Dialog zur automatischen Lasterzeugung nach Norm mit der Tabelle Vorher und Nachher, den zu beachtenden Lastfällen, den Annahmen und dem, was nicht abgedeckt ist",
      "caption": "Der Lastplan vor dem Anwenden. Er warnt, dass er zu Lastfällen hinzukommt, die schon Lasten enthalten. Hier ist das gewollt, denn Wände und Treppen waren bereits eingegeben."
    },
    {
      "k": "p",
      "t": "Der Generator arbeitet mit den CIRSOC-Normen, den Eurocodes mit und ohne britische Anhänge, ASCE 7 und den Normen von Brasilien, Mexiko, Kolumbien, Peru, Chile, Ecuador, Bolivien, Indien, der Türkei, Pakistan, Bangladesch, Vietnam und Indonesien."
    },
    {
      "k": "link",
      "slug": "/coverage",
      "t": "Der Stand jeder Norm, Land für Land:"
    },
    {
      "k": "h",
      "t": "3. Die Ergebnisse gegen eine Handrechnung"
    },
    {
      "k": "p",
      "t": "Die Berechnung ist dreidimensional: Die Decken werden als Platten vernetzt, und jedes Geschoss wirkt als starre Scheibe. Als Erstes prüfen wir das Gleichgewicht. Wir haben das Gewicht des Gebäudes von Hand addiert und mit den Auflagerkräften der zwölf Fundamente verglichen."
    },
    {
      "k": "table",
      "caption": "Die vertikalen Lasten, von Hand addiert, in kN. Die Auflagerkräfte des Programms ergeben dasselbe: 5.474,41 kN ständige Last und 1.534,40 kN Nutzlast.",
      "head": [
        "Last",
        "Berechnung",
        "Summe"
      ],
      "rows": [
        [
          "Decken",
          "504 m² × 0,15 m × 25 kN/m³",
          "1.890,00"
        ],
        [
          "Estrich, Fliesen und Unterdecke",
          "540 m² × 1,77 kN/m², über die vier Ebenen",
          "955,80"
        ],
        [
          "Balken",
          "324 m × 0,20 m × 0,50 m × 25 kN/m³",
          "810,00"
        ],
        [
          "Stützen",
          "144 m × 0,30 m × 0,30 m × 25 kN/m³",
          "324,00"
        ],
        [
          "Wände und Attika",
          "198 m × 6,5 kN/m + 48 m × 1,5 kN/m",
          "1.359,00"
        ],
        [
          "Treppen",
          "Auflagerkräfte der Läufe auf die Balken",
          "135,61"
        ],
        [
          "Summe ständige Last",
          "",
          "5.474,41"
        ],
        [
          "Nutzlast",
          "540 m² × 2,75 kN/m² + 49,40 kN aus den Treppen",
          "1.534,40"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Zwei Vereinfachungen liegen auf der sicheren Seite: Das Treppenauge trägt zusätzlich zur Treppe die Last einer Decke, und das Dach trägt die Nutzlast eines Wohngeschosses."
    },
    {
      "k": "p",
      "t": "Danach haben wir uns die Verschiebungen angesehen: 4,7 mm Horizontalverschiebung unter Wind bei 12 m Höhe und höchstens 8,1 mm Deckendurchbiegung unter 1,2 D + 1,6 L. Das sind elastische Werte mit ungerissenen Querschnitten. Jeder Lastfall, jede Kombination und die Umhüllende lassen sich in 3D und in Tabellen ansehen und nach Excel exportieren."
    },
    {
      "k": "img",
      "base": "blog/building-moments-en",
      "w": 1600,
      "h": 1152,
      "alt": "Vernetztes 3D-Modell mit den Biegemomentenlinien der Balken und Stützen für die Kombination 1,2 D plus 1,6 L",
      "caption": "Biegemomente unter 1,2 D + 1,6 L am vernetzten Modell."
    },
    {
      "k": "p",
      "t": "Die Decken sind mit 1 m vernetzt. Wir haben Berechnung und Bemessung mit 0,5 m wiederholt: Stützen und Fundamente bekamen dieselbe Bewehrung, und bei Balken und Decken betrugen die Unterschiede einen Stab oder eine Abstandsstufe. Mit beiden Netzen erfüllen dieselben Bauteile den Nachweis."
    },
    {
      "k": "h",
      "t": "4. Die Bewehrung des ganzen Gebäudes"
    },
    {
      "k": "p",
      "t": "Betonblätter nimmt die 98 Tragfähigkeitskombinationen und schlägt die Bewehrung von Balken, Stützen, Decken, Fundamenten und Treppen nach der gewählten Norm vor, hier CIRSOC 201-2025. Jede Zeile zeigt die Stäbe, die Bügel, die Ausnutzung und den maßgebenden Nachweis. Ins Projekt kommt der Vorschlag erst, wenn man ihn übernimmt."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Was die App für dieses Gebäude vorgeschlagen hat.",
      "head": [
        "Bauteile",
        "Erfüllt",
        "Bewehrung"
      ],
      "rows": [
        [
          "Balken",
          "28 von 28",
          "Durchlaufende Stäbe Ø10 und Ø12, Zulagen an Auflagern und in Feldern, Bügel Ø8 alle 12,5 bis 22,5 cm"
        ],
        [
          "Stützen",
          "48 von 48",
          "8 Ø12, Bewehrungsgrad 1,00 %, Bügel Ø6 alle 17,5 cm"
        ],
        [
          "Decken",
          "21 von 21",
          "Ø8 alle 15 bis 17,5 cm"
        ],
        [
          "Fundamente",
          "12 von 12",
          "Ø16 alle 20 cm, in Fundamenten von 175 × 175 × 35 bis 280 × 280 × 45 cm"
        ],
        [
          "Treppenläufe",
          "0 von 6",
          "Ø8 alle 10 cm, aber die Platte ist 5,7 cm zu dünn"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Neben dem Blatt lassen sich bis zu drei Ansichten desselben Gebäudes öffnen: der Grundriss, Bewehrung und Durchbiegung der Decken, die Fundamente, ein Rahmen entlang einer Achse oder die Stäbe in 3D. Ein Klick auf ein Bauteil in der Ansicht öffnet seine Zeile."
    },
    {
      "k": "img",
      "base": "blog/building-beams-en",
      "w": 1600,
      "h": 905,
      "alt": "Balkenblatt mit den 28 Balken des Gebäudes, ihren Stäben, Bügeln, der Ausnutzung und dem Status OK, neben dem Rahmen in Achse 2 mit den Momentenlinien seiner vier Ebenen",
      "caption": "Das Balkenblatt und daneben der Rahmen in Achse 2 mit seinen Momenten. Unten erinnert der Zähler daran, dass sechs Treppenläufe noch offen sind."
    },
    {
      "k": "p",
      "t": "Jedes Bauteil lässt sich öffnen und bearbeiten: durchlaufende Stäbe, Zulagen je Auflager und je Feld, Bügel je Bereich. Bei jeder Änderung zeichnet das Blatt den Stabauszug neu und wiederholt die Nachweise, mit Artikel und Rechenweg. Eine Ableselinie läuft über den Balken und gibt die Werte an jeder Stelle an: In V5, 2,00 m von Stütze C10 entfernt, beträgt das Moment 42,5 kN·m und der Widerstand 57,4 kN·m. Reicht keine Bewehrung aus, schlägt die App einen Querschnitt oder einen Beton vor, der den Nachweis erfüllt."
    },
    {
      "k": "img",
      "base": "blog/building-beam-detail-en",
      "w": 1600,
      "h": 1083,
      "alt": "Detail des Balkens V5: Ansicht mit den Stäben A bis E und den Bügeln, Momenten- und Querkraftlinien mit ihren Werten gegen den Widerstand und die Ablesung bei x = 2,00 m",
      "caption": "Balken V5. Oben die Stäbe mit Position und Länge. Unten Momente und Querkräfte in Farbe, der Widerstand gestrichelt und die Ablesung bei 2,00 m."
    },
    {
      "k": "p",
      "t": "Bei den Stützen ist jede Kombination ein Punkt im Interaktionsdiagramm, in zwei Ebenen und in 3D. Im Erdgeschoss erreicht C6 in der ungünstigsten Kombination 42 % ihres Widerstands, und die App weist darauf hin, dass für diese Schnittgrößen 25 × 25 cm genügen würden."
    },
    {
      "k": "img",
      "base": "blog/building-column-en",
      "w": 1600,
      "h": 862,
      "alt": "Blatt der Stütze C6 mit den Interaktionsdiagrammen N–Mx, N–My und Mx–My, der 3D-Fläche, dem Querschnitt im Grenzzustand und daneben dem Bewehrungskorb",
      "caption": "Stütze C6 im Erdgeschoss: die Kombinationen im Interaktionsdiagramm, der Querschnitt im Grenzzustand und daneben ihre Stäbe."
    },
    {
      "k": "p",
      "t": "Bei den Decken zeigt eine Ansicht alle Stäbe im Grundriss und eine andere die Ausnutzung. In der ersten Ebene ist die am höchsten beanspruchte Stelle das Auflager über dem Balken V2, mit 94 %."
    },
    {
      "k": "img",
      "base": "blog/building-slab-plan-en",
      "w": 1600,
      "h": 1043,
      "alt": "Deckengrundriss der ersten Ebene mit unterer und oberer Bewehrung, jeder Stab mit Position, Durchmesser, Abstand und Länge",
      "caption": "Die Decken der ersten Ebene: untere und obere Stäbe mit Position, Abstand und Länge."
    },
    {
      "k": "p",
      "t": "Vereinheitlichen fasst ähnliche Bewehrungen zusammen und bemisst zur Kontrolle das ganze Tragwerk neu. Bei 10 % zulässigen Mehrkosten würden hier die unterschiedlichen Bewehrungen von 19 auf 11 sinken und die Stabpositionen von 133 auf 111, mit 2,3 % mehr Stahl. Für dieses Beispiel haben wir den ursprünglichen Vorschlag behalten."
    },
    {
      "k": "p",
      "t": "Die Treppen bleiben dem Tragwerksplaner überlassen. Das Blatt zeichnet jede als Ganzes und weist sie mit einer Stützweite von 3,70 m nach, bis zum Rand des Podests. Für die Biegung genügt Ø8 alle 10 cm, aber die Läufe sind 15 cm dick, und ohne Berechnung der Durchbiegung beträgt die Mindestdicke 20,7 cm. Man kann die Platte dicker machen, einen Podestbalken ergänzen oder die 15 cm mit einer Durchbiegungsberechnung nachweisen. Bis dahin zählt die App sie am Fuß jedes Blatts, färbt sie in 3D magenta und lässt sie aus den Plänen weg."
    },
    {
      "k": "img",
      "base": "blog/building-stair-en",
      "w": 1600,
      "h": 1125,
      "alt": "Schnitt der Erdgeschosstreppe: ein erster Lauf mit neun Stufen, Podest, Auflagern, Maßen und nummerierten Stäben Ø8, der zweite Lauf in Grau",
      "caption": "Die Treppe im Erdgeschoss: der erste Lauf mit Podest, Auflagern und Stäben, der zweite in Grau."
    },
    {
      "k": "p",
      "t": "Für die Gründung vergleicht die App fünf Varianten mit derselben zulässigen Bodenpressung. Wir haben 150 kPa eingegeben, einen angenommenen Wert: Der tatsächliche kommt aus dem Baugrundgutachten. Die zwölf Einzelfundamente erfüllen den Nachweis mit 21,6 m³ Beton, Streifenfundamente mit 47,5 m³. Bodenplatte und Pfähle haben mit den Standardwerten Bauteile, die ihn nicht erfüllen."
    },
    {
      "k": "img",
      "base": "blog/building-footings-en",
      "w": 1600,
      "h": 939,
      "alt": "Fundamentblatt mit der zulässigen Bodenpressung, dem Vergleich von fünf Gründungsvarianten und daneben dem Grundriss mit den Bewehrungsmatten der zwölf Fundamente",
      "caption": "Die fünf Gründungen nebeneinander und die Bewehrung der zwölf Fundamente im Grundriss. Die übernommene Variante geht in die 3D-Ansicht, die Biegeliste und die Pläne ein."
    },
    {
      "k": "p",
      "t": "Neben CIRSOC 201 gibt es Betonnormen für die USA, die Europäische Union, das Vereinigte Königreich, Spanien, Italien, Brasilien, Mexiko, Kolumbien, Chile, Peru, Indien, die Türkei, Bangladesch und Indonesien. CIRSOC 201 und die indische IS 456 sind mit veröffentlichten Rechenbeispielen abgeglichen. Die übrigen haben ihre Tests, und dieser Schritt steht noch aus."
    },
    {
      "k": "h",
      "t": "5. Die Konstruktions- und Bewehrungspläne"
    },
    {
      "k": "p",
      "t": "Pläne stellt die Blätter in A3, A1 oder A0 zusammen, mit den gewählten Ebenen und Bauteilarten, und lädt sie als eine ZIP-Datei herunter: eine DXF je Blatt und eine PDF mit allen. Was sich wiederholt, wird einmal gezeichnet, mit seiner Anzahl: Die 48 Stützenabschnitte kommen mit vier Zeichnungen aus und die zwölf Fundamente mit sechs. Für dieses Gebäude wurden es 27 Blätter A1: 19 für Balken und Positionspläne, drei für Stützen, drei für Decken und zwei für Fundamente."
    },
    {
      "k": "p",
      "t": "Das erste Blatt enthält die Baustoffe, die Betondeckungen und die Verankerungs- und Übergreifungslängen. In den Positionsplänen steht die Bewehrung an jedem Balken, und der Fundamentplan gibt Maße und Höhenlage jedes Fundaments an."
    },
    {
      "k": "img",
      "base": "blog/building-plan-sheet-en",
      "w": 1600,
      "h": 1125,
      "alt": "Exportierter Plan: Positionsplan von Floor 1 mit Achsen, Maßen und der Bewehrung an jedem Balken",
      "caption": "Positionsplan von Floor 1. Ausschnitt aus Blatt E-01, im Maßstab 1:50."
    },
    {
      "k": "img",
      "base": "blog/building-foundation-sheet-en",
      "w": 1600,
      "h": 1160,
      "alt": "Exportierter Plan: Fundamentplan mit den Achsen und den zwölf Fundamenten, jedes mit Abmessungen, Höhenlage und Maßen zur Achse",
      "caption": "Fundamentplan, von den Achsen aus vermaßt. Ausschnitt aus Blatt E-26, im Maßstab 1:50."
    },
    {
      "k": "p",
      "t": "Die Balkenblätter enthalten Ansicht, Stabauszug, Schnitte und Stabliste."
    },
    {
      "k": "img",
      "base": "blog/building-beam-sheet-en",
      "w": 1600,
      "h": 919,
      "alt": "Exportierter Plan: Ansicht des Balkens V5 mit seinen Bügeln und dem vermaßten Auszug der Stäbe A bis E",
      "caption": "Ansicht und Stabauszug des Balkens V5. Ausschnitt aus Blatt E-05, im Maßstab 1:20."
    },
    {
      "k": "img",
      "base": "blog/building-bar-schedule-en",
      "w": 1600,
      "h": 778,
      "alt": "Exportierter Plan: Stabliste des Balkens V5 mit Position, Durchmesser, Skizze, Anzahl, Längen und Gewicht",
      "caption": "Die Stabliste desselben Balkens: 97,9 kg Stahl."
    },
    {
      "k": "p",
      "t": "Was den Nachweis nicht erfüllt, bleibt draußen. Beim Export hat die App die sechs Treppenläufe aufgelistet und nicht gezeichnet. Solange das Modul in der Testphase ist, trägt jedes Blatt diesen Hinweis neben dem Schriftfeld."
    },
    {
      "k": "p",
      "t": "Die Biegeliste fasst das ganze Gebäude zusammen: 11.007 kg Stahl in 9.337 Stäben, ohne die Treppen, rund 20 kg pro Quadratmeter. Mit 10 % Verschnitt sind 12.108 kg zu bestellen. Sie lässt sich als CSV und als BVBS exportieren, das Format, das Biegemaschinen lesen."
    },
    {
      "k": "h",
      "t": "Mit einem ähnlichen Gebäude ausprobieren"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=pro-rc-four-storey",
      "label": "Das Gebäude in Stabileo PRO öffnen",
      "t": "Die Bibliothek von Stabileo PRO enthält ein weiteres viergeschossiges Betongebäude, dessen Lasten schon erzeugt sind. Öffnen Sie es, klicken Sie auf Berechnen und machen Sie mit den Betonblättern weiter:"
    },
    {
      "k": "h",
      "t": "Wann CYPECAD die bessere Wahl bleibt"
    },
    {
      "k": "ul",
      "items": [
        "Wenn Sie die Ergebnisse ohne weitere Prüfung verwenden wollen. Eine interne Prüfung hat Fehler in der automatischen Lasterzeugung und in der Betonbemessung gefunden, und die Korrekturen laufen noch. Die App weist darauf hin und bittet um eine unabhängige Kontrolle.",
        "Wenn Sie Software brauchen, die seit Jahrzehnten im Einsatz ist oder die ein unabhängiger zugelassener Ingenieur geprüft hat. Diese Prüfung steht noch aus.",
        "Wenn Sie wissen müssen, wie nah die Ergebnisse der beiden Programme beieinanderliegen. Wir haben dieses Gebäude nicht in CYPECAD berechnet.",
        "Wenn Ihr Büro CYPECAD-Dateien austauscht. Stabileo kann sie weder öffnen noch schreiben.",
        "Wenn das Gebäude sehr groß ist. Die Berechnung läuft im Arbeitsspeicher des Browsers, und ein feines Netz mit vielen Windlastfällen kann ihn erschöpfen."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/under-audit.md",
      "label": "Automatische Lasten und Betonbemessung in der Prüfung",
      "t": "Die offenen Fehler sind veröffentlicht, einer nach dem anderen:"
    },
    {
      "k": "note",
      "t": "CYPECAD ist eine Marke von CYPE Ingenieros. Stabileo ist weder mit CYPE verbunden noch von CYPE unterstützt. Das Gebäude auf dieser Seite und seinen Architekturplan haben wir selbst erstellt."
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
      "q": "Öffnet Stabileo CYPECAD-Dateien?",
      "a": "Nein. Es öffnet Pläne in DXF und DWG, IFC-Modelle, eigene Dateien und eine Excel-Vorlage. Um ein Gebäude zu übertragen, kann man vom selben Architekturgrundriss ausgehen."
    },
    {
      "q": "Liefern Stabileo und CYPECAD dieselben Ergebnisse?",
      "a": "Das haben wir nicht gemessen. Beim Gebäude auf dieser Seite haben wir das Gleichgewicht mit einer Handrechnung geprüft und die Berechnung mit einem feineren Netz wiederholt. Stabmodelle vergleichen wir auf den Seiten zu STAAD.Pro und zur Zuverlässigkeit mit anderen Programmen."
    },
    {
      "q": "Was macht die App selbst, und was entscheide ich?",
      "a": "Die App erzeugt die Lasten, rechnet, schlägt die Bewehrung vor und stellt die Pläne zusammen. Sie legen fest, wo Stützen und Balken stehen, dazu die Querschnitte, die Daten des Bauwerks und die Bodenpressung, und Sie übernehmen oder bearbeiten jede Bewehrung."
    },
    {
      "q": "Kann ich die Pläne so abgeben, wie sie herauskommen?",
      "a": "Prüfen Sie sie vorher, wie bei jedem Programm. Derzeit tragen sie den Hinweis, dass das Modul in der Testphase ist, und die Verantwortung bleibt bei der Fachperson, die sie unterschreibt."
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
