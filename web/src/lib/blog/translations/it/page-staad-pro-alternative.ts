import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Un’alternativa gratuita e open source a STAAD.Pro, confrontata con i suoi stessi esempi",
  "description": "Quattro esempi di STAAD.Pro ricostruiti in Stabileo e calcolati nei due programmi, valore per valore: cosa coincide e da dove viene ogni differenza. Gratis.",
  "eyebrow": "Alternativa a STAAD.Pro",
  "lead": "Stabileo è un software di calcolo strutturale gratuito e open source (AGPL-3.0) che funziona nel browser, senza installazione, licenza né account. Abbiamo preso quattro degli esempi forniti con STAAD.Pro, li abbiamo ricostruiti in Stabileo nodo per nodo, calcolati nei due programmi e confrontato 229.866 valori. Reazioni, traslazioni dei nodi, sforzi normali, momenti e momenti torcenti coincidono in ogni punto. Le poche differenze rimaste riguardano tagli e rotazioni, e qui sotto mostriamo da dove viene ciascuna: per il taglio in campata, quello di Stabileo è il valore esatto. Puoi aprirli da questa pagina e confrontare da solo.",
  "blocks": [
    {
      "k": "h",
      "t": "Quattro esempi di STAAD.Pro, calcolati nei due programmi"
    },
    {
      "k": "p",
      "t": "Ogni esempio è stato ricostruito da uno script a partire dal suo file di input di STAAD (.std): stessa geometria e numerazione, vincoli, svincoli, eccentricità e orientamento di ogni asta, materiali, sezioni con le proprietà dichiarate, casi di carico, carichi e combinazioni. I carichi che STAAD genera da sé, come le forze sismiche o i carichi d’area già ripartiti sulle travi, entrano come i carichi che STAAD ha applicato. Poi ogni modello è stato calcolato nei due programmi e un secondo script ha confrontato ogni valore: le reazioni, lo spostamento e la rotazione di ogni nodo e le sei sollecitazioni in 13 punti di ogni asta, per ogni caso di carico e ogni combinazione."
    },
    {
      "k": "table",
      "caption": "Stabileo contro STAAD.Pro sui suoi esempi, misurato il 3 dicembre 2026. Tolleranza: 0,5 % sulle forze e 1 % sugli spostamenti, con minimi di 0,01 kN, 0,05 kN·m, 0,01 mm e 10⁻⁷ rad.",
      "head": [
        "Esempio di STAAD.Pro",
        "In Stabileo",
        "Valori confrontati",
        "Entro la tolleranza",
        "Il resto"
      ],
      "rows": [
        [
          "Analysis of a Frame Under Seismic Loads",
          "Validazione 06: telaio piano in acciaio, 5 piani",
          "2.076",
          "2.076",
          "Nessuno"
        ],
        [
          "Steel Framed Warehouse Example",
          "Validazione 02: capannone leggero con capriate",
          "28.962",
          "28.962",
          "Nessuno"
        ],
        [
          "Area Loads Example",
          "Validazione 07: telaio in calcestruzzo di 4 piani con carichi di solaio",
          "18.648",
          "18.345",
          "277 tagli in campata, dove quello di Stabileo coincide con il valore esatto e quello di STAAD se ne discosta fino all’1,8 %; 26 rotazioni di nodo che differiscono di meno di 0,7 microradianti"
        ],
        [
          "Cabled stayed Tower Example",
          "Validazione 05: torre reticolare strallata",
          "180.180",
          "179.604",
          "576 tagli negli stralli che lavorano solo a trazione, dove STAAD riporta un taglio senza il momento che lo accompagna"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Le differenze, una per una"
    },
    {
      "k": "ul",
      "items": [
        "Taglio in campata (Area Loads Example): integrando a mano il carico di ogni trave, il taglio di Stabileo coincide con il valore esatto in tutti i 277 punti e quello di STAAD se ne discosta tra lo 0,5 % e l’1,8 %. Sulla trave 72, per esempio, a 5,96 m dal nodo iniziale il taglio esatto è −16,33 kN, Stabileo dà −16,33 kN e STAAD −16,68 kN. I momenti dei due programmi coincidono in ogni punto.",
        "Rotazioni di nodo (Area Loads Example): differiscono di meno di 0,7 microradianti. Le travi di questo esempio sono calcolate con deformazione a taglio, e Stabileo la include anche nelle forze di incastro perfetto dei carichi in campata. Su una trave di prova con lo stesso carico, Stabileo coincide con la soluzione esatta a sei cifre.",
        "Taglio negli stralli (Cabled stayed Tower Example): gli stralli lavorano solo a trazione. Con il vento sullo strallo, STAAD riporta un taglio che varia lungo l’asta ma un momento nullo, mentre un taglio così viene sempre con un momento. Stabileo li tratta come aste reticolari, con solo sforzo normale, e quello sforzo coincide con quello di STAAD in ogni punto."
      ]
    },
    {
      "k": "h",
      "t": "Aprili in Stabileo PRO"
    },
    {
      "k": "p",
      "t": "Sono gli esempi base forniti con STAAD.Pro, modellati uno a uno. Ogni link apre il modello in Stabileo PRO, in una nuova scheda, e lo calcola. Aprendo lo stesso file in STAAD.Pro puoi confrontare qualsiasi nodo o asta fianco a fianco: la numerazione è la stessa, con Z verso l’alto invece di Y e unità SI."
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-06",
      "label": "Apri la validazione 06 in Stabileo PRO",
      "t": "Analysis of a Frame Under Seismic Loads, un telaio a due campate e cinque piani sotto le forze sismiche generate da STAAD:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-02",
      "label": "Apri la validazione 02 in Stabileo PRO",
      "t": "Steel Framed Warehouse Example, tre portali con capriate di copertura, arcarecci e controventi:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-07",
      "label": "Apri la validazione 07 in Stabileo PRO",
      "t": "Area Loads Example, un edificio in calcestruzzo con piani irregolari, diaframmi rigidi e carichi di solaio:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-05",
      "label": "Apri la validazione 05 in Stabileo PRO",
      "t": "Cabled stayed Tower Example, una torre di 57,6 m tenuta da diciotto stralli che lavorano solo a trazione:"
    },
    {
      "k": "h",
      "t": "Cosa copre il confronto"
    },
    {
      "k": "ul",
      "items": [
        "Progetto normativo: gli esempi eseguono anche il progetto di acciaio e calcestruzzo di STAAD. Quella parte non è riprodotta; il confronto riguarda l’analisi.",
        "File di STAAD: Stabileo non apre ancora i file .std. Questi esempi sono stati tradotti da uno script esterno all’applicazione."
      ]
    },
    {
      "k": "h",
      "t": "Strumenti di modellazione e uscita dei risultati"
    },
    {
      "k": "p",
      "t": "Gli esempi usano gli strumenti che un utente di STAAD usa ogni giorno, e quelli che usano sono in Stabileo PRO. L’eccezione è la generazione delle forze sismiche secondo la norma cinese GB 50011 del primo esempio, che qui entrano come carichi applicati."
    },
    {
      "k": "ul",
      "items": [
        "Geometria: ripetere lungo un vettore o attorno a un asse, con aste di collegamento tra le copie; specchiare; ruotare; spezzare le aste dove si incrociano; unire aste collineari; rinumerare per posizione; riempire i vuoti con piastre.",
        "Aste: svincoli ed estremi semirigidi, eccentricità in assi globali o locali, angolo di rotazione della sezione, sezioni con le proprietà dichiarate, e aste che lavorano solo a trazione, solo a compressione o restano inattive.",
        "Modello: gruppi con nome, diaframmi rigidi di piano, vincoli elastici, carichi d’area ripartiti sulle travi per area di influenza e peso proprio per caso, con il suo fattore e la sua direzione.",
        "Analisi: combinazioni di carico, P-Delta per combinazione, instabilità, analisi modale e spettro di risposta.",
        "Risultati: una cartella Excel del progetto con reazioni, spostamenti, sollecitazioni agli estremi e lungo ogni asta, frecce, inviluppi, massimi ed equilibrio per ogni caso e ogni combinazione (le tabelle che questo confronto ha letto), e una relazione di calcolo."
      ]
    },
    {
      "k": "h",
      "t": "Quando non lo è ancora"
    },
    {
      "k": "ul",
      "items": [
        "Se ti serve la gamma di norme di progetto e i decenni di esperienza di un programma commerciale affermato: il progetto normativo in Stabileo è ancora in sviluppo.",
        "Se la tua azienda richiede software revisionato in modo indipendente da un ingegnere abilitato: quella revisione non è ancora avvenuta."
      ]
    },
    {
      "k": "note",
      "t": "STAAD.Pro è un marchio di Bentley Systems. Stabileo non è affiliato a Bentley né sostenuto da Bentley. Gli esempi sono nominati perché si possano trovare; i modelli di questa pagina sono nostri."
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
      "q": "Stabileo apre i file di STAAD.Pro?",
      "a": "Non ancora. Gli esempi di questa pagina sono stati tradotti dai loro file di input di STAAD da uno script esterno all’applicazione. Stabileo apre disegni DXF e IFC, i propri file e un modello Excel."
    },
    {
      "q": "Stabileo e STAAD.Pro danno gli stessi risultati?",
      "a": "Nei quattro esempi che abbiamo confrontato, reazioni, traslazioni dei nodi, sforzi normali, momenti e momenti torcenti coincidono in ogni punto, entro lo 0,5 % sulle forze e l’1 % sugli spostamenti. Le differenze rimaste riguardano alcuni tagli e rotazioni, e la pagina spiega da dove viene ciascuna."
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
