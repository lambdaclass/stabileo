import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo AI: dalla pianta architettonica al modello strutturale",
  "excerpt": "Un’anteprima dell’assistente con IA in arrivo all’inizio del 2027: gli dai la pianta architettonica in DXF, propone la struttura in cemento armato e tu la rivedi, la modifichi e la calcoli nello stesso programma.",
  "blocks": [
    {
      "k": "p",
      "t": "Modellare un edificio in cemento armato comincia quasi sempre allo stesso modo: caricare la pianta architettonica, decidere dove vanno i pilastri, collegarli con le travi, chiudere i solai, posizionare la scala e l’ascensore, e solo dopo calcolare. È il passaggio che richiede più tempo e meno decisioni di calcolo, ed è quello che chiediamo a Stabileo AI."
    },
    {
      "k": "video",
      "src": "blog/ai-dxf-building",
      "w": 1040,
      "h": 782,
      "alt": "Registrazione dello schermo di Stabileo PRO: si attiva Stabileo AI, si carica la pianta DXF di un edificio residenziale, l’IA propone la struttura in cemento armato sulla pianta, la proposta viene applicata, controllata in sezione per livelli e calcolata, con i momenti dei solai a colori.",
      "caption": "Il percorso completo su un edificio residenziale con piano terra e tre piani. La risposta dell’IA è preparata in anticipo; tutto il resto è l’applicazione."
    },
    {
      "k": "h",
      "t": "Come funziona"
    },
    {
      "k": "ol",
      "items": [
        "Apri Stabileo PRO e attivi Stabileo AI.",
        "Carichi la pianta architettonica in DXF. Diventa una base sotto il modello, letta in metri.",
        "L’IA legge la pianta e propone la struttura: una maglia di pilastri, travi da pilastro a pilastro, un solaio per campo, la scala e l’ascensore.",
        "Rivedi la proposta sulla pianta. La usi così com’è o la modifichi con gli strumenti di sempre.",
        "Calcoli. I risultati escono dallo stesso motore che usa il resto di Stabileo."
      ]
    },
    {
      "k": "p",
      "t": "Insieme al modello, l’IA spiega come ha interpretato la pianta. Nel video, per esempio, la pianta non ha l’ascensore: l’IA ne colloca uno accanto al corridoio comune, lo dice nella risposta e suggerisce di spostarlo se l’architetto prevede un altro punto."
    },
    {
      "k": "table",
      "caption": "Cosa propone l’IA per l’edificio residenziale del video.",
      "head": [
        "Elemento",
        "Quantità"
      ],
      "rows": [
        [
          "Pilastri",
          "40"
        ],
        [
          "Travi",
          "96"
        ],
        [
          "Solai",
          "142"
        ],
        [
          "Muri in muratura",
          "16"
        ],
        [
          "Scale",
          "3"
        ]
      ]
    },
    {
      "k": "h",
      "t": "L’IA propone, il solutore decide"
    },
    {
      "k": "p",
      "t": "L’IA si limita a costruire il modello: non calcola sollecitazioni né verifica sezioni. Quello che propone resta nel modello come pilastri, travi e solai normali, controllabili uno per uno, e il calcolo lo fa lo stesso motore di sempre, quello che confrontiamo con soluzioni pubblicate e migliaia di test automatici. L’ingegnere continua a decidere e a firmare."
    },
    {
      "k": "h",
      "t": "A che punto è"
    },
    {
      "k": "p",
      "t": "Stabileo AI è in sviluppo e arriva all’inizio del 2027 come servizio a pagamento; il calcolo resta gratuito. Lo stiamo provando con piante reali di edifici diversi: residenze, uffici, case e una chiesa."
    },
    {
      "k": "p",
      "t": "Nel video la risposta dell’IA è stata preparata in anticipo per quella stessa pianta, perché la funzione non è ancora pubblicata. Tutto il resto è l’applicazione: il caricamento del DXF, la base, la bozza sulla pianta, la mesh dei solai e il calcolo."
    },
    {
      "k": "p",
      "t": "Oltre al DXF, stiamo provando a costruire la struttura a partire da immagini delle piante e da una conversazione. Se vuoi provarlo prima che esca, scrivici."
    },
    {
      "k": "link",
      "slug": "jaie-2026-talk",
      "t": "L’idea alla base, presentata alle Giornate argentine di ingegneria strutturale:"
    },
    {
      "k": "link",
      "slug": "the-determinism-boundary",
      "t": "Perché un agente di IA non deve calcolare, con un caso svolto:"
    }
  ]
};

export default body;
