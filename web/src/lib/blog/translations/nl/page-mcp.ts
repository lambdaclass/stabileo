import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  title: "Stabileo in uw AI-assistent",
  metaTitle: "Stabileo MCP: constructieberekening in Claude, Codex en Cursor",
  description: "Vraag Claude, Codex of Cursor om een raamwerk, een plaat of een hal. De open rekenkern van Stabileo rekent op uw computer en tekent de diagrammen in de chat.",
  eyebrow: "Stabileo MCP · bèta",
  lead: "Beschrijf een constructie zoals u dat aan een collega zou doen. Uw assistent modelleert haar, de rekenkern van Stabileo berekent haar op uw computer en de diagrammen komen terug in het gesprek. Een link opent hetzelfde model in Stabileo, om er verder aan te werken.",
  action: {
    label: "Installeren",
    to: "install",
  },
  blocks: [
    {
      k: "h",
      t: "Vraag het zo",
    },
    {
      k: "p",
      t: "Vier vragen uit de dagelijkse praktijk, met de waarden die Stabileo bij elk ervan geeft. Wat de vraag openlaat, zoals de staalsoort of de windverbanden, vult uw assistent in en meldt hij u. Uw waarden kunnen iets afwijken.",
    },
    {
      k: "ask",
      t: "Een stalen hal van 20 m breed, 30 m lang en 7 m hoog: kolommen HEB 240, randstaven IPE 200 en gordingen UPN 140. 0,3 kN/m² blijvende belasting en 0,5 kN/m² veranderlijke belasting op het dak. Combineer 1,2D + 1,6L en laat me de normaalkrachten zien.",
      answer: "Een model van 353 staven, met vakwerkspanten, kolommen, gordingen en windverbanden, berekend en getekend in de chat.",
      figures: [
        ["20,7 t", "staal"],
        ["−279,7 kN", "grootste normaalkracht, in een bovenrand"],
        ["51,7 mm", "grootste verticale verplaatsing bij 1,2D + 1,6L"],
      ],
      shot: {
        base: "mcp-shed",
        w: 1600,
        h: 1371,
        alt: "Normaalkrachtendiagram van de hal in de weergave die Stabileo in de chat opent",
      },
    },
    {
      k: "ask",
      t: "Een portaal van 6 m breed en 4 m hoog, ingeklemde kolommen HEB 200 en ligger IPE 300, 15 kN/m blijvende belasting op de ligger en 10 kN wind bovenaan. Voor 1,2D + 1,6W geeft een ander programma verticale oplegreacties van 58,5 kN en 52 kN, en 36,3 kN·m bij de rechter voet. Klopt dat?",
      answer: "Elke waarde krijgt een eigen oordeel, met de tolerantie die daarbij is gebruikt.",
      figures: [
        ["58,5 kN", "klopt: Stabileo geeft 58,55 kN"],
        ["36,3 kN·m", "zelfde grootte, tegengesteld teken: controleer de tekenafspraak"],
        ["52 kN", "wijkt af: Stabileo geeft 49,4 kN"],
      ],
      shot: {
        base: "mcp-opinion",
        w: 1600,
        h: 1371,
        alt: "Momentenlijn van het portaal bij 1,2D + 1,6W in de weergave die Stabileo in de chat opent",
      },
    },
    {
      k: "ask",
      t: "Een vakwerkligger van 24 m met evenwijdige randen, randstaven HEB 100, die naast het eigengewicht 4 kN/m draagt, op elke rand de helft. Vergelijk hoogtes van 1,2 tot 2,8 m. Wat is de kleinste hoogte waarbij de doorbuiging onder L/500 blijft?",
      answer: "Hij berekent de vijf varianten, vergelijkt de doorbuiging en het staalgewicht van elk en antwoordt 1,6 m: de grens is 48 mm.",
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
      t: "Een plaat van 6 × 5 m, 16 cm dik, op balken van 30 × 40 cm, met een trapgat van 1 × 2 m en 5 kN/m² naast het eigengewicht. Hoe groot is de doorbuiging, en wat gebeurt er met het moment naast het trapgat?",
      answer: "Bij een half zo grote maaswijdte blijft de doorbuiging gelijk en blijft het moment in de hoek van het trapgat groeien, zoals in elk eindige-elementenmodel. Stabileo waarschuwt ervoor: dimensioneer met het gemiddelde over een strook en laat de piek buiten beschouwing.",
      figures: [
        ["4,8 mm", "doorbuiging, met een maaswijdte van 25 cm en van 12,5 cm"],
        ["11,4 kN·m/m", "veldmoment, ver van het trapgat"],
        ["16,6 → 20,0 kN·m/m", "moment in de hoek, van het ene naar het andere net"],
      ],
      shot: {
        base: "mcp-slab",
        w: 1600,
        h: 1371,
        alt: "Kleurenkaart van het buigend moment in de plaat, met de piek in een hoek van het trapgat",
      },
    },
    {
      k: "h",
      t: "Installeren",
      id: "install",
    },
    {
      k: "p",
      t: "Gratis tijdens de bèta, ook voor commercieel gebruik. U hebt geen Stabileo-account en geen AI-sleutels nodig. Claude Desktop heeft alles al aan boord; de andere assistenten hebben Node.js 20 of nieuwer nodig.",
    },
    {
      k: "install",
      labels: {
        desktop: [
          "Download de extensie.",
          "Open het bestand. Gebeurt er niets, sleep het dan naar Settings › Extensions in Claude Desktop.",
          "Kies de map voor uw modellen en bevestig.",
        ],
        download: "Downloaden voor Claude Desktop",
        terminal: "Plak dit in een terminal:",
        cursor: "Toevoegen aan Cursor",
        file: "Of zet dit in ~/.cursor/mcp.json:",
        copy: "Kopiëren",
        copied: "Gekopieerd",
        check: "Om te controleren of het werkt:",
        other: "Andere assistenten",
        otherText: "Elk programma dat lokale MCP-servers uitvoert, start hem met deze opdracht:",
      },
    },
    {
      k: "h",
      t: "Wat hij u over elke waarde vertelt",
    },
    {
      k: "ul",
      items: [
        "Bij welk belastinggeval of welke combinatie ze hoort en of het eigengewicht is meegenomen.",
        "Of de rekenkern een foutgrens voor die waarde heeft bewezen, of waarom dat niet lukte.",
        "Of de iteratie is geconvergeerd. Een resultaat dat niet in evenwicht is, wordt als zodanig gemarkeerd.",
        "Waar het maximum ligt: de staaf en de plaats erop, of het punt van de plaat.",
      ],
    },
    {
      k: "h",
      t: "Wat hij nog meer doet",
    },
    {
      k: "ul",
      items: [
        "Trillingsvormen, knik, P-Delta en responsspectrum, voor het belastinggeval of de combinatie die u noemt.",
        "Modellen van SAP2000, ETABS, STAAD.Pro, SAF en IFC, in beide richtingen. Hij vergelijkt ook een model van SAP2000 of ETABS met de resultaten van dat programma.",
        "Een berekeningsrapport in PDF en een bestand dat de berekening bit voor bit herhaalt op een andere computer met dezelfde versie.",
        "Een OpenSees-script, om de resultaten met een andere rekenkern te controleren.",
      ],
    },
    {
      k: "h",
      t: "Waar uw model heen gaat",
    },
    {
      k: "p",
      t: "De berekening draait op uw computer. De server maakt geen verbinding met internet, verstuurt geen gebruiksgegevens en schrijft alleen in de map die u kiest.",
    },
    {
      k: "note",
      t: "Uw assistent stuurt het gesprek wel naar zijn aanbieder: wat u schrijft, en het model en de resultaten die hij van Stabileo krijgt. Lees bij een vertrouwelijk project eerst de voorwaarden van die aanbieder.",
    },
    {
      k: "h",
      t: "Wat aan u blijft",
    },
    {
      k: "p",
      t: "Hij toetst geen staven, verbindingen of funderingen aan een norm en genereert geen wind- of aardbevingsbelasting. Normtoetsen vindt u in Stabileo PRO, op hetzelfde model. Het constructieve oordeel en de verantwoordelijkheid voor het ontwerp blijven bij u.",
    },
    {
      k: "ext",
      href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
      label: "Documentatie en broncode",
      t: "Elk hulpmiddel, de grenzen ervan en wat er is getest:",
    },
    {
      k: "link",
      slug: "/integrations",
      t: "Om vanuit de app modellen met andere programma’s uit te wisselen:",
    },
  ],
  faqTitle: "Veelgestelde vragen",
  faq: [
    {
      q: "Met welke assistenten werkt het?",
      a: "Met assistenten die lokale MCP-servers uitvoeren: onder andere Claude Desktop, Claude Code, Codex, Cursor, VS Code en Gemini CLI. ChatGPT, Claude en Gemini in de browser kunnen geen programma op uw computer starten en kunnen hem dus niet gebruiken.",
    },
    {
      q: "Kost het iets?",
      a: "Nee. Het is gratis tijdens de bèta, ook voor commercieel gebruik, en de code is open onder de licentie AGPL-3.0. Uw assistent heeft zijn eigen abonnement en zijn eigen limieten.",
    },
    {
      q: "Moet ik kunnen programmeren?",
      a: "Nee. In Claude Desktop opent u één bestand. De andere assistenten hebben één opdracht nodig, die u van deze pagina kopieert.",
    },
    {
      q: "Kan ik de resultaten in een project gebruiken?",
      a: "Zoals bij elk rekenprogramma: nadat u het model hebt gecontroleerd. Open het in Stabileo, loop opleggingen, doorsneden, belastingen en combinaties na en vergelijk de maatgevende resultaten met een handberekening.",
    },
  ],
};

export default body;
