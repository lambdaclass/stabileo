import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Dove cedono le regole strutturali: 19 articoli aperti, dimostrazioni Lean e 149 registrazioni sismiche",
  "excerpt": "Con l’1,3 % di acciaio in meno, ridistribuito secondo Legendre, la quota di collassi nella metà alta di un telaio a 8 piani cala dal 73,2 % al 3,4 %. Più attrito abbassa un limite standard di un pilastro di pietra. 19 articoli aperti: dove cedono le regole. Nessuno è uno strumento di progetto.",
  "blocks": [
    {
      "k": "p",
      "t": "Prendi un telaio momento-resistente in acciaio idealizzato di 8 piani, dimensionato con la distribuzione delle forze laterali equivalenti della ASCE 7-22, e scuotilo fino al collasso con 149 accelerogrammi registrati. Con smorzamento modale, è l’ultimo piano a determinare il collasso in 108 delle 149 registrazioni. Ora ridistribuisci il taglio di progetto secondo un inviluppo di Legendre, arrivando ad avere l’1,3 % di acciaio in meno. La quota di collassi che si localizzano nella metà superiore scende dal 73,2 % al 3,4 %, e l’intensità di collasso aumenta del 24,4 %: serve uno scuotimento più forte per far crollare il telaio."
    },
    {
      "k": "p",
      "t": "Prendi un pilastro di due blocchi di pietra a giunti a secco e aumenta l’attrito tra di essi. Più attrito può solo rendere il pilastro più resistente. Eppure il limite inferiore convesso standard del suo carico di collasso cala, di almeno 0,3685, proprio dove il coefficiente di attrito raggiunge 1/√2."
    },
    {
      "k": "p",
      "t": "Metti uno accanto all’altro due edifici identici, entrambi con periodo di 1,0 s. Nella teoria lineare si muovono in fase e non si toccano mai. Lasciane uno elastico, progetta l’altro per un fattore di riduzione della resistenza pari a 6 in modo che si snervi, e la combinazione della radice quadrata della somma dei quadrati (SRSS) usata per distanziare gli edifici viene superata in una quota compresa tra il 55,7 % e il 63,1 % di 149 accelerogrammi registrati, a seconda del modello isteretico."
    },
    {
      "k": "p",
      "t": "Questi risultati vengono dalla versione v8.3.0 della nostra ricerca in meccanica strutturale, pubblicata il 5 dicembre: 19 articoli aperti di Federico Carrone, Bautista Chesta e Diego Kingston (FIUBA e Stabileo), con licenza CC BY 4.0, accompagnati da 18 librerie Lean 4 che compilano con zero sorry (62.618 righe, 1.603 dichiarazioni dimostrate) e, nella sola serie principale dell’articolo 04, 99.028 prove sismiche non lineari su 149 accelerogrammi registrati. Dieci articoli sono di matematica applicata e verifica formale (filone 1); nove di ingegneria strutturale, sismica e geotecnica (filone 2). La divisione è voluta. Una simulazione da sola si può liquidare come i casi che si è capitato di eseguire, e un teorema da solo come un modello idealizzato. Insieme, il teorema dice dove una regola deve fallire e di quanto, e gli accelerogrammi registrati dicono quanto spesso succede."
    },
    {
      "k": "p",
      "t": "Su Zenodo ci sono 20 depositi, uno per articolo più l’archivio completo, tutti ad accesso aperto. Zenodo conserva l’istantanea pubblica completa, e il repository di Stabileo su GitHub ospita un mirror della versione senza i file interni privati."
    },
    {
      "k": "note",
      "t": "Ricerca, non uno strumento di progetto. Si tratta di preprint: nessuno è ancora passato per la revisione paritaria di una rivista, e le riviste indicate qui sotto sono obiettivi, non accettazioni. Nulla di quanto contengono cambia il modo in cui Stabileo calcola un risultato di progetto."
    },
    {
      "k": "h",
      "t": "Meno acciaio, nessun collasso all’ultimo piano e un errore in OpenSees"
    },
    {
      "k": "p",
      "t": "I telai momento-resistenti in acciaio piani, nudi e idealizzati, dimensionati con la distribuzione delle forze laterali equivalenti della ASCE 7-22 tendono a collassare nei piani superiori. Nell’archetipo a 8 piani con smorzamento modale, il 73,2 % dei collassi si localizza nella metà superiore, e l’ultimo piano da solo è determinante in 108 delle 149 registrazioni. L’articolo 04 spiega perché con un pezzo di matematica classica."
    },
    {
      "k": "p",
      "t": "Modella il telaio come un continuo a taglio la cui rigidezza decresce come una parabola con l’altezza, e i suoi modi di vibrare risultano essere polinomi di Legendre dispari. Verso la copertura, il secondo e il terzo modo hanno una leva sul taglio di piano 4 e 8 volte quella del primo. Ne risulta un’amplificazione in forma chiusa per i piani superiori, e un inviluppo con cui dimensionarli. Nel telaio a 8 piani con smorzamento modale, ridistribuire il taglio secondo quell’inviluppo riduce la localizzazione del collasso nella metà superiore dal 73,2 % al 3,4 %, con l’1,3 % di acciaio in meno e un’intensità di collasso maggiore del 24,4 %."
    },
    {
      "k": "img",
      "base": "blog/papers-legendre-collapse",
      "w": 1600,
      "h": 494,
      "alt": "Figura in tre pannelli dall’articolo 04: forme modali di Legendre che in copertura arrivano a 4 e 8 volte la leva del primo modo, un grafico a barre in cui i collassi al piano 8 scendono da 108 su 149 a zero, e i guadagni di capacità per telai da 4 a 20 piani.",
      "caption": "Articolo 04. (a) Leva in copertura dei polinomi di Legendre dispari: i modi 2 e 3 raggiungono in copertura 4× e 8× la leva sul taglio di piano del primo modo. (b) Piano di collasso determinante nel telaio a 8 piani con smorzamento modale, 149 registrazioni: la distribuzione della ASCE 7-22 ne colloca 108 al piano 8; entrambi gli inviluppi di Legendre, quello con l’1,3 % di acciaio in meno e uno che aggiunge acciaio, non ne collocano nessuno. (c) Guadagni di capacità da 4 a 20 piani, con intervalli di confidenza al 95 %."
    },
    {
      "k": "quote",
      "t": "L’acciaio non doveva crescere. Doveva spostarsi."
    },
    {
      "k": "p",
      "t": "L’inviluppo dei piani superiori elimina i collassi determinanti dell’ultimo piano (0 su 149) da 8 a 20 piani. Supera nettamente la distribuzione di Chao–Goel–Lee a 8 e 12 piani; a 20 piani il confronto resta irrisolto. E sono modelli di ricerca, non progetti: gli archetipi omettono il taglio alla base minimo della ASCE 7-22, e ogni archetipo da 20 piani supera il limite del coefficiente di stabilità."
    },
    {
      "k": "p",
      "t": "Queste analisi dinamiche incrementali girano sul solutore dinamico non lineare di Stabileo, con fattorizzazione a banda e aggiornamenti di Woodbury, quindi è stato verificato con un solutore indipendente, OpenSeesPy 3.8.0. Ha concordato in 47 casi di riferimento su 48. In una suite di verifica, una discordanza di solito indica un errore nel codice che si sta verificando. Questa no: è stata ricondotta a OpenSees stesso. IMKBilin::revertToLastCommit() non ripristina la propria rigidezza tangente, e il rapporto massimo di spostamento d’interpiano al quarto piano di un telaio controllato passa dal 7,72 % al 10,03 %. L’abbiamo documentato in una segnalazione di errore per OpenSees."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Segnalazione dell’errore IMKBilin di OpenSees 3.8.0",
      "t": "L’errore, come riprodurlo e i telai A/B che lo mettono in evidenza:"
    },
    {
      "k": "p",
      "t": "L’articolo 03 mette in discussione un limite che i modelli di telaio danno per scontato: la base rigida. Sotto uno scuotimento di energia limitata, rendere rigida la base è un limite singolare. L’energia necessaria per raggiungere uno spostamento salta almeno di un rapporto di masse, e il meccanismo di collasso previsto può invertirsi."
    },
    {
      "k": "h",
      "t": "Il primo snervamento fa partire l’orologio del collasso"
    },
    {
      "k": "p",
      "t": "La gravità indebolisce un telaio tanto più quanto più si inclina: l’effetto P-Δ. L’articolo 01 riduce il problema all’essenziale, un solo oscillatore elastoplastico destabilizzato dalla gravità, e lo scuote con un rumore bianco debole. Ogni escursione oltre lo snervamento lascia uno spostamento plastico residuo che la gravità trattiene, così l’equilibrio si sposta e l’escursione successiva parte da più lontano: un effetto cricchetto. L’articolo dimostra che, finché l’incrudimento resta al di sotto del rapporto di rigidezza gravitazionale (α < θ), i tempi medi al primo snervamento, all’ingresso nel bacino di fuga e al raggiungimento dello spostamento di collasso condividono un unico esponente di Freidlin–Wentzell, S = c(1 − θ)·Fy·qy."
    },
    {
      "k": "quote",
      "t": "Sulla scala esponenziale che governa gli eventi rari, raggiungere il primo snervamento costa quanto raggiungere il collasso."
    },
    {
      "k": "p",
      "t": "Qualunque percorso deterministico verso il collasso costa strettamente di più, almeno cinque volte di più a θ = 0,2 senza incrudimento. E quando l’incrudimento cinematico raggiunge il rapporto di rigidezza gravitazionale, la funzione di tasso ha un salto: una transizione di fase, con una propria legge di scala."
    },
    {
      "k": "img",
      "base": "blog/papers-first-yield-ratchet",
      "w": 1600,
      "h": 719,
      "alt": "Figura in due pannelli dall’articolo 01: un diagramma forza–spostamento bilineare P-Δ che perde rigidezza dopo lo snervamento, e una storia temporale in cui lo spostamento e la memoria plastica salgono a gradini dal primo snervamento al collasso.",
      "caption": "Articolo 01. (a) Isteresi bilineare P-Δ: oltre lo snervamento la forza di richiamo si riduce verso la fuga gravitazionale, e ogni escursione plastica sposta il ramo elastico e il suo equilibrio. (b) Una traiettoria campione sotto rumore debole: primo snervamento, ingresso nel bacino di fuga e collasso, con la memoria plastica che sale a scatti, come un cricchetto."
    },
    {
      "k": "p",
      "t": "Lo stesso articolo mostra che nei telai duali a due piani un unico numero di ridistribuzione decide quale dei due meccanismi di collasso si attiva. L’articolo 09 trasforma gli esponenti in probabilità: un limite non asintotico sulla probabilità di collasso al di sopra di una barriera energetica deterministica, costruito a partire dalle misure gaussiane di Mathlib."
    },
    {
      "k": "p",
      "t": "L’articolo 14 riguarda un evento raro diverso: una trave poggiata su appoggi separati da intervalli aleatori. Si instabilizza a un carico fissato dal suo singolo intervallo più lungo, una volta corretto ogni intervallo per la cedevolezza dei vicini. La dimostrazione passa per matrici di trasferimento simplettiche 4×4 e una ricorsione matriciale di Riccati, e la lunghezza di libera inflessione centrata segue una legge dei valori estremi di Gumbel traslata di tale cedevolezza."
    },
    {
      "k": "h",
      "t": "Quando “a favore di sicurezza” va nella direzione sbagliata: attrito, terreni, dondolamento e isolatori"
    },
    {
      "k": "p",
      "t": "Torniamo al pilastro di pietra. Gli articoli 10 e 11 studiano l’analisi limite con attrito non associato, quella che governa la muratura a giunti a secco, i terreni e le rocce. Sul pilastro a due blocchi, il limite inferiore convesso standard cala di almeno 0,3685 proprio dove l’attrito raggiunge 1/√2, sebbene un attrito maggiore possa solo rendere il pilastro più resistente. La causa è un contatto scarico che consente uno scorrimento ripartito a costo nullo. Una condizione locale di segno lo elimina, e certificati razionali esatti forniscono limiti inferiori garantiti dall’inizio alla fine."
    },
    {
      "k": "img",
      "base": "blog/papers-friction-pier",
      "w": 1600,
      "h": 826,
      "alt": "Figura in due pannelli dall’articolo 10: un pilastro di due blocchi di pietra sotto un carico laterale, e un grafico del carico di collasso in funzione dell’attrito in cui il limite inferiore standard cala bruscamente a un coefficiente di attrito di 1/√2.",
      "caption": "Articolo 10. (a) Il pilastro a due blocchi con contrafforte. (b) Moltiplicatore del carico di collasso in funzione dell’attrito: il limite corretto segue il valore esatto, il limite convesso di base cala in modo discontinuo a μ = 1/√2, e il limite associato sconfina in una zona a sfavore di sicurezza. I punti verdi sono certificati razionali esatti verificati in Lean."
    },
    {
      "k": "p",
      "t": "Per terreni e rocce, la riduzione di Davis del 1968 risulta a sfavore di sicurezza su un intero intervallo di angoli di dilatanza. Su un assemblaggio di blocchi riproducibile sovrastima il vero carico di collasso del 9,1 % e del 16,24 % per due di essi, mentre la plasticità associata lo sovrastima del 24,3 %."
    },
    {
      "k": "quote",
      "t": "“A favore di sicurezza” è un’affermazione con un campo di validità. Questi articoli trovano dove finisce."
    },
    {
      "k": "p",
      "t": "Gli articoli 06 e 07 cercano la minima energia del moto del suolo, misurata come intensità di Arias, che ribalta un blocco snello in dondolamento o porta un isolatore a pendolo scorrevole a un dato spostamento, su tutte le eccitazioni possibili. Per il blocco l’estremo inferiore vale esattamente 2 in unità normalizzate per un coefficiente di restituzione 0 < r ≤ 1/2, approssimato da ribaltamenti in tempo finito, e un solo impatto fa meglio per ogni r superiore a 1/2: una transizione di fase."
    },
    {
      "k": "p",
      "t": "Per l’isolatore, il numero ottimo di inversioni cresce attraverso una cascata infinita di transizioni del primo ordine al diminuire dell’attrito. La spinta monotona è ottima sopra μ = 0,37315…, e quando l’attrito normalizzato tende a zero il minimo si avvicina a 16μ/π, il doppio della previsione lineare equivalente (Den Hartog). L’articolo 05 enuncia la legge generale: nel limite di dissipazione debole, la linearizzazione equivalente valuta male l’energia necessaria alla rottura di un fattore esatto 2/(α + 1) per smorzatori con esponente di velocità α. È a favore di sicurezza per l’attrito coulombiano e gli smorzatori fluidi sublineari, esatta solo per lo smorzamento viscoso lineare, e a sfavore di sicurezza per la resistenza superlineare."
    },
    {
      "k": "h",
      "t": "Due edifici affiancati, e il prezzo di non avere preavviso"
    },
    {
      "k": "p",
      "t": "Qui i due filoni si incastrano. L’articolo 17 si chiede quanto possano spostarsi l’uno rispetto all’altro due oscillatori lineari sotto un unico spettro di risposta, la domanda alla base delle clausole sulla distanza tra edifici della ASCE 7-22 §12.12.2 e della EN 1998-1 §4.4.2.7. È un problema di misura minima sulle misure di Radon, risolto esattamente. Nel limite di inviluppo lento ha forma chiusa in due regimi, con un punto esplicito in cui si supera la regola SRSS, e l’estremo a raggi uguali vale √2 volte la regola limite della differenza spettrale."
    },
    {
      "k": "p",
      "t": "L’articolo 19 introduce l’asimmetria dello snervamento nella stessa coppia. Due edifici lineari identici non entrano mai in martellamento, e l’articolo 17 fornisce una zona sicura per la SRSS quando differiscono; l’asimmetria dello snervamento distrugge questa compensazione. L’articolo dimostra cinque teoremi esatti e li verifica con quattro modelli isteretici: un limite universale basato sull’operatore di gioco vale con 0 violazioni su 2.384 coppie registrazione–configurazione, e 0 su 1.043 in un secondo studio. Con un edificio elastico e l’altro progettato per un fattore di riduzione della resistenza pari a 6, entrambi con periodo di 1,0 s, la SRSS dei picchi raggiunti viene superata tra il 55,7 % e il 63,1 % delle registrazioni, a seconda del modello. Il DDC lineare equivalente resta sempre al di sotto della SRSS, e 1.341 storie di risposta OpenSeesPy confermano la tendenza."
    },
    {
      "k": "quote",
      "t": "La teoria lineare dice che i gemelli si muovono in fase. Se uno dei due si snerva, la regola di distanza viene superata nella maggior parte delle registrazioni."
    },
    {
      "k": "p",
      "t": "L’articolo 16 dà un prezzo al preavviso stesso: quanto costa a un isolatore a corsa limitata vedere in ritardo il moto del suolo. Esiste una corsa critica al di sotto della quale lo sforzo di controllo nel caso peggiore diverge come 1/δ. Sul continuo di impulsi considerato nell’articolo la costante vale esattamente v²/4, il doppio del valore per i due impulsi estremi. Senza conoscenza anticipata e con una corsa di 0,25 m, un certificato razionale esatto mostra che il costo supera di almeno il 19,80 % la coppia estrema di pura inerzia. Su 83 accelerogrammi registrati esclusi dal progetto, una conoscenza anticipata di 2 secondi riduce il rapporto di sforzo da circa 8,6 a circa 1,5; quest’ultimo valore è numerico e condizionato, non un teorema."
    },
    {
      "k": "h",
      "t": "Un calcolatore che verifica la dimostrazione: mesh, travature, cavi e sensori"
    },
    {
      "k": "p",
      "t": "L’articolo 08 non chiede a nessuno di fidarsi del solutore agli elementi finiti. Un solutore non fidato per l’elasticità 3D con tetraedri quadratici costruisce tensioni equilibrate su suddivisioni di Alfeld, con ogni residuo di equilibrio esattamente nullo sui razionali, e un verificatore dimostrato in Lean 4 le accetta o le rifiuta. Ripercorre fino a 50.400 sottotetraedri (245.889 gradi di libertà) in 33,9 s, e sull’angolo di Fichera il raffinamento adattivo ha ridotto il limite certificato dell’errore relativo dal 51,39 % al 21,38 %."
    },
    {
      "k": "p",
      "t": "L’articolo 12 affronta le travature reticolari di peso minimo quando si include l’instabilità euleriana. La scorciatoia ovvia, riscalare la soluzione plastica di Michell, dà progetti fino al 39,7 % più pesanti dei progetti ammissibili certificati. L’ottimalità globale è certificata con alberi Positivstellensatz a ramificazione, e nelle travature elastiche l’ottimo si trova su un ramo degenere staccato dall’interno dello spazio di progetto."
    },
    {
      "k": "p",
      "t": "L’articolo 13 verifica la superstabilità di Connelly delle strutture tensegrali in aritmetica razionale esatta, con limiti al ritorno a scatto di una coppia di cavi che si allenta. L’articolo 15 si chiede che cosa possano certificare le misure di vibrazione. Per un edificio a taglio elastico–perfettamente plastico, un insieme completo di frequenze naturali non determina il carico di collasso plastico, e l’articolo delimita esattamente l’ambiguità. I dati modali completi misurati al primo e all’ultimo piano determinano invece ogni rapporto di rigidezza e di massa a meno di un fattore di scala, senza ipotesi a priori sulle masse. Le schiere contigue di sensori alla base o in copertura hanno soglie esatte, in numero di piani strumentati, in cui la ricostruzione delle rigidezze passa da possibile a impossibile, date masse note: le masse strumentate e la massa totale al di sopra della schiera per una schiera alla base, le masse strumentate in copertura per una schiera in copertura. Con due modi misurati e masse note, il carico di collasso si può certificare sotto una condizione esplicita anche quando le rigidezze dei piani superiori non si possono ricostruire. Diversi casi sono risolti con dimostrazioni intervallari di Krawczyk portate a 55 cifre."
    },
    {
      "k": "p",
      "t": "L’articolo 02 si chiede quando il limite rigido-plastico dinamico commuta con la minimizzazione dell’energia in una barra a taglio smorzata. Trova un punto tricritico vicino ad α = 0,3873 e un divario di radiazione che rompe la commutazione, dimostrato per un modello ridotto di contatto stazionario; il corrispondente risultato per l’EDP del continuo resta aperto. L’articolo 18, sui limiti inferiori energetici per lo snervamento biassiale e la torsione dei diaframmi, è un preprint in corso, in fase iniziale: non è ancora passato per la nostra revisione interna in cieco, e i suoi risultati vanno letti come una bozza."
    },
    {
      "k": "h",
      "t": "I due filoni in sintesi"
    },
    {
      "k": "p",
      "t": "Il filone 1 enuncia teoremi e li dimostra, con gli strumenti dell’analisi applicata: grandi deviazioni, controllo minimax, dualità con misure di Radon, matrici di trasferimento simplettiche e teoria spettrale inversa. Enunciati a dimensione finita selezionati, fissati nella libreria Lean di ciascun articolo (algebra, matrici, disuguaglianze energetiche e testimoni razionali), sono dimostrati di nuovo in Lean 4, così il calcolatore ne verifica ogni passaggio. I numeri che non si possono scrivere in forma chiusa sono racchiusi con aritmetica intervallare ad arrotondamento orientato, oppure calcolati esattamente in aritmetica razionale. La maggior parte di questi articoli è scritta per le riviste SIAM (SIAP, SICON), JMPS, CMAME e Structural and Multidisciplinary Optimization."
    },
    {
      "k": "p",
      "t": "Il filone 2 parte da una struttura e da una regola usata dagli ingegneri. I modelli sono non lineari: cerniere plastiche, contatto, attrito secco, dondolamento, flusso non associato. Gli accelerogrammi sono registrati, non sintetici: gli articoli 04 e 19 usano 149 registrazioni di 21 terremoti tra il 1999 e il 2023, ed entrambi sono verificati con OpenSeesPy 3.8.0, mentre gli articoli 10 e 11 si basano su certificati razionali esatti e testimoni di collasso. Le regole sotto esame sono indicate per nome, clausola per clausola (ASCE 7-22, Eurocodice 8, SRSS, il DDC di Kasai, la linearizzazione equivalente, la riduzione di Davis), e quando una regola fallisce l’articolo dice dove e di quanto. La maggior parte di questi articoli è scritta per Earthquake Engineering and Structural Dynamics (EESD), International Journal of Solids and Structures, Computers and Geotechnics ed Engineering Structures."
    },
    {
      "k": "table",
      "caption": "La versione v8.3.0 in cifre. Ogni libreria Lean compila con zero sorry e usa solo gli assiomi standard propext, Classical.choice e Quot.sound.",
      "head": [
        "Voce",
        "Numero"
      ],
      "rows": [
        ["Articoli", "19"],
        ["Depositi Zenodo (i 19 articoli e l’archivio completo)", "20"],
        ["Librerie Lean 4", "18"],
        ["File Lean", "88"],
        ["Dichiarazioni dimostrate", "1.603"],
        ["di cui theorem", "844"],
        ["di cui lemma", "759"],
        ["Righe di Lean", "62.618"],
        ["sorry", "0"],
        ["Accelerogrammi registrati negli articoli 04 e 19", "149"],
        ["Terremoti da cui provengono queste registrazioni", "21"],
        ["Prove di Stabileo della serie principale nell’articolo 04", "99.028"],
        ["Totale della campagna dell’articolo 04, con 54 prove a passo raffinato", "99.082"],
        ["Storie di risposta OpenSeesPy 3.8.0 nell’articolo 19", "1.341"],
        ["File con impronta crittografica nell’elenco con marca temporale", "1.244"]
      ]
    },
    {
      "k": "table",
      "caption": "Filone 1: matematica applicata, controllo ottimo e verifica formale. Ogni DOI si risolve su doi.org.",
      "head": [
        "Articolo",
        "Domanda",
        "Rivista di destinazione",
        "DOI"
      ],
      "rows": [
        ["01", "Quando collassa un oscillatore elastoplastico soggetto a carichi gravitazionali sotto un’eccitazione aleatoria debole?", "JMPS / SIAP", "10.5281/zenodo.24876304"],
        ["02", "Minimizzare l’energia dell’eccitazione commuta con il limite rigido-plastico in una barra a taglio smorzata?", "IJSS / JMPS", "10.5281/zenodo.24876314"],
        ["08", "Si possono certificare esattamente i limiti d’errore per elementi finiti 3D, con un verificatore controllato dalla macchina?", "CMAME", "10.5281/zenodo.24876344"],
        ["09", "Che cosa si può dimostrare sulla probabilità di collasso al di sopra di una barriera energetica deterministica?", "Structural Safety", "10.5281/zenodo.24876348"],
        ["12", "Una travatura reticolare di peso minimo con instabilità euleriana è globalmente ottima, e lo si può certificare?", "SMO", "10.5281/zenodo.24876358"],
        ["13", "Una struttura tensegrale è superstabile, e fino a che punto può scattare all’indietro una coppia di cavi che si allenta?", "IJSS / JSV", "10.5281/zenodo.24876360"],
        ["14", "Come si instabilizza un elemento su appoggi a spaziatura aleatoria?", "SIAP", "10.5281/zenodo.24876362"],
        ["15", "Che cosa può certificare uno spettro di vibrazione completo sulla capacità portante statica?", "SIAP", "10.5281/zenodo.24876365"],
        ["16", "Quanto costa a un isolatore a corsa limitata non conoscere in anticipo il terremoto?", "SICON", "10.5281/zenodo.24876369"],
        ["17", "Quanto possono spostarsi l’uno rispetto all’altro due edifici lineari sotto uno spettro di risposta comune?", "SIAP", "10.5281/zenodo.24876375"]
      ]
    },
    {
      "k": "table",
      "caption": "Filone 2: ingegneria strutturale, sismica e geotecnica, e l’archivio completo della versione v8.3.0. Ogni DOI si risolve su doi.org.",
      "head": [
        "Articolo",
        "Domanda",
        "Rivista di destinazione",
        "DOI"
      ],
      "rows": [
        ["03", "Il limite di rigidezza dal caso elastico a quello rigido è regolare quando l’energia dello scuotimento è limitata?", "IJSS / JMPS", "10.5281/zenodo.24876316"],
        ["04", "Un inviluppo di taglio può fermare la localizzazione del collasso nei piani superiori dei telai momento-resistenti in acciaio?", "EESD / Engineering Structures", "10.5281/zenodo.24876324"],
        ["05", "Quando la linearizzazione equivalente valuta male l’energia sismica necessaria alla rottura?", "EESD / Earthquake Spectra", "10.5281/zenodo.24876333"],
        ["06", "Qual è la minima intensità di Arias che ribalta un blocco in dondolamento?", "EESD / PRSA", "10.5281/zenodo.24876337"],
        ["07", "Qual è la minima intensità di Arias che porta un isolatore a pendolo scorrevole a un dato spostamento?", "EESD / SIAP", "10.5281/zenodo.24876341"],
        ["10", "Perché un limite inferiore sicuro per la muratura a giunti a secco diminuisce quando l’attrito aumenta, e come si corregge?", "IJSS / CMAME", "10.5281/zenodo.24876353"],
        ["11", "Quando la riduzione associata di Davis per terreni e rocce è a sfavore di sicurezza?", "Computers and Geotechnics", "10.5281/zenodo.24876355"],
        ["18", "Limiti inferiori energetici per lo snervamento biassiale e la torsione dei diaframmi (preprint in corso)", "Engineering Structures", "10.5281/zenodo.24876377"],
        ["19", "L’asimmetria dello snervamento invalida le regole di distanza tra edifici adiacenti?", "EESD", "10.5281/zenodo.24876385"],
        ["Archivio completo", "L’istantanea pubblica completa: manoscritti e sorgenti, librerie Lean e script di verifica", "—", "10.5281/zenodo.24876554"]
      ]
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
        "Il solutore dinamico non lineare dell’articolo 04 è un solutore di ricerca sviluppato nella pull request #2740; l’applicazione di progetto non esegue quelle analisi.",
        "L’articolo 18 è un preprint in corso, e le riviste di destinazione sono obiettivi."
      ]
    },
    {
      "k": "h",
      "t": "Dove leggerli, verificarli ed eseguirli"
    },
    {
      "k": "p",
      "t": "Ogni articolo ha il proprio deposito Zenodo con il manoscritto, un supplemento dove presente, un archivio degli artefatti e le somme di controllo SHA-256. L’archivio completo è l’istantanea pubblica completa: i manoscritti e i loro sorgenti, le librerie Lean e gli script di verifica. Il repository di Stabileo su GitHub ospita un mirror della versione sotto research/papers, senza i file interni privati. Su stabileo.com/research i 19 articoli hanno una sezione propria, “Ricerca originale di Stabileo”, con i loro DOI Zenodo e un filtro per filone. Lì sono elencati come “Proposto”: citati, e nessuno è ancora una pagina eseguibile."
    },
    {
      "k": "p",
      "t": "Non abbiamo ancora caricato i manoscritti su arXiv né su un altro server di preprint, quindi, per stabilire quando esistevano, abbiamo pubblicato la versione su Zenodo e registrato le impronte crittografiche in Bitcoin. L’elenco dei DOI, ZENODO_DOIS.json, e un elenco con l’impronta SHA-256 di tutti i 1.244 file pubblicati hanno una marca temporale OpenTimestamps, inviata a quattro calendari pubblici indipendenti. Entrambe le prove sono ora confermate in Bitcoin, nei blocchi 978935, 978939 e 978951: chiunque può verificare che esattamente quei file esistevano non oltre quei blocchi."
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
      "caption": "stabileo.com/research, dove i 19 articoli hanno una sezione propria."
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Come Stabileo Research verifica gli articoli che esegue, e i propri test:"
    }
  ]
};

export default body;
