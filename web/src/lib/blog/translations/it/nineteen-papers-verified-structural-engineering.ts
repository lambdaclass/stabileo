import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "19 articoli aperti: teoremi dimostrati e registrazioni sismiche reali",
  "excerpt": "Abbiamo pubblicato 19 articoli di meccanica strutturale in CC BY 4.0, con 18 librerie di dimostrazioni in Lean 4. Dieci sono di matematica applicata e verifica formale, nove di ingegneria strutturale, sismica e geotecnica. Cosa ha trovato ogni filone, e cosa non è: uno strumento di progetto.",
  "blocks": [
    {
      "k": "p",
      "t": "Il 5 dicembre abbiamo pubblicato la versione v8.3.0 della nostra ricerca in meccanica strutturale: 19 manoscritti di Federico Carrone, Bautista Chesta e Diego Kingston (FIUBA e Stabileo), con le relative dimostrazioni, i verificatori e i dati. Su Zenodo ci sono 20 depositi, uno per articolo più l’archivio completo, tutti ad accesso aperto con licenza CC BY 4.0. Zenodo conserva l’istantanea pubblica completa, e il repository di Stabileo su GitHub ospita un mirror della versione senza i file interni privati."
    },
    {
      "k": "note",
      "t": "Ricerca, non uno strumento di progetto. Si tratta di preprint: nessuno è ancora passato per la revisione paritaria di una rivista, e le riviste indicate qui sotto sono obiettivi, non accettazioni. Nulla di quanto contengono cambia il modo in cui Stabileo calcola un risultato di progetto."
    },
    {
      "k": "table",
      "caption": "La versione v8.3.0 in cifre. Ogni libreria Lean compila con zero sorry e usa solo gli assiomi standard propext, Classical.choice e Quot.sound.",
      "head": [
        "Voce",
        "Numero"
      ],
      "rows": [
        [
          "Articoli",
          "19"
        ],
        [
          "Depositi Zenodo (i 19 articoli e l’archivio completo)",
          "20"
        ],
        [
          "Librerie Lean 4",
          "18"
        ],
        [
          "File Lean",
          "88"
        ],
        [
          "Dichiarazioni dimostrate",
          "1.603"
        ],
        [
          "di cui theorem",
          "844"
        ],
        [
          "di cui lemma",
          "759"
        ],
        [
          "Righe di Lean",
          "62.618"
        ],
        [
          "sorry",
          "0"
        ],
        [
          "Accelerogrammi registrati negli articoli 04 e 19",
          "149"
        ],
        [
          "Terremoti da cui provengono queste registrazioni",
          "21"
        ],
        [
          "Prove di Stabileo della serie principale nell’articolo 04",
          "99.028"
        ],
        [
          "Totale della campagna dell’articolo 04, con 54 prove a passo raffinato",
          "99.082"
        ],
        [
          "Storie di risposta OpenSeesPy 3.8.0 nell’articolo 19",
          "1.341"
        ],
        [
          "File con impronta crittografica nell’elenco con marca temporale",
          "1.244"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Due tipi di articolo"
    },
    {
      "k": "p",
      "t": "I 19 articoli si dividono per ciò che affermano e per come l’affermazione viene verificata, non per argomento. Dieci sono di matematica applicata: si chiedono che cosa sia esattamente vero di un modello meccanico e rispondono con un teorema, una costante ottimale e, per enunciati a dimensione finita selezionati, una dimostrazione verificata dal calcolatore. La maggior parte è scritta per le riviste SIAM (SIAP, SICON), JMPS, CMAME e Structural and Multidisciplinary Optimization. Nove sono di ingegneria: si chiedono che cosa accade a telai, isolatori, murature e terreni sotto terremoti registrati o carichi reali, e dove le regole della pratica smettono di valere. Rispondono con simulazioni non lineari su accelerogrammi registrati, certificati esatti, un secondo solutore indipendente dove applicabile e le clausole normative stesse. La maggior parte è scritta per Earthquake Engineering and Structural Dynamics (EESD), International Journal of Solids and Structures, Computers and Geotechnics ed Engineering Structures."
    },
    {
      "k": "p",
      "t": "I terremoti compaiono in entrambi i filoni, ed è proprio questo il senso della divisione. L’articolo 17 dimostra quanto possano spostarsi l’uno rispetto all’altro due edifici lineari sotto uno spettro di risposta comune; l’articolo 19 porta la stessa domanda a edifici che si plasticizzano e a 149 accelerogrammi registrati, e trova dove la risposta lineare smette di valere."
    },
    {
      "k": "h",
      "t": "Filone 1: che cosa è esattamente vero"
    },
    {
      "k": "p",
      "t": "Un articolo del filone 1 enuncia un teorema e lo dimostra. Gli strumenti sono quelli dell’analisi applicata: grandi deviazioni, controllo minimax, dualità con misure di Radon, matrici di trasferimento simplettiche e teoria spettrale inversa. Enunciati a dimensione finita selezionati, fissati nella libreria Lean di ciascun articolo (algebra, matrici, disuguaglianze energetiche e testimoni razionali), sono dimostrati di nuovo in Lean 4, così il calcolatore ne verifica ogni passaggio. I numeri che non si possono scrivere in forma chiusa sono racchiusi con aritmetica intervallare ad arrotondamento orientato, oppure calcolati esattamente in aritmetica razionale. Ogni articolo dichiara quali enunciati sono verificati dalla macchina e quali sono dimostrati a mano."
    },
    {
      "k": "table",
      "caption": "Filone 1: matematica applicata, controllo ottimo e verifica formale.",
      "head": [
        "Articolo",
        "Domanda",
        "Rivista di destinazione"
      ],
      "rows": [
        [
          "01",
          "Quando collassa un oscillatore elastoplastico soggetto a carichi gravitazionali sotto un’eccitazione aleatoria debole?",
          "JMPS / SIAP"
        ],
        [
          "02",
          "Minimizzare l’energia dell’eccitazione commuta con il limite rigido-plastico in una barra a taglio smorzata?",
          "IJSS / JMPS"
        ],
        [
          "08",
          "Si possono certificare esattamente i limiti d’errore per elementi finiti 3D, con un verificatore controllato dalla macchina?",
          "CMAME"
        ],
        [
          "09",
          "Che cosa si può dimostrare sulla probabilità di collasso al di sopra di una barriera energetica deterministica?",
          "Structural Safety"
        ],
        [
          "12",
          "Una travatura reticolare di peso minimo con instabilità euleriana è globalmente ottima, e lo si può certificare?",
          "SMO"
        ],
        [
          "13",
          "Una struttura tensegrale è superstabile, e fino a che punto può scattare all’indietro una coppia di cavi che si allenta?",
          "IJSS / JSV"
        ],
        [
          "14",
          "Come si instabilizza un elemento su appoggi a spaziatura aleatoria?",
          "SIAP"
        ],
        [
          "15",
          "Che cosa può certificare uno spettro di vibrazione completo sulla capacità portante statica?",
          "SIAP"
        ],
        [
          "16",
          "Quanto costa a un isolatore a corsa limitata non conoscere in anticipo il terremoto?",
          "SICON"
        ],
        [
          "17",
          "Quanto possono spostarsi l’uno rispetto all’altro due edifici lineari sotto uno spettro di risposta comune?",
          "SIAP"
        ]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Articolo 01: in un oscillatore elastoplastico destabilizzato dalla gravità (P-Δ) e scosso da un rumore bianco debole, il primo snervamento scandisce il tempo del collasso. I tempi medi al primo snervamento, all’ingresso nel bacino di fuga e al raggiungimento dello spostamento di collasso condividono un unico esponente di Freidlin–Wentzell, S = c(1 − θ)·Fy·qy, finché l’incrudimento resta al di sotto del rapporto di rigidezza gravitazionale (α < θ). Qualunque percorso deterministico verso il collasso costa strettamente di più, almeno cinque volte di più a θ = 0,2 senza incrudimento. Quando l’incrudimento cinematico raggiunge il rapporto di rigidezza gravitazionale, la funzione di tasso ha un salto: una transizione di fase con una propria legge di scala. Per telai duali a due piani, un unico numero di ridistribuzione decide quale dei due meccanismi di collasso si attiva.",
        "Articolo 14: una trave poggiata su appoggi separati da intervalli aleatori si instabilizza a un carico fissato dal suo singolo intervallo più lungo, una volta corretto ogni intervallo per la cedevolezza dei vicini. La dimostrazione passa per matrici di trasferimento simplettiche 4×4 e una ricorsione matriciale di Riccati, e la lunghezza di libera inflessione centrata segue una legge dei valori estremi di Gumbel traslata di tale cedevolezza.",
        "Articolo 15: per un edificio a taglio elastico–perfettamente plastico, un insieme completo di frequenze naturali non determina il carico di collasso plastico, e l’articolo delimita esattamente l’ambiguità. I dati modali completi misurati al primo e all’ultimo piano determinano invece ogni rapporto di rigidezza e di massa a meno di un fattore di scala, senza ipotesi a priori sulle masse. Le schiere contigue di sensori alla base o in copertura hanno soglie esatte, in numero di piani strumentati, in cui la ricostruzione delle rigidezze passa da possibile a impossibile, date masse note: le masse strumentate e la massa totale al di sopra della schiera per una schiera alla base, le masse strumentate in copertura per una schiera in copertura. Con due modi misurati e masse note, il carico di collasso si può certificare sotto una condizione esplicita anche quando le rigidezze dei piani superiori non si possono ricostruire. Diversi casi sono risolti con dimostrazioni intervallari di Krawczyk portate a 55 cifre.",
        "Articolo 16: il prezzo minimax esatto dell’assenza di conoscenza anticipata in un isolatore a corsa limitata. Quando il moto del suolo è osservato in ritardo, esiste una corsa critica al di sotto della quale lo sforzo di controllo nel caso peggiore diverge come 1/δ. Sul continuo di impulsi considerato nell’articolo la costante vale esattamente v²/4, il doppio del valore per i due impulsi estremi. Senza conoscenza anticipata e con una corsa di 0,25 m, un certificato razionale esatto mostra che il costo supera di almeno il 19,80 % la coppia estrema di pura inerzia. Su 83 accelerogrammi registrati esclusi dal progetto, una conoscenza anticipata di 2 secondi riduce il rapporto di sforzo da circa 8,6 a circa 1,5; quest’ultimo valore è numerico e condizionato.",
        "Articolo 17: il massimo spostamento relativo di due oscillatori lineari sotto un unico spettro di risposta è un problema di misura minima sulle misure di Radon, risolto esattamente. Nel limite di inviluppo lento ha forma chiusa in due regimi, con un punto esplicito in cui si supera la regola della radice quadrata della somma dei quadrati (SRSS), e l’estremo a raggi uguali vale √2 volte la regola limite della differenza spettrale. Le clausole sulla distanza tra edifici della ASCE 7-22 §12.12.2 e della EN 1998-1 §4.4.2.7 trattano proprio questa domanda.",
        "Articolo 08: limiti d’errore garantiti per l’elasticità 3D con tetraedri quadratici, calcolati esattamente. Un solutore non fidato costruisce tensioni equilibrate su suddivisioni di Alfeld, con ogni residuo di equilibrio esattamente nullo sui razionali; un verificatore dimostrato in Lean 4 le accetta o le rifiuta. Ripercorre fino a 50.400 sottotetraedri (245.889 gradi di libertà) in 33,9 s, e sull’angolo di Fichera il raffinamento adattivo ha ridotto il limite certificato dell’errore relativo dal 51,39 % al 21,38 %.",
        "Articolo 12: travature reticolari di peso minimo quando si include l’instabilità euleriana. I progetti riscalati dalla soluzione plastica di Michell risultano fino al 39,7 % più pesanti dei progetti ammissibili certificati. L’ottimalità globale è certificata con alberi Positivstellensatz a ramificazione, e nelle travature elastiche l’ottimo si trova su un ramo degenere staccato dall’interno dello spazio di progetto.",
        "Articoli 02, 09 e 13: quando il limite rigido-plastico dinamico commuta con la minimizzazione dell’energia in una barra a taglio smorzata, con un punto tricritico vicino ad α = 0,3873 e un divario di radiazione che rompe la commutazione, dimostrato per un modello ridotto di contatto stazionario mentre il corrispondente risultato per l’EDP del continuo resta aperto (02); un limite non asintotico sulla probabilità di collasso al di sopra di una barriera energetica deterministica, costruito a partire dalle misure gaussiane di Mathlib (09); e la superstabilità di Connelly delle strutture tensegrali verificata in aritmetica razionale esatta, con limiti al ritorno a scatto di una coppia di cavi che si allenta (13)."
      ]
    },
    {
      "k": "h",
      "t": "Filone 2: che cosa accade sotto terremoti reali"
    },
    {
      "k": "p",
      "t": "Un articolo del filone 2 parte da una struttura e da una regola usata dagli ingegneri. I modelli sono non lineari: cerniere plastiche, contatto, attrito secco, dondolamento, flusso non associato. Gli accelerogrammi sono registrati, non sintetici: gli articoli 04 e 19 usano 149 registrazioni di 21 terremoti tra il 1999 e il 2023. Gli articoli 04 e 19 sono verificati con un solutore indipendente, OpenSeesPy 3.8.0, e le analisi dinamiche incrementali dell’articolo 04 girano sul solutore non lineare di Stabileo, con fattorizzazione a banda e aggiornamenti di Woodbury. Gli articoli 10 e 11 si basano invece su certificati razionali esatti e testimoni di collasso. Le regole sotto esame sono indicate per nome, clausola per clausola: ASCE 7-22, Eurocodice 8, SRSS, il DDC di Kasai, la linearizzazione equivalente, la riduzione di Davis. Quando una regola fallisce, l’articolo dice dove e di quanto."
    },
    {
      "k": "table",
      "caption": "Filone 2: ingegneria strutturale, sismica e geotecnica.",
      "head": [
        "Articolo",
        "Domanda",
        "Rivista di destinazione"
      ],
      "rows": [
        [
          "03",
          "Il limite di rigidezza dal caso elastico a quello rigido è regolare quando l’energia dello scuotimento è limitata?",
          "IJSS / JMPS"
        ],
        [
          "04",
          "Un inviluppo di taglio può fermare la localizzazione del collasso nei piani superiori dei telai momento-resistenti in acciaio?",
          "EESD / Engineering Structures"
        ],
        [
          "05",
          "Quando la linearizzazione equivalente valuta male l’energia sismica necessaria alla rottura?",
          "EESD / Earthquake Spectra"
        ],
        [
          "06",
          "Qual è la minima intensità di Arias che ribalta un blocco in dondolamento?",
          "EESD / PRSA"
        ],
        [
          "07",
          "Qual è la minima intensità di Arias che porta un isolatore a pendolo scorrevole a un dato spostamento?",
          "EESD / SIAP"
        ],
        [
          "10",
          "Perché un limite inferiore sicuro per la muratura a giunti a secco diminuisce quando l’attrito aumenta, e come si corregge?",
          "IJSS / CMAME"
        ],
        [
          "11",
          "Quando la riduzione associata di Davis per terreni e rocce è a sfavore di sicurezza?",
          "Computers and Geotechnics"
        ],
        [
          "18",
          "Limiti inferiori energetici per lo snervamento biassiale e la torsione dei diaframmi (preprint in corso)",
          "Engineering Structures"
        ],
        [
          "19",
          "L’asimmetria dello snervamento invalida le regole di distanza tra edifici adiacenti?",
          "EESD"
        ]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Articolo 04: i telai momento-resistenti in acciaio piani, nudi e idealizzati, dimensionati con la distribuzione delle forze laterali equivalenti della ASCE 7-22 tendono a collassare nei piani superiori. Un continuo a taglio con rigidezza parabolica ha come modi i polinomi di Legendre dispari, il che fornisce un’amplificazione in forma chiusa per i piani superiori. Su archetipi da 4 a 20 piani, 149 registrazioni e 99.028 prove di Stabileo della serie principale, verificate con OpenSeesPy: nel telaio a 8 piani con smorzamento modale, ridistribuire il taglio riduce la localizzazione del collasso nella metà superiore dal 73,2 % al 3,4 %, con l’1,3 % di acciaio in meno e un’intensità di collasso maggiore del 24,4 %. L’inviluppo dei piani superiori elimina i collassi determinanti dell’ultimo piano (0 su 149) da 8 a 20 piani. Supera nettamente la distribuzione di Chao–Goel–Lee a 8 e 12 piani; a 20 piani il confronto resta irrisolto. Gli archetipi omettono il taglio alla base minimo della ASCE 7-22, e ogni archetipo da 20 piani supera il limite del coefficiente di stabilità, quindi sono modelli di ricerca, non progetti conformi alle norme.",
        "Articolo 19: due edifici lineari identici non entrano mai in martellamento, e l’articolo 17 fornisce una zona sicura per la SRSS quando differiscono. L’asimmetria dello snervamento distrugge questa compensazione. L’articolo dimostra cinque teoremi esatti e li verifica con quattro modelli isteretici: un limite universale basato sull’operatore di gioco vale con 0 violazioni su 2.384 coppie registrazione–configurazione (e 0 su 1.043 in un secondo studio). Con un edificio elastico e l’altro progettato per un fattore di riduzione della resistenza pari a 6, entrambi con periodo di 1,0 s, la SRSS dei picchi raggiunti viene superata tra il 55,7 % e il 63,1 % delle registrazioni, a seconda del modello; il DDC lineare equivalente resta sempre al di sotto della SRSS; e 1.341 storie di risposta OpenSeesPy confermano la tendenza.",
        "Articoli 06 e 07: la minima energia del moto del suolo, misurata come intensità di Arias, che ribalta un blocco snello in dondolamento, o porta un isolatore a pendolo scorrevole a un dato spostamento, su tutte le eccitazioni possibili. Per il blocco l’estremo inferiore vale esattamente 2 in unità normalizzate per un coefficiente di restituzione 0 < r ≤ 1/2, approssimato da ribaltamenti in tempo finito, e un solo impatto fa meglio per ogni r superiore a 1/2: una transizione di fase. Per l’isolatore, il numero ottimo di inversioni cresce attraverso una cascata infinita di transizioni del primo ordine al diminuire dell’attrito; la spinta monotona è ottima sopra μ = 0,37315…, e quando l’attrito normalizzato tende a zero il minimo si avvicina a 16μ/π, il doppio della previsione lineare equivalente (Den Hartog).",
        "Gli articoli 10 e 11 studiano l’analisi limite con attrito non associato. Su un pilastro in muratura a due blocchi, il limite inferiore convesso standard cala di almeno 0,3685 proprio dove l’attrito raggiunge 1/√2, sebbene un attrito maggiore possa solo rendere il pilastro più resistente. La causa è un contatto scarico che consente uno scorrimento ripartito a costo nullo; una condizione locale di segno lo elimina, e certificati razionali esatti forniscono limiti inferiori garantiti dall’inizio alla fine. Per terreni e rocce, la riduzione di Davis del 1968 risulta a sfavore di sicurezza su un intero intervallo di angoli di dilatanza: su un assemblaggio di blocchi riproducibile sovrastima il vero carico di collasso del 9,1 % e del 16,24 % per due di essi, mentre la plasticità associata lo sovrastima del 24,3 %.",
        "Articoli 03 e 05: sotto uno scuotimento di energia limitata, rendere rigida la base è un limite singolare: l’energia necessaria per raggiungere uno spostamento salta almeno di un rapporto di masse, e il meccanismo di collasso previsto può invertirsi (03). Nel limite di dissipazione debole, la linearizzazione equivalente valuta male l’energia necessaria alla rottura di un fattore esatto 2/(α + 1) per smorzatori con esponente di velocità α: a favore di sicurezza per l’attrito coulombiano e gli smorzatori fluidi sublineari, esatta solo per lo smorzamento viscoso lineare, a sfavore di sicurezza per la resistenza superlineare (05).",
        "L’articolo 18 è un preprint in corso, in fase iniziale. Non è ancora passato per la nostra revisione interna in cieco, e i suoi risultati vanno letti come una bozza."
      ]
    },
    {
      "k": "h",
      "t": "Perché i due filoni vanno insieme"
    },
    {
      "k": "p",
      "t": "La sola simulazione mostra che una regola ha fallito nei casi eseguiti. Un teorema mostra dove deve fallire e di quanto, e poi la simulazione su registrazioni reali mostra quanto spesso ciò accade nella pratica. I filoni sono abbinati di proposito: l’articolo 17 dimostra il quadro lineare della distanza tra edifici e l’articolo 19 mostra che lo snervamento lo invalida; l’articolo 05 dimostra la legge di errore della linearizzazione equivalente nel limite di dissipazione debole e l’articolo 07 trova che il minimo del pendolo scorrevole si avvicina al doppio del suo valore lineare equivalente quando l’attrito tende a zero; gli articoli 10 e 11 dimostrano perché la riduzione di Davis e i rilassamenti convessi falliscono e forniscono limiti certificati che non falliscono."
    },
    {
      "k": "p",
      "t": "Il lavoro ingegneristico alimenta anche il software. L’articolo 04 gira sul solutore dinamico non lineare di Stabileo, che concorda con OpenSeesPy 3.8.0 in 47 casi di riferimento su 48. L’unica discordanza è stata ricondotta a un errore di OpenSees stesso: IMKBilin::revertToLastCommit() non ripristina la propria rigidezza tangente, e il rapporto massimo di spostamento d’interpiano al quarto piano di un telaio controllato passa dal 7,72 % al 10,03 %. L’abbiamo documentato in una segnalazione di errore per OpenSees."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Segnalazione dell’errore IMKBilin di OpenSees 3.8.0",
      "t": "L’errore, come riprodurlo e i telai A/B che lo mettono in evidenza:"
    },
    {
      "k": "h",
      "t": "Che cosa è dimostrato e che cosa no"
    },
    {
      "k": "ul",
      "items": [
        "Le librerie Lean verificano enunciati a dimensione finita selezionati e fissati: algebra, matrici, disuguaglianze energetiche, testimoni intervallari e razionali, teoria della misura a dimensione finita. Le parti analitiche e stocastiche, come le stime di Freidlin–Wentzell nell’articolo 01, i processi di Poisson marcati nell’articolo 14 e la compattezza debole-* nell’articolo 16, sono dimostrate a mano nei manoscritti e indicate come tali.",
        "I modelli sono idealizzati di proposito: oscillatori, catene a taglio, telai archetipo, blocchi rigidi. Un limite dimostrato per essi non è un valore di progetto per un edificio reale, e nulla di quanto qui riportato sostituisce una verifica normativa.",
        "Il solutore dinamico non lineare dell’articolo 04 è nella pull request #2740 e non è ancora in main. L’applicazione non esegue quelle analisi.",
        "L’articolo 18 è un preprint in corso, e le riviste di destinazione sono obiettivi."
      ]
    },
    {
      "k": "h",
      "t": "Dove trovarlo"
    },
    {
      "k": "p",
      "t": "Ogni articolo ha il proprio deposito Zenodo con il manoscritto, un supplemento dove presente, un archivio degli artefatti e le somme di controllo SHA-256. L’archivio completo è l’istantanea pubblica completa: i manoscritti e i loro sorgenti, le librerie Lean e gli script di verifica. Il repository di Stabileo su GitHub ospita un mirror della versione sotto research/papers, senza i file interni privati, e i 19 articoli sono elencati nel catalogo di stabileo.com/research come “Proposto”: lì sono citati, e nessuno è ancora una pagina eseguibile. L’elenco dei DOI e un elenco con l’impronta crittografica di ogni file pubblicato hanno una marca temporale OpenTimestamps, inviata a quattro calendari pubblici indipendenti che li ancorano in Bitcoin."
    },
    {
      "k": "table",
      "caption": "I 20 depositi Zenodo della versione v8.3.0. Ogni DOI si risolve su doi.org.",
      "head": [
        "Articolo",
        "Filone",
        "DOI"
      ],
      "rows": [
        [
          "Archivio completo",
          "Entrambi",
          "10.5281/zenodo.24876554"
        ],
        [
          "01",
          "Matematica",
          "10.5281/zenodo.24876304"
        ],
        [
          "02",
          "Matematica",
          "10.5281/zenodo.24876314"
        ],
        [
          "03",
          "Ingegneria",
          "10.5281/zenodo.24876316"
        ],
        [
          "04",
          "Ingegneria",
          "10.5281/zenodo.24876324"
        ],
        [
          "05",
          "Ingegneria",
          "10.5281/zenodo.24876333"
        ],
        [
          "06",
          "Ingegneria",
          "10.5281/zenodo.24876337"
        ],
        [
          "07",
          "Ingegneria",
          "10.5281/zenodo.24876341"
        ],
        [
          "08",
          "Matematica",
          "10.5281/zenodo.24876344"
        ],
        [
          "09",
          "Matematica",
          "10.5281/zenodo.24876348"
        ],
        [
          "10",
          "Ingegneria",
          "10.5281/zenodo.24876353"
        ],
        [
          "11",
          "Ingegneria",
          "10.5281/zenodo.24876355"
        ],
        [
          "12",
          "Matematica",
          "10.5281/zenodo.24876358"
        ],
        [
          "13",
          "Matematica",
          "10.5281/zenodo.24876360"
        ],
        [
          "14",
          "Matematica",
          "10.5281/zenodo.24876362"
        ],
        [
          "15",
          "Matematica",
          "10.5281/zenodo.24876365"
        ],
        [
          "16",
          "Matematica",
          "10.5281/zenodo.24876369"
        ],
        [
          "17",
          "Matematica",
          "10.5281/zenodo.24876375"
        ],
        [
          "18",
          "Ingegneria",
          "10.5281/zenodo.24876377"
        ],
        [
          "19",
          "Ingegneria",
          "10.5281/zenodo.24876385"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "La versione nel repository di Stabileo, con le librerie Lean e i verificatori:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/timestamps/README.md",
      "label": "Come verificare le marche temporali",
      "t": "Verifica tu stesso le prove OpenTimestamps rispetto a Bitcoin:"
    },
    {
      "k": "img",
      "base": "blog/research",
      "w": 1600,
      "h": 1000,
      "alt": "La pagina di Stabileo Research, “Ricerca in ingegneria strutturale”, con la nota “Ricerca, non uno strumento di progetto” e la sua prima voce eseguibile, il telaio di Lee (1968), con il suo percorso di carico.",
      "caption": "stabileo.com/research, dove i 19 articoli entrano nel catalogo."
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Come Stabileo Research verifica gli articoli che esegue, e i propri test:"
    }
  ]
};

export default body;
