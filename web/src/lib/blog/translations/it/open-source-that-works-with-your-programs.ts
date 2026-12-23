import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Open source che lavora con i programmi che usi già",
  "excerpt": "Stabileo ora apre i modelli di SAP2000, ETABS, STAAD.Pro, Revit, Tekla e IDEA StatiCa e li rimanda indietro, via file o in tempo reale. Perché un programma open source deve dialogare con il software commerciale, e cosa cambia per uno studio.",
  "blocks": [
    {
      "k": "p",
      "t": "Uno studio di strutture lavora raramente con un solo programma. L’edificio si modella in uno, i collegamenti si progettano in un altro, i disegni escono da un terzo e il verificatore spesso lo controlla con un quarto. Uno strumento nuovo che non dialoga con gli altri aggiunge un’altra copia del modello da tenere allineata a mano, ed è da quella copia che entrano gli errori."
    },
    {
      "k": "p",
      "t": "Per questo Stabileo, gratuito e open source, ora scambia modelli con i programmi che gli studi usano ogni giorno: STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures e IDEA StatiCa, più SAF e IFC per il resto. Un modello entra, viene risolto e verificato in Stabileo, e torna indietro con le sue sezioni e gli sforzi alle estremità."
    },
    {
      "k": "img",
      "base": "blog/interop-links",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO, pannello Progetto, con un capannone in acciaio risolto nella vista 3D. La scheda Collegamenti, elenca STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures e IDEA StatiCa, con pulsanti per aprire un modello da un altro programma, esportare un modello per un altro programma, collegarsi in tempo reale e chiedere una seconda opinione.",
      "caption": "La scheda Collegamenti in PRO › Progetto: via file, in tempo reale o come seconda opinione sui risultati."
    },
    {
      "k": "h",
      "t": "Aperto e collegato"
    },
    {
      "k": "p",
      "t": "Poiché Stabileo è open source, chiunque può leggere cosa calcola il suo solutore e come: è tutto nel codice e nei test. Collegarlo ai programmi chiusi è ciò che lo rende utile nel lavoro di ogni giorno. Uno studio non deve trasferire tutta la sua pratica su un programma nuovo per avere un secondo calcolo da leggere riga per riga."
    },
    {
      "k": "h",
      "t": "Una seconda opinione sullo stesso modello"
    },
    {
      "k": "p",
      "t": "L’uso più diretto è la seconda opinione. Un modello di SAP2000 o ETABS viene risolto di nuovo in Stabileo, e le sue reazioni, spostamenti, sforzi, periodi e spostamenti di interpiano vengono confrontati riga per riga con i risultati del programma stesso. Ogni esportazione pubblica e coerente di SAP2000 che abbiamo provato concorda entro lo 0,3 %. Dove i due differiscono, la riga porta al nodo o all’asta."
    },
    {
      "k": "table",
      "caption": "Verificato con dati reali",
      "head": [
        "Cosa",
        "Valore"
      ],
      "rows": [
        [
          "Esempi di STAAD.Pro pubblicati da Bentley, verificati",
          "7"
        ],
        [
          "Massima differenza sulle reazioni in quegli esempi (%)",
          "1"
        ],
        [
          "Massima differenza sulle esportazioni pubbliche e coerenti di SAP2000 (%)",
          "0,3"
        ],
        [
          "Seconda opinione giudicata concorde fino a (%)",
          "2"
        ],
        [
          "Seconda opinione giudicata vicina fino a (%)",
          "5"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Via file o in tempo reale"
    },
    {
      "k": "p",
      "t": "Ogni scambio passa per uno stesso modello in unità SI, e ciò che non può passare viene elencato prima di sostituire qualsiasi cosa. Con Stabileo Connect, un piccolo programma Windows che gira accanto ai tuoi programmi, il collegamento è in tempo reale: un aggiornamento porta solo le modifiche che accetti, in un unico passo di annullamento."
    },
    {
      "k": "p",
      "t": "Le integrazioni sono in beta e gratuite mentre verifichiamo ciascuna con i programmi reali."
    },
    {
      "k": "link",
      "slug": "/integrations",
      "t": "Tutti i programmi, come funziona ogni collegamento e cosa è previsto:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Come verifichiamo i risultati del solutore:"
    }
  ]
};

export default body;
