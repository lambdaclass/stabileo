import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  title: "Stabileo in Ihrem KI-Assistenten",
  metaTitle: "Stabileo MCP: Tragwerksberechnung in Claude, Codex und Cursor",
  description: "Fragen Sie Claude, Codex oder Cursor nach Rahmen, Platte oder Halle. Der offene Rechenkern von Stabileo rechnet auf Ihrem Computer und zeichnet die Diagramme.",
  eyebrow: "Stabileo MCP · Beta",
  lead: "Beschreiben Sie ein Tragwerk so, wie Sie es einer Kollegin oder einem Kollegen erklären würden. Ihr Assistent modelliert es, der Rechenkern von Stabileo berechnet es auf Ihrem Computer, und die Diagramme erscheinen im Gespräch. Ein Link öffnet dasselbe Modell in Stabileo, wo Sie weiterarbeiten.",
  action: {
    label: "Installieren",
    to: "install",
  },
  blocks: [
    {
      k: "h",
      t: "So fragen Sie",
    },
    {
      k: "p",
      t: "Vier Fragen aus dem Alltag, mit den Werten, die Stabileo jeweils liefert. Was in der Frage fehlt, etwa die Stahlgüte oder die Verbände, legt Ihr Assistent fest und teilt es Ihnen mit. Ihre Werte können leicht abweichen.",
    },
    {
      k: "ask",
      t: "Eine Stahlhalle, 20 m breit, 30 m lang und 7 m hoch: Stützen HEB 240, Gurte IPE 200 und Pfetten UPN 140. 0,3 kN/m² ständige Last und 0,5 kN/m² Nutzlast auf dem Dach. Kombiniere 1.2D + 1.6L und zeig mir die Normalkräfte.",
      answer: "Ein Modell mit 353 Stäben, mit Fachwerkbindern, Stützen, Pfetten und Verbänden, berechnet und im Chat gezeichnet.",
      figures: [
        ["20,7 t", "Stahl"],
        ["−279,7 kN", "größte Normalkraft, in einem Obergurt"],
        ["51,7 mm", "größte vertikale Verformung unter 1.2D + 1.6L"],
      ],
      shot: {
        base: "mcp-shed",
        w: 1600,
        h: 1371,
        alt: "Normalkraftdiagramm der Halle in der Ansicht, die Stabileo im Chat öffnet",
      },
    },
    {
      k: "ask",
      t: "Ein Rahmen, 6 m breit und 4 m hoch, eingespannte Stützen HEB 200 und Riegel IPE 300, 15 kN/m ständige Last auf dem Riegel und 10 kN Wind am Kopf. Für 1.2D + 1.6W gibt mir ein anderes Programm vertikale Auflagerkräfte von 58,5 kN und 52 kN sowie 36,3 kN·m am rechten Fußpunkt. Stimmt das?",
      answer: "Jeder Wert bekommt sein eigenes Urteil, mit der Toleranz, nach der es gefällt wurde.",
      figures: [
        ["58,5 kN", "stimmt überein: Stabileo erhält 58,55 kN"],
        ["36,3 kN·m", "gleicher Betrag, umgekehrtes Vorzeichen: Vorzeichenkonvention prüfen"],
        ["52 kN", "weicht ab: Stabileo erhält 49,4 kN"],
      ],
      shot: {
        base: "mcp-opinion",
        w: 1600,
        h: 1371,
        alt: "Biegemomentendiagramm des Rahmens unter 1.2D + 1.6W in der Ansicht, die Stabileo im Chat öffnet",
      },
    },
    {
      k: "ask",
      t: "Ein parallelgurtiger Fachwerkträger mit 24 m Spannweite und Gurten HEB 100, der neben dem Eigengewicht 4 kN/m trägt, je zur Hälfte an jedem Gurt. Vergleiche Höhen von 1,2 bis 2,8 m. Welche ist die kleinste, bei der die Durchbiegung unter L/500 bleibt?",
      answer: "Es berechnet die fünf Varianten, vergleicht Durchbiegung und Stahlbedarf und antwortet 1,6 m: Der Grenzwert liegt bei 48 mm.",
      figures: [
        ["1,2 m", "60,0 mm · 1,39 t"],
        ["1,6 m", "36,1 mm · 1,46 t"],
        ["2,0 m", "25,3 mm · 1,53 t"],
        ["2,4 m", "19,7 mm · 1,60 t"],
        ["2,8 m", "16,6 mm · 1,68 t"],
      ],
    },
    {
      k: "ask",
      t: "Eine Platte von 6 × 5 m, 16 cm dick, auf Balken 30 × 40 cm, mit einer Treppenöffnung von 1 × 2 m und 5 kN/m² neben dem Eigengewicht. Wie groß ist die Durchbiegung, und was passiert mit dem Moment neben der Öffnung?",
      answer: "Bei halber Netzweite bleibt die Durchbiegung gleich, und das Moment an der Ecke der Öffnung wächst weiter, wie in jedem Finite-Elemente-Modell. Stabileo weist darauf hin: Bemessen Sie mit dem Mittelwert über einen Streifen und lassen Sie die Spitze außer Acht.",
      figures: [
        ["4,8 mm", "Durchbiegung, mit 25 cm und mit 12,5 cm Netzweite"],
        ["11,4 kN·m/m", "Feldmoment, fern der Öffnung"],
        ["16,6 → 20,0 kN·m/m", "Moment an der Ecke, von einem Netz zum anderen"],
      ],
      shot: {
        base: "mcp-slab",
        w: 1600,
        h: 1371,
        alt: "Farbverlauf des Biegemoments in der Platte, mit der Spitze an einer Ecke der Öffnung",
      },
    },
    {
      k: "h",
      t: "Installation",
      id: "install",
    },
    {
      k: "p",
      t: "Während der Beta kostenlos, auch für die gewerbliche Nutzung. Sie brauchen weder ein Stabileo-Konto noch KI-Schlüssel. Claude Desktop bringt alles Nötige mit; die anderen Assistenten brauchen Node.js 20 oder neuer.",
    },
    {
      k: "install",
      labels: {
        desktop: [
          "Laden Sie die Erweiterung herunter.",
          "Öffnen Sie die Datei. Falls nichts passiert, ziehen Sie sie in Claude Desktop auf Einstellungen › Erweiterungen.",
          "Wählen Sie den Ordner für Ihre Modelle und bestätigen Sie.",
        ],
        download: "Für Claude Desktop herunterladen",
        terminal: "Fügen Sie das in ein Terminal ein:",
        cursor: "Zu Cursor hinzufügen",
        file: "Oder tragen Sie das in ~/.cursor/mcp.json ein:",
        copy: "Kopieren",
        copied: "Kopiert",
        check: "So prüfen Sie, ob es funktioniert:",
        other: "Andere Assistenten",
        otherText: "Jedes Programm, das lokale MCP-Server ausführt, startet ihn mit diesem Befehl:",
      },
    },
    {
      k: "h",
      t: "Was es Ihnen zu jedem Wert sagt",
    },
    {
      k: "ul",
      items: [
        "Zu welchem Lastfall oder welcher Kombination er gehört und ob das Eigengewicht enthalten ist.",
        "Ob der Rechenkern eine Fehlerschranke für diesen Wert nachgewiesen hat oder warum das nicht möglich war.",
        "Ob die Iteration konvergiert ist. Ein Ergebnis, das nicht im Gleichgewicht ist, wird als solches gekennzeichnet.",
        "Wo das Maximum liegt: der Stab und die Stelle auf dem Stab, oder der Punkt der Platte.",
      ],
    },
    {
      k: "h",
      t: "Was es sonst noch kann",
    },
    {
      k: "ul",
      items: [
        "Eigenformen, Knicken, P-Delta und Antwortspektrum, für den Lastfall oder die Kombination, die Sie nennen.",
        "Modelle aus SAP2000, ETABS, STAAD.Pro, SAF und IFC, hinein und hinaus. Es vergleicht auch ein Modell aus SAP2000 oder ETABS mit den Ergebnissen dieses Programms.",
        "Ein Berechnungsbericht als PDF und eine Datei, die die Berechnung auf einem anderen Computer mit derselben Version Bit für Bit wiederholt.",
        "Ein OpenSees-Skript, um die Ergebnisse mit einem anderen Rechenkern zu prüfen.",
      ],
    },
    {
      k: "h",
      t: "Wohin Ihr Modell geht",
    },
    {
      k: "p",
      t: "Die Berechnung läuft auf Ihrem Computer. Der Server öffnet keine Verbindung ins Internet, sendet keine Nutzungsdaten und schreibt nur in den Ordner, den Sie wählen.",
    },
    {
      k: "note",
      t: "Ihr Assistent sendet das Gespräch dagegen an seinen Anbieter: was Sie schreiben sowie das Modell und die Ergebnisse, die er von Stabileo erhält. Lesen Sie bei vertraulichen Projekten vorher die Bedingungen dieses Anbieters.",
    },
    {
      k: "h",
      t: "Was bei Ihnen bleibt",
    },
    {
      k: "p",
      t: "Es führt keine Nachweise für Stäbe, Anschlüsse oder Fundamente nach Norm und erzeugt keine Wind- oder Erdbebenlasten. Normnachweise gibt es in Stabileo PRO, am selben Modell. Das ingenieurmäßige Urteil und die Verantwortung für den Entwurf bleiben bei Ihnen.",
    },
    {
      k: "ext",
      href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
      label: "Dokumentation und Quellcode",
      t: "Alle Werkzeuge, ihre Grenzen und was getestet wurde:",
    },
    {
      k: "link",
      slug: "/integrations",
      t: "Um Modelle aus der App heraus mit anderen Programmen auszutauschen:",
    },
  ],
  faqTitle: "Häufige Fragen",
  faq: [
    {
      q: "Mit welchen Assistenten funktioniert es?",
      a: "Mit denen, die lokale MCP-Server ausführen: unter anderem Claude Desktop, Claude Code, Codex, Cursor, VS Code und Gemini CLI. ChatGPT, Claude und Gemini im Browser können kein Programm auf Ihrem Computer starten und es daher nicht nutzen.",
    },
    {
      q: "Kostet es etwas?",
      a: "Nein. Während der Beta ist es kostenlos, auch für die gewerbliche Nutzung, und der Code ist unter der Lizenz AGPL-3.0 offen. Ihr Assistent hat seinen eigenen Tarif und seine eigenen Grenzen.",
    },
    {
      q: "Muss ich programmieren können?",
      a: "Nein. In Claude Desktop öffnen Sie eine Datei. Die anderen Assistenten brauchen einen Befehl, den Sie von dieser Seite kopieren.",
    },
    {
      q: "Kann ich die Ergebnisse in einem Projekt verwenden?",
      a: "Wie bei jedem Statikprogramm: nachdem Sie das Modell geprüft haben. Öffnen Sie es in Stabileo, gehen Sie Auflager, Querschnitte, Lasten und Kombinationen durch und vergleichen Sie die maßgebenden Ergebnisse mit einer Handrechnung.",
    },
  ],
};

export default body;
