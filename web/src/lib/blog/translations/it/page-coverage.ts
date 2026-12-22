import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Stabileo nel mondo: lingue, profili e norme",
  "metaTitle": "Lingue, profili in acciaio e norme di Stabileo, paese per paese",
  "description": "Quante lingue, profili, materiali e norme per carichi, sisma, calcestruzzo, acciaio, legno e ponti ha Stabileo, cosa è in arrivo e cosa è pianificato.",
  "eyebrow": "Copertura",
  "lead": "Ogni paese porta la sua lingua, i suoi profili in acciaio e le sue norme. Questo pannello conta quello che Stabileo ha già disponibile, quello che è in arrivo e quello che è pianificato. Il disponibile si conta dal codice stesso del programma a ogni pubblicazione del sito, quindi il pannello si aggiorna da solo.",
  "blocks": [
    {
      "k": "coverage",
      "labels": {
        "groups": {
          "language": "Lingua",
          "catalogues": "Cataloghi",
          "loads": "Carichi",
          "design": "Progetto"
        },
        "areas": {
          "languages": "Lingue",
          "sections": "Profili in acciaio",
          "materials": "Materiali",
          "loads": "Carichi e combinazioni",
          "wind": "Vento",
          "seismic": "Sisma",
          "concrete": "Cemento armato",
          "steel": "Acciaio",
          "masonry": "Muratura",
          "timber": "Legno",
          "bridges": "Ponti"
        },
        "units": {
          "languages": {
            "one": "{n} lingua",
            "other": "{n} lingue"
          },
          "sections": {
            "one": "{n} profilo",
            "other": "{n} profili"
          },
          "materials": {
            "one": "{n} classe",
            "other": "{n} classi"
          },
          "loads": {
            "one": "{n} norma",
            "other": "{n} norme"
          },
          "wind": {
            "one": "{n} norma",
            "other": "{n} norme"
          },
          "seismic": {
            "one": "{n} norma",
            "other": "{n} norme"
          },
          "concrete": {
            "one": "{n} norma",
            "other": "{n} norme"
          },
          "steel": {
            "one": "{n} norma",
            "other": "{n} norme"
          },
          "masonry": {
            "one": "{n} norma",
            "other": "{n} norme"
          },
          "timber": {
            "one": "{n} norma",
            "other": "{n} norme"
          },
          "bridges": {
            "one": "{n} norma",
            "other": "{n} norme"
          }
        },
        "available": "Disponibile",
        "review": "In arrivo",
        "planned": "Pianificato",
        "none": "Non ancora coperto",
        "map": "Vedi sulla mappa",
        "mapNote": "Ogni paese prende lo stato migliore di ciò che ha. Una lingua colora i paesi in cui è ufficiale. Le norme EN si applicano con i valori raccomandati; degli allegati nazionali, per ora c’è solo quello del Regno Unito.",
        "verifiedShare": "Verifica completa: {n}",
        "states": {
          "verified": "Verificata",
          "partial": "Validazione in corso",
          "incomplete": "Copertura parziale",
          "outdated": "Edizione precedente"
        }
      }
    },
    {
      "k": "h",
      "t": "Come si conta"
    },
    {
      "k": "ul",
      "items": [
        "Disponibile: quello che è già su stabileo.com. Si conta dai cataloghi e dagli elenchi di norme del programma a ogni pubblicazione.",
        "In arrivo: quello che è finito e in revisione prima di essere pubblicato.",
        "Pianificato: quello che è documentato nella roadmap, con la norma individuata, e non ha ancora una versione in revisione.",
        "I profili si contano uno per uno, secondo il paese o la regione della norma che li definisce. I materiali sono le classi di acciaio, alluminio, calcestruzzo e legno che porta ogni regione.",
        "Verificata vuol dire che la norma è stata confrontata con il testo ufficiale e con esempi svolti pubblicati; \"validazione in corso\", che è implementata e testata, ma quel confronto non è ancora concluso. Per profili e materiali, la verifica completa conta quelli che riproducono la propria fonte: ogni profilo, ricostruito dalle sue dimensioni, ritrova l'area e i momenti d'inerzia della sua tabella, e ogni qualità è stata letta nella sua norma."
      ]
    },
    {
      "k": "h",
      "t": "Cosa vuol dire che una norma è disponibile"
    },
    {
      "k": "p",
      "t": "Che Stabileo la applica: verifica con i suoi punti e cita ognuno nei risultati. Una norma disponibile può essere ancora segnata come sperimentale mentre si completa la sua verifica, come succede oggi con CIRSOC 301. Ogni lingua disponibile è tradotta per intero: il programma, il sito, il blog e le note di versione."
    },
    {
      "k": "note",
      "t": "Manca la tua lingua o la norma del tuo paese? Scrivici dal programma, con «Invia un commento»."
    }
  ],
  "faqTitle": "Domande frequenti",
  "faq": [
    {
      "q": "Ogni quanto si aggiorna il pannello?",
      "a": "A ogni pubblicazione del sito. Il disponibile si conta dal codice di Stabileo quando si genera il sito, quindi non dipende da qualcuno che lo cambi a mano."
    },
    {
      "q": "Perché una norma pianificata non è ancora disponibile?",
      "a": "Perché prima va confrontata con il suo testo ufficiale e con esempi svolti indipendenti. Solo dopo viene scritta, provata e mandata in revisione."
    }
  ]
};

export default body;
