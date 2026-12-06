import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Come si dice nel tuo paese? Le varianti regionali in Stabileo",
  "excerpt": "Il calcestruzzo si chiama hormigón a Buenos Aires e concreto a Lima. Stabileo ora ti permette di scegliere la variante del tuo paese accanto alla lingua e pubblica il glossario che la sostiene, costruito con documenti ufficiali di ogni paese.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo parla undici lingue, ma una lingua non si parla allo stesso modo ovunque. Una tavola di Buenos Aires dice hormigón, platea e columna; una di Lima, concreto, losa de cimentación e columna; una di Madrid, hormigón, losa de cimentación e pilar. Chi progetta a Londra scrive storey e centre, chi progetta a Chicago story e center. Da questa versione puoi scegliere la variante del tuo paese, e il programma chiama le cose come si chiamano lì."
    },
    {
      "k": "img",
      "base": "language-variant-settings",
      "w": 1600,
      "h": 942,
      "alt": "Pannello delle impostazioni di Stabileo: nella sezione Generale, il selettore della lingua mostra Español e, alla sua destra, il selettore della variante è aperto con sette paesi, ognuno con la sua bandiera: Argentina (predefinita), Uruguay, Cile, Perù, Colombia, Messico e Spagna.",
      "caption": "Il selettore della variante si trova a destra della lingua, nelle impostazioni e nella barra superiore. Compare solo per le lingue che hanno varianti.",
      "cutout": true
    },
    {
      "k": "h",
      "t": "Come sceglierla"
    },
    {
      "k": "ul",
      "items": [
        "Apri le impostazioni, sezione Generale. A destra della lingua c’è un secondo selettore con i paesi di quella lingua, ognuno con la sua bandiera. Lo stesso selettore si trova accanto alla lingua nella barra superiore.",
        "Lo spagnolo ha sette varianti: Argentina, che è la predefinita, Uruguay, Cile, Perù, Colombia, Messico e Spagna. L’inglese ne ha cinque: Stati Uniti, la predefinita, Regno Unito, Canada, India e Australia. Il portoghese ne ha due: Brasile, la predefinita, e Portogallo.",
        "Cambia il nome delle cose: hormigón o concreto, platea o losa de cimentación, la grafia britannica o quella americana, ficheiro o arquivo. Numeri, unità, normative e risultati restano uguali.",
        "La scelta viene ricordata per ogni lingua. Se non ne hai mai fatta una, Stabileo parte dal paese che chiede il tuo browser e, se quel paese non è nell’elenco, dalla variante predefinita."
      ]
    },
    {
      "k": "h",
      "t": "Il glossario tra paesi"
    },
    {
      "k": "glossary",
      "t": "Scegli una lingua per vedere, concetto per concetto, il termine che usa ogni paese. Il termine evidenziato è quello che si discosta da ciò che dice la maggioranza; sotto, altri termini in uso.",
      "main": "Differenze principali",
      "secondary": "Differenze secondarie",
      "concept": "Concetto",
      "sources": "Fonti per paese",
      "words": "parole contate",
      "suggest": "Suggerisci un termine del tuo paese",
      "codes": "normativa",
      "site": "documento di cantiere"
    },
    {
      "k": "note",
      "t": "Un trattino indica che i documenti raccolti finora non usano nessuno dei candidati. Non vuol dire che lì il concetto non abbia un nome: sono i punti in cui ci serve aiuto."
    },
    {
      "k": "h",
      "t": "Come l’abbiamo costruito"
    },
    {
      "k": "p",
      "t": "Per ogni paese abbiamo raccolto documenti ufficiali in due livelli: prima le normative di calcolo, i cui termini sono quelli richiesti negli elaborati e nelle relazioni di calcolo; poi capitolati, bandi di gara e prezziari pubblici, dove compare il vocabolario quotidiano del cantiere che le normative non usano. Abbiamo estratto il testo e contato ogni termine candidato per paese, in occorrenze ogni 100.000 parole. Un termine prevale in un paese quando domina le sue fonti ufficiali e nessuna fonte secondaria lo contraddice."
    },
    {
      "k": "table",
      "caption": "Documenti contati finora",
      "head": [
        "Lingua",
        "Paesi",
        "Documenti",
        "Parole"
      ],
      "rows": [
        [
          "Spagnolo",
          "7",
          "31",
          "1.869.528"
        ],
        [
          "Inglese",
          "5",
          "8",
          "388.018"
        ],
        [
          "Portoghese",
          "2",
          "8",
          "155.474"
        ],
        [
          "Francese",
          "3",
          "4",
          "123.225"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Parole che cambiano significato"
    },
    {
      "k": "ul",
      "items": [
        "Zuncho è la staffatura a spirale nel CIRSOC argentino e il cordolo di un muro in muratura in Spagna.",
        "Solera è il cordolo del marciapiede in Cile, il cordolo di muratura in Perù e la platea su terreno in Spagna.",
        "First floor è il piano terra negli Stati Uniti e in Canada, e il piano di sopra nel Regno Unito.",
        "In francese, i documenti di Francia, Senegal e Burkina Faso condividono quasi tutto il vocabolario tecnico, quindi per ora l’applicazione mantiene un solo francese. Le differenze riguardano alcune parole di cantiere, come il blocco di calcestruzzo o la grondaia."
      ]
    },
    {
      "k": "h",
      "t": "Cosa manca, e come aiutare"
    },
    {
      "k": "p",
      "t": "Alcuni paesi sono ancora poco coperti. L’Uruguay non ha una normativa di calcolo ad accesso libero, quindi i suoi termini vengono da documenti di cantiere; il Perù si basa sulle bozze del 2019 delle sue norme; al Messico manca ancora la norma sul calcestruzzo; e non ci sono ancora documenti del Québec né dell’Africa lusofona. I mestieri e gli attrezzi, come il muratore, il capocantiere o il ferraiolo, compaiono appena nei documenti ufficiali."
    },
    {
      "k": "p",
      "t": "Se nel tuo paese si dice in un altro modo, usa il pulsante sotto il glossario. Ogni proposta viene verificata con almeno due fonti indipendenti prima di arrivare nell’applicazione, e il glossario si aggiorna a ogni versione."
    },
    {
      "k": "link",
      "slug": "building-codes-worldwide",
      "t": "Come Stabileo gestisce le normative di ogni paese:"
    }
  ]
};

export default body;
