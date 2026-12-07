import type { Translations } from '../../types';

const messages: Translations = {
  "foundation.inconsistentPlateSprings": "Le molle nodali devono corrispondere alla rigidezza del terreno, all’impostazione di sollevamento e ai vincoli orizzontali di ciascuna piastra. Controlla le piastre e riapplica le loro impostazioni di fondazione.",
  "foundation.mixedSoilSelection": "Un singolo guscio e un’intera piastra su molle condividono un nodo di fondazione. Separa le loro assegnazioni o seleziona piastre intere compatibili.",
  "diag.model.flangeTwice": "Travi con sezione a T sotto un solaio modellato a sua volta: l’ala conta due volte nella loro rigidezza. Modella l’anima come rettangolo e il solaio come gusci; l’ala viene considerata nel progetto dai Dati di progetto.",
  "diag.tooltip.MODEL_FLANGE_TWICE": "Sezione a T e solaio modellato: l’ala conta due volte",
  'pro.plates.diag.looseCorner': "Piastra con nodi collegati a nient’altro (nessuna asta, vincolo o altra piastra): lì non viene trasferito alcun carico",
  "plates.meshedAtAnalysisKept": "{n} piastre sono state discretizzate prima dell’analisi ({cells} elementi); le altre {kept} hanno mantenuto la loro mesh.",
  'svc.engine.conflictingConstraints': 'Il grado di libertà {dof} (nodo {node}) è vincolato da {n} vincoli; si applica solo l’ultimo',
  "diag.detail.nodes": "nodi",
  "diag.detail.cases": "casi",
  "diag.detail.computed": "calcolato",
  "diag.detail.limit": "limite",
  "diag.detail.ratio": "rapporto",
  "diag.detail.value": "valore",
  "diag.detail.dofIndices": "gradi di libertà",
  "diag.detail.n": "numero",
  "diag.detail.add": "da aggiungere",
  "diag.detail.change": "da modificare",
  "diag.detail.remove": "da rimuovere",
  "plates.analysisStale": "Queste piastre sono state risolte sulla loro mesh non aggiornata: {names}. È ancora una mesh valida, ma non segue le ultime modifiche del modello; crea la mesh o attiva «Mesh prima dell’analisi» perché lo faccia.",
  'xls.err.duplicatePhysicalColumn': 'La colonna fisica {k} compare più di una volta.',
  'xls.err.duplicateLoadSheet': 'È consentito un solo foglio denominato {sheet}.',
  'plates.diag.looseCorner': "Piastra con nodi collegati a nient’altro (nessuna asta, vincolo o altra piastra): lì non viene trasferito alcun carico",
};

export default messages;
