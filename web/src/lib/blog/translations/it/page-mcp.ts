import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  title: "Stabileo nel tuo assistente IA",
  metaTitle: "Stabileo MCP: calcolo strutturale in Claude, Codex e Cursor",
  description: "Chiedi a Claude, Codex o Cursor un telaio, una piastra o un capannone. Il motore aperto di Stabileo calcola sul tuo computer e disegna i diagrammi in chat.",
  eyebrow: "Stabileo MCP · beta",
  lead: "Descrivi una struttura come faresti con un collega. Il tuo assistente la modella, il motore di Stabileo la calcola sul tuo computer e i diagrammi tornano nella conversazione. Un link apre lo stesso modello in Stabileo, per continuare a lavorarci.",
  action: {
    label: "Installa",
    to: "install",
  },
  blocks: [
    {
      k: "h",
      t: "Chiedilo così",
    },
    {
      k: "p",
      t: "Quattro domande di tutti i giorni, con i valori che Stabileo dà per ognuna. Ciò che la richiesta non dice, come il tipo di acciaio o i controventi, lo decide il tuo assistente e te lo comunica. I tuoi valori possono cambiare un po’.",
    },
    {
      k: "ask",
      t: "Un capannone in acciaio con 20 m di luce, 30 m di lunghezza e 7 m di altezza: colonne HEB 240, correnti IPE 200 e arcarecci UPN 140. 0,3 kN/m² di permanente e 0,5 kN/m² di variabile in copertura. Combina 1,2D + 1,6L e mostrami gli sforzi normali.",
      answer: "Un modello di 353 aste, con travi reticolari, colonne, arcarecci e controventi, calcolato e disegnato in chat.",
      figures: [
        ["20,7 t", "di acciaio"],
        ["−279,7 kN", "massimo sforzo normale, in un corrente superiore"],
        ["51,7 mm", "massimo spostamento verticale con 1,2D + 1,6L"],
      ],
      shot: {
        base: "mcp-shed",
        w: 1600,
        h: 1371,
        alt: "Diagramma degli sforzi normali del capannone nella vista che Stabileo apre dentro la chat",
      },
    },
    {
      k: "ask",
      t: "Un portale con 6 m di luce e 4 m di altezza, colonne HEB 200 incastrate e traverso IPE 300, 15 kN/m di permanente sul traverso e 10 kN di vento in testa. Per 1,2D + 1,6W un altro programma mi dà reazioni verticali di 58,5 kN e 52 kN, e 36,3 kN·m alla base destra. Sei d’accordo?",
      answer: "Ogni valore riceve il proprio verdetto, con la tolleranza usata per giudicarlo.",
      figures: [
        ["58,5 kN", "concorda: Stabileo dà 58,55 kN"],
        ["36,3 kN·m", "stessa grandezza, segno opposto: da verificare la convenzione dei segni"],
        ["52 kN", "diverge: Stabileo dà 49,4 kN"],
      ],
      shot: {
        base: "mcp-opinion",
        w: 1600,
        h: 1371,
        alt: "Diagramma dei momenti flettenti del portale con 1,2D + 1,6W nella vista che Stabileo apre dentro la chat",
      },
    },
    {
      k: "ask",
      t: "Una trave reticolare a correnti paralleli di 24 m, con correnti HEB 100, che porta 4 kN/m oltre al peso proprio, metà su ogni corrente. Confronta altezze da 1,2 a 2,8 m. Qual è la minore che tiene la freccia sotto L/500?",
      answer: "Calcola le cinque varianti, confronta la freccia e l’acciaio di ognuna e risponde 1,6 m: il limite è 48 mm.",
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
      t: "Una piastra di 6 × 5 m, spessa 16 cm, su travi di 30 × 40 cm, con un’apertura per la scala di 1 × 2 m e 5 kN/m² oltre al peso proprio. Quanto vale la freccia, e che cosa succede al momento accanto all’apertura?",
      answer: "Dimezzando la mesh la freccia non cambia e il momento nell’angolo dell’apertura continua a crescere, come in ogni modello a elementi finiti. Stabileo lo segnala: dimensiona con la media su una striscia e lascia da parte il picco.",
      figures: [
        ["4,8 mm", "di freccia, con mesh di 25 cm e con mesh di 12,5 cm"],
        ["11,4 kN·m/m", "momento in campata, lontano dall’apertura"],
        ["16,6 → 20,0 kN·m/m", "momento nell’angolo, da una mesh all’altra"],
      ],
      shot: {
        base: "mcp-slab",
        w: 1600,
        h: 1371,
        alt: "Mappa a colori del momento flettente nella piastra, con il picco in un angolo dell’apertura",
      },
    },
    {
      k: "h",
      t: "Installalo",
      id: "install",
    },
    {
      k: "p",
      t: "Gratuito durante la beta, uso commerciale compreso. Non servono un account Stabileo né chiavi di IA. Claude Desktop ha già tutto il necessario; gli altri assistenti richiedono Node.js 20 o successivo.",
    },
    {
      k: "install",
      labels: {
        desktop: [
          "Scarica l’estensione.",
          "Apri il file. Se non succede nulla, trascinalo su Impostazioni › Estensioni in Claude Desktop.",
          "Scegli la cartella per i tuoi modelli e conferma.",
        ],
        download: "Scarica per Claude Desktop",
        terminal: "Incolla questo in un terminale:",
        cursor: "Aggiungi a Cursor",
        file: "Oppure aggiungi questo in ~/.cursor/mcp.json:",
        copy: "Copia",
        copied: "Copiato",
        check: "Per verificare che funzioni:",
        other: "Altri assistenti",
        otherText: "Qualsiasi programma che esegue server MCP locali può avviarlo con questo comando:",
      },
    },
    {
      k: "h",
      t: "Che cosa ti dice di ogni valore",
    },
    {
      k: "ul",
      items: [
        "A quale caso o combinazione appartiene e se comprende il peso proprio.",
        "Se il motore ha dimostrato un limite all’errore di quel valore, o perché non ha potuto.",
        "Se l’iterazione è arrivata a convergenza. Un risultato non in equilibrio viene segnalato come tale.",
        "Dove si trova il massimo: l’asta e la posizione lungo di essa, oppure il punto della piastra.",
      ],
    },
    {
      k: "h",
      t: "Che cos’altro fa",
    },
    {
      k: "ul",
      items: [
        "Modi di vibrare, instabilità, P-Delta e spettro di risposta, per il caso o la combinazione che indichi.",
        "Modelli SAP2000, ETABS, STAAD.Pro, SAF e IFC, in entrata e in uscita. Confronta anche un modello SAP2000 o ETABS con i risultati di quel programma.",
        "Una relazione di calcolo in PDF e un file che ripete il calcolo bit per bit su un altro computer con la stessa versione.",
        "Uno script OpenSees, per verificare i risultati con un altro motore.",
      ],
    },
    {
      k: "h",
      t: "Dove va il tuo modello",
    },
    {
      k: "p",
      t: "Il calcolo gira sul tuo computer. Il server non apre alcuna connessione a internet, non invia dati di utilizzo e scrive solo nella cartella che scegli.",
    },
    {
      k: "note",
      t: "Il tuo assistente invece invia la conversazione al suo fornitore: ciò che scrivi, e il modello e i risultati che riceve da Stabileo. Se un progetto è riservato, leggi prima le condizioni di quel fornitore.",
    },
    {
      k: "h",
      t: "Che cosa resta a te",
    },
    {
      k: "p",
      t: "Non verifica aste, collegamenti o fondazioni secondo norma e non genera carichi di vento o sisma. Le verifiche normative sono in Stabileo PRO, sullo stesso modello. Il giudizio ingegneristico e la responsabilità del progetto restano tuoi.",
    },
    {
      k: "ext",
      href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
      label: "Documentazione e codice sorgente",
      t: "Ogni strumento, i suoi limiti e che cosa è stato provato:",
    },
    {
      k: "link",
      slug: "/integrations",
      t: "Per scambiare modelli con altri programmi dall’app:",
    },
  ],
  faqTitle: "Domande frequenti",
  faq: [
    {
      q: "Con quali assistenti funziona?",
      a: "Con quelli che eseguono server MCP locali: Claude Desktop, Claude Code, Codex, Cursor, VS Code e Gemini CLI, tra gli altri. ChatGPT, Claude e Gemini nel browser non possono avviare un programma sul tuo computer, quindi non possono usarlo.",
    },
    {
      q: "Ha un costo?",
      a: "No. È gratuito durante la beta, uso commerciale compreso, e il codice è aperto con licenza AGPL-3.0. Il tuo assistente ha il proprio piano e i propri limiti.",
    },
    {
      q: "Devo saper programmare?",
      a: "No. In Claude Desktop apri un file. Gli altri assistenti richiedono un comando, che copi da questa pagina.",
    },
    {
      q: "Posso usare i risultati in un progetto?",
      a: "Come con qualsiasi programma di calcolo: dopo aver controllato il modello. Aprilo in Stabileo, ripassa vincoli, sezioni, carichi e combinazioni, e confronta i risultati determinanti con un calcolo a mano.",
    },
  ],
};

export default body;
