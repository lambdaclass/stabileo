import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "I 19 articoli di ricerca di Stabileo, spiegati uno per uno",
  "excerpt": "Abbiamo pubblicato 19 articoli di meccanica strutturale: oltre 500 pagine, verificate con dimostrazioni in Lean 4, su 149 terremoti registrati e, in un caso, con il motore di Stabileo. Ecco ciascuno in poche parole, con il link all’articolo completo.",
  "blocks": [
    {
      "k": "p",
      "t": "Il 5 dicembre abbiamo pubblicato i 19 articoli che Federico Carrone, Bautista Chesta e Diego Kingston, della Facoltà di Ingegneria dell’Università di Buenos Aires e di Stabileo, stavano scrivendo. Sono ad accesso aperto con licenza CC BY 4.0, e ciascuno ha il proprio record su Zenodo con il PDF, il codice e i dati per riprodurlo. In questo articolo li presentiamo uno per uno, in poche parole, perché ognuno trovi quello che gli interessa."
    },
    {
      "k": "img",
      "base": "blog/research-papers-one-by-one",
      "w": 1600,
      "h": 720,
      "alt": "Diciannove schede numerate da 01 a 19 su due file, ciascuna con la figura principale del suo articolo; la 04 è evidenziata in rosso.",
      "caption": "I 19 articoli, ciascuno con la sua figura principale. Il 04 è quello che ha girato sul solutore di Stabileo."
    },
    {
      "k": "h",
      "t": "Quanto sono grandi"
    },
    {
      "k": "p",
      "t": "Insieme i 19 arrivano a 441 pagine di manoscritto e 79 di supplementi. Il più lungo, sul collasso dei telai sotto scuotimento casuale, ha 88 pagine; i più brevi, 6. Ciascuno parte da una domanda concreta dell’ingegneria strutturale e la porta fino a una risposta che si può dimostrare e ricalcolare."
    },
    {
      "k": "h",
      "t": "Come li abbiamo verificati"
    },
    {
      "k": "p",
      "t": "Verifica matematica. 15 dei 19 hanno una propria libreria in Lean 4. Lean è un linguaggio in cui il computer controlla ogni passo di una dimostrazione. In tutto sono 18 librerie con più di 62.000 righe, e nessuna lascia un passo senza dimostrazione (zero sorry). Ciò che non è formalizzato è dimostrato a mano nel manoscritto, e ogni articolo dice quale parte è quale."
    },
    {
      "k": "p",
      "t": "Verifica numerica. I risultati vengono ricalcolati con script indipendenti, in vari casi con aritmetica a intervalli fino a 80 cifre. La maggior parte degli studi sismici usa 149 accelerogrammi registrati da 21 terremoti avvenuti tra il 1999 e il 2023. Gli articoli 04 e 19 sono inoltre confrontati con OpenSees, un programma di analisi sismica indipendente e molto usato nella ricerca."
    },
    {
      "k": "p",
      "t": "Con il motore di Stabileo. L’articolo 04 ha eseguito 99.028 analisi dinamiche non lineari sul solutore di Stabileo. Quel solutore ha coinciso con OpenSees in 47 casi di controllo su 48, e l’unica differenza si è rivelata un errore di OpenSees stesso, che abbiamo segnalato. Il solutore fa ormai parte del motore di Stabileo."
    },
    {
      "k": "table",
      "caption": "I 19 articoli in numeri.",
      "head": [
        "Voce",
        "Quantità"
      ],
      "rows": [
        [
          "Articoli",
          "19"
        ],
        [
          "Pagine di manoscritto",
          "441"
        ],
        [
          "Pagine di supplementi",
          "79"
        ],
        [
          "Librerie Lean 4",
          "18"
        ],
        [
          "Accelerogrammi registrati",
          "149"
        ],
        [
          "Terremoti da cui provengono",
          "21"
        ],
        [
          "Analisi non lineari sul solutore di Stabileo (articolo 04)",
          "99.028"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Sono preprint: non sono ancora passati per la revisione tra pari di una rivista. Ogni articolo indica la rivista a cui è destinato."
    },
    {
      "k": "h",
      "t": "I 19, uno per uno"
    },
    {
      "k": "p",
      "t": "Ciascuno in poche parole. Il link porta alla sua pagina su stabileo.com, con la spiegazione completa, la figura principale e il PDF dell’articolo; 14 hanno anche un simulatore per provare il risultato nel browser."
    },
    {
      "k": "h",
      "t": "Sisma e collasso dei telai"
    },
    {
      "k": "research",
      "paper": "01",
      "label": "Il primo snervamento fissa l’orologio del collasso",
      "t": "Un telaio con molto carico gravitazionale ha meno riserva di quella che attribuiamo alla duttilità: sotto uno scuotimento debole e lungo, il collasso arriva sulla stessa scala di tempo del primo snervamento."
    },
    {
      "k": "research",
      "paper": "03",
      "label": "Una base perfettamente rigida non è una semplificazione sicura sotto sisma",
      "t": "Supporre perfettamente rigida la base di un telaio non è sempre a favore di sicurezza: cambia l’energia necessaria al collasso e può persino invertire il meccanismo previsto."
    },
    {
      "k": "research",
      "paper": "04",
      "label": "Come evitare che i telai in acciaio collassino in alto",
      "t": "I telai in acciaio progettati con la distribuzione di forze dell’ASCE 7-22 tendono a collassare ai piani alti. Ridistribuendo il taglio con un inviluppo in forma chiusa, i collassi nella metà superiore scendono dal 73,2% al 3,4%, con l’1,3% di acciaio in meno."
    },
    {
      "k": "research",
      "paper": "05",
      "label": "Quando la linearizzazione equivalente sbaglia l’energia sismica, e in che verso",
      "t": "Sostituire uno smorzatore non lineare con uno lineare equivalente, come si fa di solito, sbaglia di un fattore esatto: a favore di sicurezza per l’attrito, a sfavore per gli smorzatori superlineari."
    },
    {
      "k": "research",
      "paper": "09",
      "label": "Un tetto dimostrabile al rischio di collasso sopra la barriera di energia",
      "t": "Sotto una certa energia sismica una struttura non può collassare. Sopra, l’articolo limita il rischio di collasso e mostra che le curve di fragilità usuali lo collocano male."
    },
    {
      "k": "h",
      "t": "Edifici vicini e torsione"
    },
    {
      "k": "research",
      "paper": "17",
      "label": "Quanto possono allontanarsi due edifici sotto uno stesso spettro di progetto",
      "t": "Calcola esattamente quanto possono allontanarsi due edifici vicini scossi dallo stesso terreno, e dove la regola SRSS dell’ASCE 7-22 e dell’Eurocodice 8 per il giunto sismico non basta."
    },
    {
      "k": "research",
      "paper": "19",
      "label": "Perché edifici con lo stesso periodo possono comunque urtarsi",
      "t": "Due edifici uguali, uno accanto all’altro, si muovono insieme. Ma se uno si snerva e l’altro no, nel caso studiato la loro distanza supera la regola SRSS in più della metà di 149 terremoti registrati."
    },
    {
      "k": "research",
      "paper": "18",
      "label": "Scuotimento in due direzioni e torsione in pianta: una prima bozza di lavoro",
      "t": "Limita l’energia sismica necessaria a far collassare edifici che si snervano in due direzioni insieme o ruotano in pianta. È una prima bozza, che non è ancora passata per la nostra revisione interna."
    },
    {
      "k": "h",
      "t": "Isolamento sismico e blocchi oscillanti"
    },
    {
      "k": "research",
      "paper": "06",
      "label": "Quando oscillare avanti e indietro batte una spinta sola",
      "t": "Cerca il moto del suolo che ribalta con meno energia un blocco che oscilla sulla sua base. Se ogni impatto gli toglie almeno metà della velocità basta una spinta sola; altrimenti le oscillazioni ripetute lo ribaltano con molto meno."
    },
    {
      "k": "research",
      "paper": "07",
      "label": "Il fattore due che lo smorzamento equivalente non vede",
      "t": "Per un isolatore a pendolo ad attrito, la stima usuale con smorzamento equivalente dà circa la metà dell’energia sismica davvero necessaria a portarlo al suo spostamento limite."
    },
    {
      "k": "research",
      "paper": "16",
      "label": "Quanto costa a un isolatore vedere tardi il terremoto",
      "t": "Un isolatore sismico attivo che non può anticipare il terremoto deve frenare molto più forte, e con un ritardo, anche breve, compare una larghezza di giunto sotto la quale l’urto contro il muro è inevitabile."
    },
    {
      "k": "h",
      "t": "Plasticità, attrito e terreni"
    },
    {
      "k": "research",
      "paper": "02",
      "label": "Conta rendere rigida un’asta prima o dopo aver cercato il suo scuotimento peggiore?",
      "t": "Si chiede se conti idealizzare un’asta come rigido-plastica prima o dopo aver cercato lo scuotimento che la danneggia di più. Dimostra quando i due coincidono e trova un meccanismo che li separa."
    },
    {
      "k": "research",
      "paper": "10",
      "label": "Quando più attrito fa crollare un limite sicuro",
      "t": "Nelle pile in pietra a secco, un metodo usuale dà un carico di collasso sicuro che cala quando l’attrito aumenta, cosa fisicamente impossibile. L’articolo ne trova la causa e la corregge con certificati esatti."
    },
    {
      "k": "research",
      "paper": "11",
      "label": "Quando una scorciatoia fidata per i terreni diventa insicura",
      "t": "La riduzione di Davis (1968), molto usata per verificare terreni e rocce, è ritenuta a favore di sicurezza. Su un pendio a due blocchi può sovrastimare il carico di collasso del 16,24%."
    },
    {
      "k": "h",
      "t": "Elementi finiti, travature reticolari e cavi"
    },
    {
      "k": "research",
      "paper": "08",
      "label": "Un limite d’errore agli elementi finiti che non chiede di fidarsi del solutore",
      "t": "Garantisce il limite d’errore di un modello a elementi finiti 3D senza dover fidarsi del programma che lo ha risolto: un verificatore dimostrato in Lean accetta o rifiuta il risultato."
    },
    {
      "k": "research",
      "paper": "12",
      "label": "La travatura più leggera quando le aste possono instabilizzarsi, con certificato",
      "t": "Quando le aste possono instabilizzarsi, la classica travatura di Michell non è più la più leggera. L’articolo trova l’ottimo e lo certifica con un verificatore dimostrato in Lean."
    },
    {
      "k": "research",
      "paper": "13",
      "label": "Dimostrare esattamente che una tensegrità è stabile, e limitare il rimbalzo dei cavi",
      "t": "Una tensegrità resta rigida solo grazie alla pretensione dei suoi cavi, e un errore di arrotondamento può dichiararla stabile quando non lo è. L’articolo lo verifica in aritmetica esatta e limita il rimbalzo quando un cavo si allenta."
    },
    {
      "k": "h",
      "t": "Instabilità e monitoraggio"
    },
    {
      "k": "research",
      "paper": "14",
      "label": "Dove si instabilizza una trave su appoggi sparsi",
      "t": "Una trave lunga su appoggi con vuoti casuali si instabilizza nel vuoto più lungo, una volta corretto ciascuno per la rigidezza dei vicini. Guardare solo il vuoto più lungo non corretto può portare nel posto sbagliato."
    },
    {
      "k": "research",
      "paper": "15",
      "label": "Cosa possono dimostrare le prove di vibrazione sulla resistenza di un edificio",
      "t": "Misurare tutte le frequenze di un edificio non basta per sapere quanto carico regge prima del collasso. L’articolo dimostra quali misure di vibrazione lo certificano, e quanti sensori servono, e dove."
    },
    {
      "k": "h",
      "t": "Dove si trova tutto"
    },
    {
      "k": "p",
      "t": "Nella sezione ricerca di Stabileo ci sono tutti e 19, con i loro DOI e un filtro per linea di lavoro. L’archivio completo, con le librerie Lean e gli script di verifica, è su Zenodo e nel repository di Stabileo. Alcuni risultati arriveranno nel programma come nuove verifiche per chi progetta."
    },
    {
      "k": "research",
      "label": "Ricerca originale di Stabileo",
      "t": "I 19 articoli, nella sezione ricerca:"
    },
    {
      "k": "link",
      "slug": "nineteen-papers-verified-structural-engineering",
      "t": "I risultati in dettaglio, con le figure degli articoli:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "I sorgenti, le dimostrazioni in Lean e i verificatori:"
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Come riproduciamo articoli pubblicati nella sezione ricerca:"
    }
  ]
};

export default body;
