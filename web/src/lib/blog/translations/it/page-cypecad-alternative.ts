import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Un’alternativa gratuita e open source a CYPECAD, dalla pianta alle tavole di armatura",
  "description": "Un edificio in cemento armato completo in Stabileo: pianta architettonica, carichi da norma, risultati, armature automatiche e tavole in DXF e PDF.",
  "eyebrow": "Alternativa a CYPECAD",
  "lead": "Stabileo è un programma di analisi strutturale gratuito e open source (AGPL-3.0) che gira nel browser. Per mostrare come si lavora, abbiamo svolto un edificio in cemento armato dall’inizio alla fine: dalla pianta architettonica in DXF a 27 tavole strutturali e di armatura, con i carichi da norma, i risultati controllati a mano e il progetto automatico delle armature. Le schermate e i numeri sono di quell’edificio, compreso ciò che non è risultato verificato. Il progetto del calcestruzzo è ancora in prova, e alla fine diciamo in quali casi CYPECAD resta la scelta migliore.",
  "blocks": [
    {
      "k": "h",
      "t": "L’edificio"
    },
    {
      "k": "p",
      "t": "Quattro piani di 15 × 9 m a Buenos Aires, con negozi al piano terra e tre piani di appartamenti: 540 m² in tutto. La pianta architettonica l’abbiamo disegnata noi, con muri, porte, finestre e scala. Abbiamo usato le norme argentine CIRSOC, calcestruzzo H-30 e acciaio ADN 420, senza azione sismica."
    },
    {
      "k": "img",
      "base": "blog/building-rebar",
      "w": 1600,
      "h": 1237,
      "alt": "Vista 3D delle armature di un edificio di quattro piani: reti dei solai, travi e pilastri con le loro staffe, dodici plinti e le scale in magenta",
      "caption": "Le 9.522 barre dell’edificio nella vista 3D. In magenta quelle delle scale: non sono verificate, e l’app le distingue dalle altre."
    },
    {
      "k": "table",
      "text": true,
      "caption": "La struttura dell’esempio.",
      "head": [
        "Elemento",
        "Numero e dimensioni"
      ],
      "rows": [
        [
          "Maglia",
          "6 + 3 + 6 m per 5 + 4 m, con 3,00 m tra i livelli"
        ],
        [
          "Pilastri",
          "12 da 30 × 30 cm, dal plinto alla copertura"
        ],
        [
          "Travi",
          "28 da 20 × 50 cm, sette per livello"
        ],
        [
          "Solai",
          "21 campi pieni, spessi 15 cm"
        ],
        [
          "Scale",
          "Tre a U, una per piano, con gradini di 16,7 × 30 cm"
        ]
      ]
    },
    {
      "k": "h",
      "t": "1. Dalla pianta architettonica alla struttura"
    },
    {
      "k": "p",
      "t": "In Modellatori › Edificio si procede per passi: piani, pilastri e pareti, travi, solai, scale e carichi. Il primo chiede i livelli e la pianta, in DXF o DWG. Il nostro file conteneva due piante affiancate. L’app le ha separate, e noi ne abbiamo assegnata una al piano terra e l’altra ai tre piani superiori, con la stessa origine. Restano sullo sfondo, in scala, e ci si disegna sopra."
    },
    {
      "k": "p",
      "t": "Con i muri in vista, abbiamo messo i pilastri agli incroci e le travi sugli assi. Un pilastro si disegna una volta sola e sale fino al livello scelto, e ciò che si disegna al Floor 1 si ripete nei piani segnati come uguali. La scala si calcola a parte: mostra la sezione mentre la si definisce, controlla la proporzione dei gradini e passa le sue reazioni alle travi."
    },
    {
      "k": "img",
      "base": "blog/building-columns-en",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO con la pianta architettonica sullo sfondo e dodici pilastri 30 per 30 disegnati agli incroci dei muri, accanto al pannello Edificio",
      "caption": "I dodici pilastri sulla pianta del piano terra. A destra, i passi e l’elenco di ciò che è stato disegnato."
    },
    {
      "k": "p",
      "t": "Lo stesso percorso accetta solai a travetti, nervati, alveolari, misti e post-tesi, pareti, e pilastri in acciaio o in legno. Tutto ciò che si disegna in pianta appare nello stesso momento nel modello 3D."
    },
    {
      "k": "img",
      "base": "blog/building-model-en",
      "w": 1600,
      "h": 1152,
      "alt": "Modello 3D dell’edificio con pilastri, travi, solai e scale, gli assi numerati e i livelli dal piano terra alla copertura",
      "caption": "Il modello finito, con gli assi e i livelli dell’edificio."
    },
    {
      "k": "link",
      "slug": "stabileo-ai-from-dxf",
      "t": "Stabileo AI può anche proporre la struttura a partire dalla pianta:"
    },
    {
      "k": "h",
      "t": "2. I carichi, secondo la norma"
    },
    {
      "k": "p",
      "t": "In Carichi si sceglie la norma e si completa ciò che è proprio dell’opera. Abbiamo inserito massetto di 8 cm, piastrelle e controsoffitto (1,77 kN/m²), 2,00 kN/m² di carico variabile per abitazioni più 0,75 per tramezzi leggeri, e vento con V = 45 m/s ed esposizione B. I muri entrano come carichi lineari sulle travi: 6,5 kN/m nei piani e 1,5 kN/m per il parapetto della copertura."
    },
    {
      "k": "p",
      "t": "Prima di toccare il modello, l’app mostra il prima e il dopo. Qui genera 164 combinazioni, 98 di resistenza e 66 di esercizio, con 32 casi di vento che coprono direzioni, pressione interna e torsione. Elenca anche le ipotesi adottate, ciò che la generazione non copre e il calcolo di ogni valore con il suo articolo. I carichi inseriti a mano si conservano."
    },
    {
      "k": "img",
      "base": "blog/building-loads-en",
      "w": 1600,
      "h": 1199,
      "alt": "Finestra di generazione automatica dei carichi da norma con la tabella prima e dopo, i casi da controllare, le ipotesi e ciò che non è coperto",
      "caption": "Il piano dei carichi prima di applicarlo. Avverte che si somma a casi che hanno già carichi. In questo modello è ciò che vogliamo, perché muri e scale c’erano già."
    },
    {
      "k": "p",
      "t": "Il generatore lavora con le norme CIRSOC, gli Eurocodici con e senza gli annessi britannici, ASCE 7 e le norme di Brasile, Messico, Colombia, Perù, Cile, Ecuador, Bolivia, India, Turchia, Pakistan, Bangladesh, Vietnam e Indonesia."
    },
    {
      "k": "link",
      "slug": "/coverage",
      "t": "Lo stato di ogni norma, paese per paese:"
    },
    {
      "k": "h",
      "t": "3. I risultati, contro un calcolo a mano"
    },
    {
      "k": "p",
      "t": "L’analisi è tridimensionale: i solai sono discretizzati come piastre e ogni piano lavora come diaframma rigido. La prima cosa che controlliamo è l’equilibrio. Abbiamo sommato a mano il peso dell’edificio e lo abbiamo confrontato con le reazioni dei dodici plinti."
    },
    {
      "k": "table",
      "caption": "I carichi verticali, sommati a mano, in kN. Le reazioni del programma danno lo stesso: 5.474,41 kN di permanenti e 1.534,40 kN di variabili.",
      "head": [
        "Carico",
        "Calcolo",
        "Totale"
      ],
      "rows": [
        [
          "Solai",
          "504 m² × 0,15 m × 25 kN/m³",
          "1.890,00"
        ],
        [
          "Massetto, piastrelle e controsoffitto",
          "540 m² × 1,77 kN/m², sui quattro livelli",
          "955,80"
        ],
        [
          "Travi",
          "324 m × 0,20 m × 0,50 m × 25 kN/m³",
          "810,00"
        ],
        [
          "Pilastri",
          "144 m × 0,30 m × 0,30 m × 25 kN/m³",
          "324,00"
        ],
        [
          "Muri e parapetto",
          "198 m × 6,5 kN/m + 48 m × 1,5 kN/m",
          "1.359,00"
        ],
        [
          "Scale",
          "Reazioni delle rampe sulle travi",
          "135,61"
        ],
        [
          "Totale permanenti",
          "",
          "5.474,41"
        ],
        [
          "Carico variabile",
          "540 m² × 2,75 kN/m² + 49,40 kN dalle scale",
          "1.534,40"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Due semplificazioni restano a favore di sicurezza: il vano scala porta il carico di un solaio oltre alla scala, e la copertura porta il carico variabile di un piano di abitazioni."
    },
    {
      "k": "p",
      "t": "Poi abbiamo guardato gli spostamenti: 4,7 mm di spostamento laterale con vento, su 12 m di altezza, e 8,1 mm di abbassamento massimo dei solai con 1,2 D + 1,6 L. Sono valori elastici, con sezioni non fessurate. Ogni caso, ogni combinazione e l’inviluppo si vedono in 3D e in tabelle, e si esportano in Excel."
    },
    {
      "k": "img",
      "base": "blog/building-moments-en",
      "w": 1600,
      "h": 1152,
      "alt": "Modello 3D discretizzato con i diagrammi dei momenti flettenti di travi e pilastri per la combinazione 1,2 D più 1,6 L",
      "caption": "Momenti flettenti con 1,2 D + 1,6 L, sul modello discretizzato."
    },
    {
      "k": "p",
      "t": "La mesh dei solai è di 1 m. Abbiamo ripetuto analisi e progetto con 0,5 m: pilastri e plinti hanno avuto la stessa armatura, e in travi e solai le differenze sono state di una barra o di un passo di interasse. Con le due mesh risultano verificati gli stessi elementi."
    },
    {
      "k": "h",
      "t": "4. Le armature di tutto l’edificio"
    },
    {
      "k": "p",
      "t": "Schede calcestruzzo prende le 98 combinazioni di resistenza e propone l’armatura di travi, pilastri, solai, plinti e scale con la norma scelta, qui CIRSOC 201-2025. Ogni riga mostra le barre, le staffe, il rapporto tra sollecitazione e resistenza e la verifica che governa. La proposta entra nel progetto solo quando la adotti."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Ciò che l’app ha proposto per questo edificio.",
      "head": [
        "Elementi",
        "Verificati",
        "Armatura"
      ],
      "rows": [
        [
          "Travi",
          "28 su 28",
          "Barre correnti Ø10 e Ø12, rinforzi agli appoggi e in campata, staffe Ø8 ogni 12,5–22,5 cm"
        ],
        [
          "Pilastri",
          "48 su 48",
          "8 Ø12, rapporto geometrico 1,00 %, staffe Ø6 ogni 17,5 cm"
        ],
        [
          "Solai",
          "21 su 21",
          "Ø8 ogni 15–17,5 cm"
        ],
        [
          "Plinti",
          "12 su 12",
          "Ø16 ogni 20 cm, in plinti da 175 × 175 × 35 a 280 × 280 × 45 cm"
        ],
        [
          "Rampe di scala",
          "0 su 6",
          "Ø8 ogni 10 cm, ma mancano 5,7 cm di spessore"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Accanto alla scheda si aprono fino a tre viste dello stesso edificio: la pianta, le armature e la freccia dei solai, i plinti, un telaio lungo un asse o le barre in 3D. Un clic su un elemento nella vista apre la sua riga."
    },
    {
      "k": "img",
      "base": "blog/building-beams-en",
      "w": 1600,
      "h": 905,
      "alt": "Scheda delle travi con le 28 travi dell’edificio, le loro barre, staffe, rapporto e stato verificato, accanto al telaio dell’asse 2 con i diagrammi dei momenti dei suoi quattro livelli",
      "caption": "La scheda delle travi e, accanto, il telaio dell’asse 2 con i suoi momenti. In basso il contatore ricorda che restano sei rampe di scala da risolvere."
    },
    {
      "k": "p",
      "t": "Ogni elemento si apre e si modifica: barre correnti, rinforzi per appoggio e per campata, staffe per zona. A ogni modifica la scheda ridisegna l’esploso delle barre e rifà le verifiche, con l’articolo e il calcolo passo per passo. Una linea di lettura percorre la trave e dà i valori in ogni punto: in V5, a 2,00 m dal pilastro C10, il momento è di 42,5 kN·m e la resistenza di 57,4 kN·m. Se nessuna armatura basta, l’app suggerisce una sezione o un calcestruzzo che sia verificato."
    },
    {
      "k": "img",
      "base": "blog/building-beam-detail-en",
      "w": 1600,
      "h": 1083,
      "alt": "Dettaglio della trave V5: prospetto con le barre da A a E e le staffe, i diagrammi di momento e taglio con i valori rispetto alla resistenza, e la lettura a x = 2,00 m",
      "caption": "La trave V5. In alto, le barre con posizione e lunghezza. In basso, momenti e tagli a colori, la resistenza tratteggiata e la lettura a 2,00 m."
    },
    {
      "k": "p",
      "t": "Nei pilastri ogni combinazione è un punto nel diagramma di interazione, in due piani e in 3D. Al piano terra C6 arriva al 42 % della sua resistenza nella più gravosa, e l’app segnala che con quelle sollecitazioni basterebbe una sezione di 25 × 25 cm."
    },
    {
      "k": "img",
      "base": "blog/building-column-en",
      "w": 1600,
      "h": 862,
      "alt": "Scheda del pilastro C6 con i diagrammi di interazione N–Mx, N–My e Mx–My, la superficie in 3D, la sezione alla sua resistenza e, accanto, la gabbia di armatura",
      "caption": "Il pilastro C6 al piano terra: le combinazioni dentro il diagramma di interazione, la sezione alla sua resistenza e, accanto, le sue barre."
    },
    {
      "k": "p",
      "t": "Nei solai una vista mostra tutte le barre in pianta e un’altra lo sfruttamento. Al primo livello il punto più sollecitato è l’appoggio sulla trave V2, al 94 %."
    },
    {
      "k": "img",
      "base": "blog/building-slab-plan-en",
      "w": 1600,
      "h": 1043,
      "alt": "Pianta dei solai del primo livello con le barre inferiori e superiori disegnate, ognuna con posizione, diametro, passo e lunghezza",
      "caption": "I solai del primo livello: barre inferiori e superiori, con posizione, passo e lunghezza."
    },
    {
      "k": "p",
      "t": "Unifica riunisce le armature simili e riprogetta tutta la struttura per verificarle. Con un costo in più ammesso del 10 %, qui le armature diverse scenderebbero da 19 a 11 e le posizioni delle barre da 133 a 111, con il 2,3 % di acciaio in più. Per questo esempio abbiamo tenuto la proposta originale."
    },
    {
      "k": "p",
      "t": "Le scale restano al progettista. La scheda disegna ognuna per intero e la verifica con una luce di 3,70 m, fino al bordo del pianerottolo. A flessione basta Ø8 ogni 10 cm, ma le rampe sono spesse 15 cm e il minimo senza calcolare la freccia è di 20,7 cm. Si può aumentare lo spessore, aggiungere una trave di pianerottolo o giustificare i 15 cm con un calcolo della freccia. Nel frattempo l’app le conta in fondo a ogni scheda, le colora di magenta nel 3D e le lascia fuori dalle tavole."
    },
    {
      "k": "img",
      "base": "blog/building-stair-en",
      "w": 1600,
      "h": 1125,
      "alt": "Sezione della scala del piano terra: prima rampa di nove gradini con pianerottolo, appoggi, quote e barre Ø8 numerate, e la seconda rampa in grigio",
      "caption": "La scala del piano terra: la prima rampa con pianerottolo, appoggi e barre, e la seconda in grigio."
    },
    {
      "k": "p",
      "t": "Per le fondazioni l’app confronta cinque soluzioni con la stessa pressione ammissibile. Abbiamo inserito 150 kPa, un valore ipotizzato: quello vero viene dalla relazione geotecnica. I dodici plinti isolati sono verificati con 21,6 m³ di calcestruzzo, e le fondazioni continue con 47,5 m³. La platea e i pali, con i dati predefiniti, hanno elementi non verificati."
    },
    {
      "k": "img",
      "base": "blog/building-footings-en",
      "w": 1600,
      "h": 939,
      "alt": "Scheda dei plinti con la pressione ammissibile del terreno, il confronto di cinque soluzioni di fondazione e, accanto, la pianta con le reti dei dodici plinti",
      "caption": "Le cinque fondazioni affiancate, e le armature dei dodici plinti in pianta. Quella che si adotta passa al 3D, alla distinta di piegatura e alle tavole."
    },
    {
      "k": "p",
      "t": "Oltre a CIRSOC 201 ci sono norme per il calcestruzzo di Stati Uniti, Unione europea, Regno Unito, Spagna, Italia, Brasile, Messico, Colombia, Cile, Perù, India, Turchia, Bangladesh e Indonesia. CIRSOC 201 e l’indiana IS 456 sono state confrontate con esempi svolti pubblicati. Le altre hanno i loro test e aspettano ancora quel passo."
    },
    {
      "k": "h",
      "t": "5. Le tavole strutturali e di armatura"
    },
    {
      "k": "p",
      "t": "Disegni compone le tavole in A3, A1 o A0, con i livelli e i tipi di elemento che scegli, e le scarica in uno zip: un DXF per tavola e un PDF con tutte. Ciò che si ripete si disegna una volta sola, con la sua quantità: i 48 tratti di pilastro stanno in quattro disegni e i dodici plinti in sei. Da questo edificio sono uscite 27 tavole A1: 19 di travi e piante strutturali, tre di pilastri, tre di solai e due di plinti."
    },
    {
      "k": "p",
      "t": "La prima tavola riporta i materiali, i copriferri e le lunghezze di ancoraggio e sovrapposizione. Nelle piante strutturali l’armatura è scritta lungo ogni trave, e la pianta delle fondazioni dà le misure e la quota di ogni plinto."
    },
    {
      "k": "img",
      "base": "blog/building-plan-sheet-en",
      "w": 1600,
      "h": 1125,
      "alt": "Tavola esportata: pianta strutturale del Floor 1 con gli assi, le quote e l’armatura scritta lungo ogni trave",
      "caption": "Pianta strutturale del Floor 1. Particolare della tavola E-01, in scala 1:50."
    },
    {
      "k": "img",
      "base": "blog/building-foundation-sheet-en",
      "w": 1600,
      "h": 1160,
      "alt": "Tavola esportata: pianta delle fondazioni con gli assi e i dodici plinti, ognuno con misure, quota e distanze dall’asse",
      "caption": "Pianta delle fondazioni, quotata dagli assi. Particolare della tavola E-26, in scala 1:50."
    },
    {
      "k": "p",
      "t": "Le tavole delle travi riportano prospetto, esploso delle barre, sezioni e distinta dei ferri."
    },
    {
      "k": "img",
      "base": "blog/building-beam-sheet-en",
      "w": 1600,
      "h": 919,
      "alt": "Tavola esportata: prospetto della trave V5 con le sue staffe e l’esploso quotato delle barre da A a E",
      "caption": "Prospetto ed esploso delle barre della trave V5. Particolare della tavola E-05, in scala 1:20."
    },
    {
      "k": "img",
      "base": "blog/building-bar-schedule-en",
      "w": 1600,
      "h": 778,
      "alt": "Tavola esportata: distinta dei ferri della trave V5 con posizione, diametro, schizzo, quantità, lunghezze e peso",
      "caption": "La distinta dei ferri della stessa trave: 97,9 kg di acciaio."
    },
    {
      "k": "p",
      "t": "Ciò che non è verificato resta fuori. All’esportazione l’app ha elencato le sei rampe di scala e non le ha disegnate. Finché il modulo è in prova, ogni tavola porta questo avviso accanto al cartiglio."
    },
    {
      "k": "p",
      "t": "La distinta di piegatura riunisce tutto l’edificio: 11.007 kg di acciaio in 9.337 barre, senza le scale, circa 20 kg per metro quadrato. Con uno sfrido del 10 %, l’ordine è di 12.108 kg. Si esporta in CSV e in BVBS, il formato letto dalle macchine piegatrici."
    },
    {
      "k": "h",
      "t": "Provalo su un edificio simile"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=pro-rc-four-storey",
      "label": "Apri l’edificio in Stabileo PRO",
      "t": "La libreria di Stabileo PRO contiene un altro edificio in cemento armato di quattro piani, con i carichi già generati. Aprilo, premi Calcola e prosegui in Schede calcestruzzo:"
    },
    {
      "k": "h",
      "t": "Quando CYPECAD resta la scelta migliore"
    },
    {
      "k": "ul",
      "items": [
        "Se userai i risultati senza altri controlli. Una revisione interna ha trovato errori nella generazione automatica dei carichi e nel progetto del calcestruzzo, e le correzioni sono in corso. L’app lo segnala e chiede di verificarli in modo indipendente.",
        "Se ti serve un programma con decenni di uso alle spalle, o rivisto da un ingegnere abilitato indipendente. Quella revisione non è ancora stata fatta.",
        "Se devi sapere quanto si somigliano i risultati dei due programmi. Non abbiamo calcolato questo edificio in CYPECAD.",
        "Se il tuo studio scambia file di CYPECAD. Stabileo non li apre e non li scrive.",
        "Se l’edificio è molto grande. Il calcolo gira nella memoria del browser, e una mesh fitta con molti casi di vento può esaurirla."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/under-audit.md",
      "label": "Carichi automatici e progetto del calcestruzzo in revisione",
      "t": "Gli errori aperti sono pubblicati, uno per uno:"
    },
    {
      "k": "note",
      "t": "CYPECAD è un marchio di CYPE Ingenieros. Stabileo non è affiliato a CYPE né sostenuto da CYPE. L’edificio di questa pagina e la sua pianta architettonica li abbiamo fatti noi."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Come verifichiamo i risultati, e dove si fermano le verifiche:"
    }
  ],
  "faqTitle": "Domande frequenti",
  "faq": [
    {
      "q": "Stabileo apre i file di CYPECAD?",
      "a": "No. Apre disegni in DXF e DWG, modelli IFC, i propri file e un modello di Excel. Per trasferire un edificio si può partire dalla stessa pianta architettonica."
    },
    {
      "q": "Stabileo e CYPECAD danno gli stessi risultati?",
      "a": "Non lo abbiamo misurato. Per l’edificio di questa pagina abbiamo controllato l’equilibrio con un calcolo a mano e ripetuto l’analisi con una mesh più fitta. I modelli di aste li confrontiamo con altri programmi nelle pagine su STAAD.Pro e sull’affidabilità."
    },
    {
      "q": "Che cosa fa l’app da sola e che cosa decido io?",
      "a": "L’app genera i carichi, calcola, propone le armature e compone le tavole. Tu decidi dove vanno pilastri e travi, le sezioni, i dati dell’opera e la pressione del terreno, e adotti o modifichi ogni armatura."
    },
    {
      "q": "Posso consegnare le tavole così come escono?",
      "a": "Controllale prima, come con qualsiasi programma. Oggi portano un avviso di modulo in prova, e la responsabilità resta del professionista che le firma."
    },
    {
      "q": "Stabileo è davvero gratuito?",
      "a": "Il programma di base, per l’analisi strutturale nel browser, è open source e gratuito per tutti. I moduli di progettazione normativa sono gratuiti per le università e per chi ci aiuta a testarli. Stabileo AI è a pagamento per tutti, università comprese, con l’abbonamento Stabileo+. Se usi la tua chiave di un fornitore di IA, è quel fornitore ad addebitarti il costo e non hai bisogno di Stabileo+."
    },
    {
      "q": "Funziona su Mac o Linux?",
      "a": "Sì. Funziona in qualsiasi browser moderno, su qualsiasi sistema operativo."
    }
  ]
};

export default body;
