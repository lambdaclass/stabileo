import type { Translations } from '../../types';

const messages: Translations = {
  "foundation.inconsistentPlateSprings": "De knoopveren moeten overeenkomen met de beddingsstijfheid, de instelling voor opheffen en de horizontale fixaties van elke plaat. Controleer de platen en pas hun funderingsinstellingen opnieuw toe.",
  "foundation.mixedSoilSelection": "Een afzonderlijke schaal en een volledige veerplaat delen een funderingsknoop. Scheid hun toewijzingen of selecteer compatibele volledige platen.",
  "diag.model.flangeTwice": "Liggers met een T-doorsnede onder een vloer die ook gemodelleerd is: de flens telt twee keer mee in hun stijfheid. Modelleer het lijf als rechthoek en de vloer als schalen; de flens wordt in het ontwerp meegenomen vanuit Ontwerpgegevens.",
  "diag.tooltip.MODEL_FLANGE_TWICE": "T-doorsnede en gemodelleerde vloer: de flens telt twee keer mee",
  "pro.plates.diag.looseCorner": "Plaat met knopen die nergens anders mee verbonden zijn (geen staaf, oplegging of andere plaat): daar wordt geen belasting overgedragen",
  "plates.meshedAtAnalysisKept": "{n} platen van een net voorzien vóór de berekening ({cells} elementen); de andere {kept} hebben hun net behouden.",
  "svc.engine.conflictingConstraints": "Vrijheidsgraad {dof} (knoop {node}) wordt door {n} koppelingen vastgelegd; alleen de laatste geldt",
  "diag.detail.nodes": "knopen",
  "diag.detail.cases": "belastinggevallen",
  "diag.detail.computed": "berekend",
  "diag.detail.limit": "grens",
  "diag.detail.ratio": "verhouding",
  "diag.detail.value": "waarde",
  "diag.detail.dofIndices": "vrijheidsgraden",
  "diag.detail.n": "aantal",
  "diag.detail.add": "toe te voegen",
  "diag.detail.change": "te wijzigen",
  "diag.detail.remove": "te verwijderen",
  "plates.analysisStale": "Deze platen zijn berekend op hun verouderde net: {names}. Het is nog steeds een geldig net, maar het volgt de laatste wijzigingen van het model niet; voorzie ze van een net of zet «Net maken vóór berekening» aan zodat het dat wel doet.",
  "xls.err.duplicatePhysicalColumn": "De fysieke kolom {k} komt meer dan eens voor.",
  "xls.err.duplicateLoadSheet": "Er is slechts één blad met de naam {sheet} toegestaan.",
  "plates.diag.looseCorner": "Plaat met knopen die nergens anders mee verbonden zijn (geen staaf, oplegging of andere plaat): daar wordt geen belasting overgedragen",
};

export default messages;
