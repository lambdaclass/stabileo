import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Norme di tutto il mondo, verificate con chi le usa",
  "excerpt": "Perché Stabileo possa calcolare in altri paesi serve la norma di ciascuno. Raccontiamo come le aggiungiamo, come verifichiamo ogni valore e perché vogliamo che la verifica finale la facciano cattedre universitarie e ingegneri di ogni paese.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo genera i carichi ed esegue le verifiche normative con la norma del progetto. Oggi quella norma è il CIRSOC: carichi permanenti e variabili, vento, neve, sisma e temperatura, e il progetto delle membrature con il CIRSOC 201 e il 301. Perché un ingegnere in Messico, in Turchia o in Indonesia possa usarlo allo stesso modo serve la sua norma, ed è su questo che stiamo lavorando."
    },
    {
      "k": "h",
      "t": "La maggior parte delle norme ha una norma madre"
    },
    {
      "k": "p",
      "t": "Prima di scrivere codice abbiamo censito quale norma è in vigore in ogni paese e da dove viene. La maggior parte deriva da poche norme madri: ASCE 7 per i carichi, ACI 318 per il cemento armato, AISC 360 per l’acciaio e gli Eurocodici. Il CIRSOC 201-2025 segue l’ACI 318-19, il CIRSOC 101 e il 102 seguono l’ASCE 7-22 e il CIRSOC 301 segue l’AISC 360."
    },
    {
      "k": "p",
      "t": "Questo dà un ordine al lavoro. Una volta che il motore gestisce la norma madre, ogni norma derivata è soprattutto un profilo di dati: i coefficienti, le tabelle e le procedure che cambiano. Dove una norma tace, il programma completa con la norma madre e indica da dove viene ogni valore."
    },
    {
      "k": "img",
      "base": "blog/codes-lineage",
      "w": 1600,
      "h": 720,
      "alt": "Diagramma con cinque norme madri a sinistra (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990–1998 ed EN 1992-1-1) e, a destra di ciascuna, le norme nazionali che ne derivano con il codice del paese, tra cui i CIRSOC argentini.",
      "caption": "Alcune norme nazionali e la norma madre da cui derivano, in tutto o in parte. Quelle argentine in blu."
    },
    {
      "k": "h",
      "t": "Ogni valore con il suo articolo e tre fonti"
    },
    {
      "k": "p",
      "t": "Ogni coefficiente usato da Stabileo riporta l’articolo da cui proviene ed è confermato da tre fonti, una delle quali è il testo ufficiale o l’atto legale che lo rende vigente. Ogni formula ha un test scritto a partire dal testo, con il numero dell’articolo nel nome. Quando due fonti non coincidono, il valore resta segnato come provvisorio finché la differenza non è risolta."
    },
    {
      "k": "p",
      "t": "Questa revisione ha fatto emergere cose che non ci aspettavamo. Le edizioni 2005 dei CIRSOC 101, 102, 201 e 301 si scaricano gratuitamente dal sito dell’INTI. E diverse norme di altri paesi hanno cambiato edizione negli ultimi due anni, come la norma cilena sul vento (NCh 432:2025) o il codice della Repubblica Dominicana, che dal 2026 segue l’ASCE 7-22."
    },
    {
      "k": "h",
      "t": "A che punto siamo"
    },
    {
      "k": "table",
      "caption": "Le norme di ogni famiglia e il loro stato.",
      "head": [
        "Famiglia",
        "Norme",
        "Stato"
      ],
      "rows": [
        [
          "Argentina",
          "CIRSOC 101, 102, 104, 201 e 301, INPRES-CIRSOC 103",
          "In Stabileo oggi"
        ],
        [
          "Stati Uniti",
          "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
          "In sviluppo"
        ],
        [
          "Europa e Regno Unito",
          "EN 1990, 1991, 1992, 1993 e 1998, con le appendici nazionali del Regno Unito",
          "In sviluppo"
        ],
        [
          "Turchia",
          "TS 500, TS 498, TBDY 2018",
          "In sviluppo"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Abbiamo anche documentato cosa vale nel resto dell’America Latina, in Asia, in Medio Oriente, in Africa, in Canada e in Oceania: quale norma è in vigore, da quale norma madre deriva e cosa manca per implementarla. Le norme in sviluppo entrano in Stabileo man mano che superano gli stessi test del CIRSOC."
    },
    {
      "k": "h",
      "t": "La verifica devono farla altri"
    },
    {
      "k": "p",
      "t": "Che una norma sia implementata correttamente deve confermarlo qualcuno che non l’ha scritta. Per questo abbiamo preparato uno stesso insieme di casi di riferimento per tutte le norme: un piano di uffici, il vento su un edificio basso, la neve su una copertura, un telaio in cemento armato di tre piani sotto sisma, una trave e un pilastro in cemento armato, aste in acciaio e due collegamenti."
    },
    {
      "k": "p",
      "t": "Un caso è verificato quando lo riproducono due collaboratori di organizzazioni diverse. Un coefficiente o un valore di tabella deve coincidere esattamente; per il resto valgono le tolleranze della tabella. Se la differenza è maggiore, ne cerchiamo la causa nel dato, nella formula, nell’esempio o nel testo della norma, invece di allargare la tolleranza."
    },
    {
      "k": "table",
      "caption": "Tolleranze per considerare verificato un caso.",
      "head": [
        "Grandezza",
        "Tolleranza, %"
      ],
      "rows": [
        [
          "Un carico, una sollecitazione o una resistenza",
          "0,5"
        ],
        [
          "Un risultato dell’intera struttura",
          "1"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Cerchiamo soprattutto cattedre universitarie che insegnino la norma del loro paese, perché hanno esempi svolti e studenti che possono ripetere i calcoli. Ma anche studi di ingegneria che la usano ogni giorno e gli enti che la redigono. Ogni collaborazione resta registrata nel test del caso, con l’organizzazione come fonte."
    },
    {
      "k": "p",
      "t": "Se insegni o progetti con una di queste norme e vuoi partecipare, scrivici."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Come controlliamo i risultati del solutore:"
    },
    {
      "k": "link",
      "slug": "verificacion-flexion-cirsoc-201",
      "t": "Un esempio di verifica con il CIRSOC 201:"
    }
  ]
};

export default body;
