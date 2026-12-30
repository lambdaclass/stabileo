import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Nessun vantaggio costante di un modello del mondo JEPA sulla fisica se verificare è economico ed esatto",
  "excerpt": "Abbiamo addestrato un modello del mondo JEPA per aiutare a progettare capriate in acciaio per coperture. Una stima fisica semplice e un solutore veloce hanno dato risultati simili. Che cosa abbiamo provato, che cosa ha funzionato e dove l'apprendimento può ancora aiutare.",
  "blocks": [
    {
      "k": "p",
      "t": "JEPA (joint embedding predictive architecture) addestra una rete a prevedere una rappresentazione interna di ciò che segue, invece di ogni suo dettaglio. Volevamo sapere se un modello addestrato così potesse aiutare un programma a progettare coperture in acciaio più leggere. Nelle nostre prove ha migliorato di poco alcune previsioni, ma non abbiamo trovato un vantaggio costante sulla fisica semplice né sull'apprendimento diretto. Abbiamo archiviato la ricerca, e nulla del suo codice è in Stabileo."
    },
    {
      "k": "img",
      "base": "blog/jepa-design-path",
      "w": 1600,
      "h": 1000,
      "alt": "Grafico a linea dell'acciaio installato, in chilogrammi, dopo ognuna di 16 modifiche a una coppia di capriate di copertura. Parte da 9.031 kg, tocca il massimo di 9.417 kg alla modifica 6 e finisce a 8.847 kg.",
      "caption": "Un percorso di progetto registrato: acciaio installato (kg) dopo ogni modifica. Deve diventare più pesante prima di diventare più leggero. Carichi sintetici."
    },
    {
      "k": "h",
      "t": "La domanda"
    },
    {
      "k": "p",
      "t": "Una ricerca di progetto prova molte piccole modifiche a una struttura: un tubo più spesso, un controvento in meno. Ogni modifica va verificata. Se un modello addestrato sa prevedere il risultato, la ricerca può spendere le sue verifiche sui candidati migliori. Conviene solo se la previsione è migliore di quella che già dà la fisica semplice, o se verificare è costoso."
    },
    {
      "k": "h",
      "t": "Come lo abbiamo provato"
    },
    {
      "k": "ul",
      "items": [
        "Le strutture erano coperture in acciaio sintetiche, formate da coppie di capriate, con carichi generati.",
        "Il modello JEPA ha imparato a correggere una stima fisica. Lo abbiamo confrontato con quella stima da sola e con la stessa correzione addestrata direttamente sull'errore, senza JEPA.",
        "Le coperture di prova sono rimaste fuori dall'addestramento.",
        "Nel confronto su JEPA, il solutore in Rust di Stabileo ha ricalcolato in modo indipendente le scelte finali. Gli altri studi hanno usato verifiche diverse, descritte nei loro rapporti."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
      "label": "Ricerca archiviata",
      "t": "Il codice, i dati e i risultati sono archiviati in un tag e non vengono mantenuti:"
    },
    {
      "k": "h",
      "t": "Le previsioni sono migliorate appena"
    },
    {
      "k": "p",
      "t": "Una falsa approvazione è l'errore pericoloso: la previsione dice che il progetto è verificato e il solutore dice di no. Su 653.280 combinazioni di modifiche, JEPA ha ridotto le false approvazioni da 7.101 a 6.924. La stessa correzione addestrata direttamente le ha ridotte a 6.907. Entrambe hanno anche scartato qualche progetto valido in più."
    },
    {
      "k": "table",
      "caption": "Previsioni sbagliate su 653.280 combinazioni",
      "head": [
        "Previsione",
        "False approvazioni",
        "Falsi rifiuti"
      ],
      "rows": [
        [
          "Solo fisica",
          "7.101",
          "1.743"
        ],
        [
          "Fisica + correzione diretta",
          "6.907",
          "1.779"
        ],
        [
          "Fisica + correzione JEPA",
          "6.924",
          "1.831"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#twelve-decisions-with-known-optima",
      "label": "Studio ibrido",
      "t": "Il confronto completo, con i suoi controlli:"
    },
    {
      "k": "h",
      "t": "Nemmeno ricerche più elaborate hanno aiutato"
    },
    {
      "k": "p",
      "t": "Su 96 coperture nuove, dopo una fase di preparazione comune, ogni ricerca poteva verificare altri 32 candidati per copertura. Due ricerche usavano le stesse previsioni JEPA: una ricerca ad albero (PUCT, del tipo usato da AlphaZero) e una ricerca best-first, che prende sempre il candidato più promettente. L'albero ha vinto 1 volta, pareggiato 75 e perso 20. La ricerca best-first ha risparmiato in media 789,02 kg di acciaio acquistato con le previsioni JEPA, e 789,44 kg con la sola fisica. In una prova precedente con 16 verifiche, JEPA ha risparmiato poco più della fisica, 561,08 kg contro 559,27 kg, ma un controllo addestrato su obiettivi mescolati ha risparmiato altrettanto."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#switching-to-the-tree-when-progress-stalls",
      "label": "Risultati dell'albero e del best-first",
      "t": "Le 96 coperture, metodo per metodo:"
    },
    {
      "k": "p",
      "t": "In un altro studio, su 96 nuove coppie di capriate, la ricerca aggiungeva o toglieva un controvento alla volta, con al massimo tre controventi in più. Quel pianificatore imparava una politica e non usava JEPA. Dopo 48 disposizioni provate, una regola semplice aveva risparmiato in media un po' più acciaio: cominciare dall'estremità con il tubo diagonale più grande. Dopo 24 e 32 disposizioni era avanti il pianificatore addestrato. Abbiamo trovato la regola guardando che cosa faceva la politica appresa."
    },
    {
      "k": "table",
      "caption": "Acciaio installato risparmiato in media per coppia, dopo 48 disposizioni provate",
      "head": [
        "Metodo",
        "Risparmio (kg)"
      ],
      "rows": [
        [
          "Regola semplice",
          "57,95"
        ],
        [
          "Pianificatore addestrato",
          "56,66"
        ],
        [
          "Ricerca ad albero addestrata",
          "48,26"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#what-the-learned-search-contributed",
      "label": "Studio dei controventi",
      "t": "Come si spostano i controventi e quanto è costata ogni ricerca:"
    },
    {
      "k": "h",
      "t": "Che cosa ha funzionato"
    },
    {
      "k": "p",
      "t": "Lasciare che un progetto diventi prima più pesante. In una prova precedente su 160 coppie di capriate, con al massimo due controventi in più, 43 coppie erano migliorabili. In 42 di queste, ogni percorso valido verso un progetto più leggero cominciava aggiungendo acciaio. Vale per le nostre modifiche di un'asta alla volta e per la nostra procedura di dimensionamento."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md",
      "label": "Prima più pesante, poi più leggero",
      "t": "I percorsi e i loro massimi:"
    },
    {
      "k": "p",
      "t": "Una ricerca esatta in un buon ordine. Per un capannone di 30 m abbiamo ordinato 33 disposizioni di controventi per peso e provato prima il sollevamento. La ricerca ha trovato la stessa disposizione più leggera che supera la nostra verifica di instabilità globale che si ottiene provandole tutte, con 6 risoluzioni invece di 66. Il tempo mediano è sceso da 1.356 ms a 97 ms. Non usa reti neurali. Una verifica separata della resistenza delle aste ha poi escluso quella disposizione, quindi una ricerca reale deve includere anche questa verifica."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md",
      "label": "Ricerca dei controventi del capannone",
      "t": "Le disposizioni e i tempi:"
    },
    {
      "k": "p",
      "t": "Comprare insieme l'acciaio di molte coperture. Condividere tubi da 12 m fra 1.000 coperture ha ridotto l'ordine di 239,9 t rispetto a ordini separati, e gruppi di 16 coperture hanno mantenuto il 74% di quel risparmio. Il margine conta. In questa prova, ridimensionare i progetti per il 5% di carico in più ha portato l'ordine condiviso a 10.088,9 t, contro 10.089,6 t degli ordini separati originali. Quasi tutto il risparmio è andato via così."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
      "label": "Studio degli ordini condivisi",
      "t": "Gli ordini per dimensione del gruppo e la prova del 5%:"
    },
    {
      "k": "p",
      "t": "Imparare vicino all'instabilità. In uno studio successivo un'altra rete correggeva un modello fisico più solido. Non è un JEPA. Su coperture vicine all'instabilità ha ridotto le previsioni sbagliate di esito dall'1,388% allo 0,427%. Con 12 verifiche complete per copertura, questo non ha reso i progetti più leggeri in modo misurabile. La nostra analisi successiva suggerisce che siano le verifiche stesse a correggere le previsioni."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#results",
      "label": "Sequenze di modifiche e instabilità",
      "t": "I due risultati, con i loro intervalli:"
    },
    {
      "k": "h",
      "t": "Limiti"
    },
    {
      "k": "ul",
      "items": [
        "La maggior parte delle aste è modellata come incernierata alle estremità, con solo sforzo assiale. Un modello di capannone aveva correnti continui, e uno studio approssimava la cedevolezza dei collegamenti.",
        "L'analisi è lineare. Comprende un fattore di instabilità lineare, ma non la risposta non lineare.",
        "Nessun progetto ha avuto una verifica completa secondo una norma, un progetto dei collegamenti o un'analisi delle fasi di costruzione.",
        "Coperture e carichi sono sintetici. I risultati valgono per questi generatori e questi numeri di verifiche."
      ]
    },
    {
      "k": "note",
      "t": "Questi progetti sono esempi di ricerca. Non usarli per fabbricare o costruire."
    },
    {
      "k": "h",
      "t": "Dove un modello così può aiutare"
    },
    {
      "k": "p",
      "t": "Una verifica statica di queste coperture richiede millisecondi ed è esatta per il modello, quindi una previsione ha poco da far risparmiare. Pensiamo che l'apprendimento abbia più possibilità dove verificare è lento o la struttura reale è incerta. Non abbiamo provato questi casi:"
    },
    {
      "k": "ul",
      "items": [
        "Analisi non lineare e sismica nel tempo, dove ogni calcolo è lento.",
        "Monitoraggio della salute strutturale, dove i sensori danno molti dati e pochi esempi di danno."
      ]
    },
    {
      "k": "p",
      "t": "La ricerca dei controventi e i tagli condivisi potranno tornare come funzioni di Stabileo, rifatte sul motore in Rust con le verifiche di norma. Fino ad allora restano nell'archivio."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Come controlliamo i risultati del solutore:"
    }
  ]
};

export default body;
